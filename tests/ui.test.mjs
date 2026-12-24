import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Small DOM/event + RAF fixture for testing the actual main module without a browser.
// This does not assert CSS layout or paint fidelity.
class Element {
  constructor(tag='div'){this.tag=tag;this.textContent='';this.children=[];this.listeners=new Map();this.dataset={};this.hidden=false;this.className='';}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list);}
  dispatchEvent(e){e.preventDefault??=()=>{};for(const fn of this.listeners.get(e.type)||[])fn(e);}
  click(){this.dispatchEvent({type:'click'});}
}
function descendants(root){return [root,...root.children.flatMap(descendants)];}
function byText(root,tag,value){return descendants(root).find(e=>e.tag===tag&&e.textContent===value);}
async function checkUI(load){
  const ids=['field','panel','overlay','pause','level','time','kills','xp','xp-label','stats'];
  const map=Object.fromEntries(ids.map(id=>[id,new Element(id==='pause'?'button':'div')]));
  let paintCount=0;
  map.field.getContext=()=>({
    clearRect(){paintCount++},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
    fillText(){},arc(){},fill(){},setLineDash(){},drawImage(){}
  });
  globalThis.OffscreenCanvas=class {getContext(){return {fillRect(){}};}};
  const doc=new Element('document');doc.hidden=false;
  doc.getElementById=id=>map[id];doc.createElement=tag=>new Element(tag);
  globalThis.document=doc;
  let pending=[],now=0,maxPending=0;
  globalThis.requestAnimationFrame=cb=>{pending.push(cb);maxPending=Math.max(maxPending,pending.length);};
  function frames(n){for(let i=0;i<n;i++){now+=100;const batch=pending;pending=[];for(const cb of batch)cb(now);}}
  try{
    await load();
    const panel=map.panel;
    const clickText=label=>{const b=byText(panel,'button',label);assert.ok(b,label);b.click();};
    const cards=()=>descendants(panel).filter(e=>e.dataset.cardId);
    clickText('開始遊戲');
    doc.dispatchEvent({type:'keydown',key:' '});
    frames(100);
    assert.equal(cards().length,0);
    for(const key of ['d','d','Enter','d','Enter']){
      doc.dispatchEvent({type:'keydown',key});doc.dispatchEvent({type:'keyup',key});
    }
    frames(10);
    assert.equal(cards().length,0);
    for(const keys of [['a','a','Enter','s','Enter']]){
      for(const key of keys){
        doc.dispatchEvent({type:'keydown',key});doc.dispatchEvent({type:'keyup',key});
      }
      frames(10);
    }
    assert.equal(cards().length,5);assert.match(map.level.textContent,/Lv.2/);
    cards()[0].click();assert.match(map.stats.textContent,/反彈 1/);
    assert.equal(map.overlay.hidden,true);
    map.pause.click();const frozen=map.time.textContent;
    frames(100);assert.equal(map.time.textContent,frozen);
    clickText('繼續遊戲');frames(1);
    doc.hidden=true;doc.dispatchEvent({type:'visibilitychange'});
    doc.hidden=false;doc.dispatchEvent({type:'visibilitychange'});
    assert.ok(byText(panel,'h2','遊戲暫停'));
    clickText('繼續遊戲');
    doc.dispatchEvent({type:'keydown',key:' '});
    let picked=1,iterations=0;
    while(!byText(panel,'h2','遊戲結束')&&iterations++<2000){
      const choice=cards().find(c=>c.dataset.cardId==='damage') ?? cards()[0];
      if(choice){choice.click();picked++;}
      frames(10);
    }
    assert.ok(byText(panel,'h2','遊戲結束'),'game naturally ended');
    console.log('UI fixture result:',map.time.textContent,map.level.textContent,map.kills.textContent,'selections',picked);
    const result=descendants(panel).find(e=>e.className==='result');
    assert.ok(result.children.some(e=>e.textContent==='二次命中率'));
    assert.ok(result.children.some(e=>e.tag==='strong'&&e.textContent.endsWith('%')));
    clickText('再來一局');assert.match(map.stats.textContent,/反彈 0/);
    for(let i=0;i<10;i++){
      assert.equal(map.level.textContent,'Lv.1');assert.equal(map.time.textContent,'00:00');assert.equal(pending.length,1);
      map.pause.click();clickText('重新開始');
    }
    frames(5);
    assert.equal(maxPending,1);
    assert.equal(map.pause.listeners.get('click').length,1);
    assert.equal(doc.listeners.get('visibilitychange').length,1);
    assert.ok(paintCount>100);
  }finally{delete globalThis.document;delete globalThis.requestAnimationFrame;delete globalThis.OffscreenCanvas;}
}

test('main UI plays a complete natural run with one animation loop and 10 clean restarts',()=>checkUI(()=>import('../dist/main.mjs')));
if(process.env.P1_PREVIEW){
  test('portable HTML executes the same complete UI flow',()=>checkUI(()=>{
    const html=readFileSync(process.env.P1_PREVIEW,'utf8');
    const script=html.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/)[1];
    vm.runInNewContext(script,{document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,OffscreenCanvas:globalThis.OffscreenCanvas,console});
  }));
}
