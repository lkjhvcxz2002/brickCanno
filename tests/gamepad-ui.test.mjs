import test from 'node:test';
import assert from 'node:assert/strict';

class Element {
  constructor(tag = 'div') {
    this.tag = tag; this.textContent = ''; this.children = []; this.listeners = new Map();
    this.dataset = {}; this.hidden = false; this.className = ''; this.disabled = false;
  }
  get tagName() { return this.tag.toUpperCase(); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(type, fn) { const list = this.listeners.get(type) || []; list.push(fn); this.listeners.set(type, list); }
  dispatchEvent(e) { e.preventDefault ??= () => {}; for (const fn of this.listeners.get(e.type) || []) fn(e); }
  click() { this.dispatchEvent({ type: 'click' }); }
  focus() { globalThis.document.activeElement = this; }
  querySelectorAll(selector) {
    const buttons = descendants(this).filter(node => node.tag === 'button' && (selector.includes(':disabled') ? !node.disabled : true));
    return buttons;
  }
}
function descendants(root) { return [root, ...root.children.flatMap(descendants)]; }
function byText(root, tag, value) { return descendants(root).find(e => e.tag === tag && e.textContent === value); }

function makePad() {
  return {
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  };
}

test('gamepad can start, aim, fire, pause and pick a card', async () => {
  const ids = ['field', 'panel', 'overlay', 'pause', 'level', 'time', 'kills', 'xp', 'xp-label', 'stats'];
  const map = Object.fromEntries(ids.map(id => [id, new Element(id === 'pause' ? 'button' : 'div')]));
  map.field.getContext = () => ({
    clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText() {}, arc() {}, fill() {}, setLineDash() {}, drawImage() {}
  });
  globalThis.OffscreenCanvas = class { getContext() { return { fillRect() {} }; } };
  const doc = new Element('document'); doc.hidden = false; doc.activeElement = null;
  doc.getElementById = id => map[id]; doc.createElement = tag => new Element(tag);
  globalThis.document = doc;
  const pad = makePad();
  const previousGetGamepads = globalThis.navigator?.getGamepads;
  Object.defineProperty(globalThis.navigator, 'getGamepads', { configurable: true, writable: true, value: () => [pad] });
  let pending = [], now = 0;
  globalThis.requestAnimationFrame = cb => { pending.push(cb); };
  const frames = n => { for (let i = 0; i < n; i++) { now += 100; const batch = pending; pending = []; for (const cb of batch) cb(now); } };
  const setButton = (index, pressed) => { pad.buttons[index] = { pressed, value: pressed ? 1 : 0 }; };
  try {
    await import('../dist/main.mjs');
    frames(1);
    const mute = byText(map.panel,'button','全部靜音 關');
    mute.focus();
    setButton(0,true);frames(1);setButton(0,false);frames(1);
    assert.equal(mute.textContent,'全部靜音 開');
    setButton(0,true);frames(1);setButton(0,false);frames(1);
    assert.equal(mute.textContent,'全部靜音 關');
    byText(map.panel,'button','開始遊戲').focus();
    setButton(0, true); frames(1); setButton(0, false); frames(1);
    assert.equal(map.overlay.hidden, true);
    const before = map.time.textContent;
    pad.axes[2] = 0; pad.axes[3] = -1;
    setButton(7, true);
    frames(40);
    setButton(7, false); pad.axes[3] = 0;
    assert.notEqual(map.kills.textContent, '擊破 0');
    setButton(9, true); frames(1); setButton(9, false); frames(1);
    assert.ok(byText(map.panel, 'h2', '遊戲暫停'));
    const paused = map.time.textContent;
    frames(5);
    assert.equal(map.time.textContent, paused);
    setButton(1, true); frames(1); setButton(1, false); frames(1);
    assert.equal(map.overlay.hidden, true);
    assert.notEqual(before, undefined);

    setButton(7, true);
    const cards = () => descendants(map.panel).filter(node => node.dataset.cardId);
    // X enters the board. A picks up or releases an orb.
    for(const button of [2,15,15,0,15,0]){
      setButton(button,true);frames(1);setButton(button,false);frames(1);
    }
    frames(10);
    for(const buttons of [[14,14,0,13,0],[0,15,0]]){
      if(cards().length)break;
      for(const button of buttons){
        setButton(button,true);frames(1);setButton(button,false);frames(1);
      }
      frames(10);
    }
    for (let i = 0; i < 200 && cards().length !== 5; i++) frames(10);
    setButton(7, false); frames(1);
    assert.equal(cards().length, 5);
    setButton(15, true); frames(1); setButton(15, false); frames(1);
    setButton(0, true); frames(1); setButton(0, false); frames(2);
    assert.equal(map.overlay.hidden, true);
  } finally {
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.OffscreenCanvas;
    if (previousGetGamepads) globalThis.navigator.getGamepads = previousGetGamepads;
    else delete globalThis.navigator.getGamepads;
  }
});
