import { COLS, ROWS, CLEAR_TICKS, FALL_TICKS, DRAG_LIMIT_MS, matches, comboMultiplier } from '../game/orbs.mjs';
import { HZ } from '../game/config.mjs';

const elements = ['火', '水', '木', '雷'];

function neighbor(index, dx, dy) {
  const x = index % COLS + dx, y = Math.floor(index / COLS) + dy;
  return x >= 0 && x < COLS && y >= 0 && y < ROWS ? y * COLS + x : index;
}

export function bindOrbs(root, act) {
  const grid = root?.querySelector('#orb-grid');
  const comboPanel = root?.querySelector('#orb-combo');
  const timer = root?.querySelector('#orb-timer');
  const timerValue = root?.querySelector('#orb-timer-value');
  const orbTitle = root?.querySelector('#orb-title');
  let lastResult=null, previewCount=0;
  let board, pointer = null, cursor = 0, showCursor = false;
  let feedback = '', lastPhase = '', lastCombo = 0;
  const nodes = [], sockets = [];
  const moved = new Set(), movements = new Map();
  let previousDragCell = null, origin = null;
  let dragPoint = null, dragMoves = 0, floatingGem = null;
  if (grid) {
    for (let i = 0; i < ROWS * COLS; i++) {
      const cell = document.createElement('span');
      cell.className = 'socket';
      const gem = document.createElement('span');
      gem.className = 'gem';
      cell.append(gem);
      grid.append(cell);
      sockets.push(cell);
      nodes.push(gem);
    }
  }
  function stopMovement(gem) {
    movements.get(gem)?.cancel();
    movements.delete(gem);
  }
  function clearFloating() {
    if (!floatingGem) return;
    floatingGem.classList.remove('following');
    floatingGem.style.removeProperty('--drag-x');
    floatingGem.style.removeProperty('--drag-y');
    floatingGem = null;
  }
  function releasePointer() {
    const id = pointer;
    pointer = null;
    dragPoint = null;
    if (id !== null && grid?.hasPointerCapture(id)) grid.releasePointerCapture(id);
  }
  function updateTimer() {
    if (!timer) return;
    const running = board?.phase === 'drag' && board.dragRemaining !== null;
    timer.hidden = !running;

    if (!running) return;
    const remaining = board.dragRemaining;
    timer.style.setProperty('--remaining',String(remaining/DRAG_LIMIT_MS));
    timer.dataset.warning = String(remaining<=1000);
    const seconds = (Math.ceil(remaining/100)/10).toFixed(1);
    const preview=lastResult ? previewCount : 0;
    const value=seconds+' 秒'+(preview?' · 可消 '+preview+' 顆':'');
    if (timerValue.textContent !== value) {
      timerValue.textContent = value;
      timer.setAttribute('aria-valuenow',seconds);
    }
  }
  function followPointer() {
    if (!dragPoint || board?.phase !== 'drag' || !grid) {
      clearFloating();
      return;
    }
    const index = board.cursor;
    if (floatingGem !== nodes[index]) {
      clearFloating();
      floatingGem = nodes[index];
      floatingGem.classList.add('following');
    }
    const rect = sockets[index].getBoundingClientRect();
    floatingGem.style.setProperty('--drag-x', dragPoint.x - (rect.left + rect.width / 2) + 'px');
    floatingGem.style.setProperty('--drag-y', dragPoint.y - (rect.top + rect.height / 2) + 'px');
  }
  function locate(event) {
    const rect = grid.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) * COLS / rect.width);
    const y = Math.floor((event.clientY - rect.top) * ROWS / rect.height);
    return x >= 0 && x < COLS && y >= 0 && y < ROWS ? y * COLS + x : -1;
  }
  // Interpolate skipped cells when a fast drag spans more than one tile.
  function track(event) {
    dragPoint = {x:event.clientX, y:event.clientY};
    const to = locate(event);
    if (to < 0 || to === cursor) {
      followPointer();
      return;
    }
    const x = cursor % COLS, y = Math.floor(cursor / COLS);
    const dx = to % COLS - x, dy = Math.floor(to / COLS) - y;
    const count = Math.max(Math.abs(dx), Math.abs(dy));
    for (let n = 1; n <= count; n++) {
      const index = Math.round(y + n * dy / count) * COLS + Math.round(x + n * dx / count);
      if (act({type:'orbMove', index})) cursor = index;
    }
    followPointer();
  }
  grid?.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0) return;
    const index = locate(event);
    if (index < 0) return;
    dragPoint = {x:event.clientX, y:event.clientY};
    if (!act({type:'orbStart', index})) {
      dragPoint = null;
      return;
    }
    event.preventDefault();
    pointer = event.pointerId;
    grid.setPointerCapture(pointer);
    cursor = index;
    showCursor = false;
  });
  grid?.addEventListener('pointermove', event => {
    if (pointer === event.pointerId) track(event);
  });
  grid?.addEventListener('pointerup', event => {
    if (pointer !== event.pointerId) return;
    track(event);
    pointer = null;
    dragPoint = null;
    act({type:'orbEnd'});
  });
  for (const name of ['pointercancel','lostpointercapture']) {
    grid?.addEventListener(name, event => {
      if (pointer !== event.pointerId) return;
      pointer = null;
      dragPoint = null;
      act({type:'orbCancel'});
    });
  }
  if (grid) {
    const cancelDrag = () => {
      if (board?.phase !== 'drag') return;
      releasePointer();
      act({type:'orbCancel'});
    };
    window.addEventListener('blur', cancelDrag);
    window.matchMedia('(orientation: portrait)').addEventListener('change', cancelDrag);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelDrag();
    });
    // A second contact must not activate another control, even on release.
    const blocked = new Set();
    document.addEventListener('pointerdown', event => {
      blocked.delete(event.pointerId);
      if (pointer === null || pointer === event.pointerId) return;
      blocked.add(event.pointerId);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    document.addEventListener('pointercancel', event => blocked.delete(event.pointerId), true);
    document.addEventListener('pointerup', event => {
      if (blocked.has(event.pointerId)) {
        setTimeout(() => blocked.delete(event.pointerId), 500);
      }
    }, true);
    document.addEventListener('click', event => {
      if (!blocked.delete(event.pointerId)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  function control(key) {
    if (!board || pointer !== null) return false;
    if (key === 'Escape') return act({type:'orbCancel'});
    grid?.focus({preventScroll:true});
    showCursor = true;
    if (key === 'Enter') return act({type:board.phase === 'drag' ? 'orbEnd' : 'orbStart', index:cursor});
    const delta = {w:[0,-1],a:[-1,0],s:[0,1],d:[1,0]}[key];
    if (!delta) return false;
    const index = neighbor(cursor, ...delta);
    if (board.phase === 'idle' || act({type:'orbMove', index})) cursor = index;
    return true;
  }
  function update(run, reduced, speed, audio) {
    const next = run?.board;
    if (next !== board) {
      lastResult=null;
      root?.classList.remove('settled');
      cursor = 0; showCursor = false;
      releasePointer();
      clearFloating();
      lastPhase = ''; lastCombo = 0; feedback = '';
      previousDragCell = null;
      origin?.classList.remove('origin');
      origin = null;
      moved.clear();
      for (const animation of movements.values()) animation.cancel();
      movements.clear();
      if(grid) delete grid.dataset.version;
      if(comboPanel) {
        comboPanel.hidden = true;
        delete comboPanel.dataset.wave;
        comboPanel.getAnimations().forEach(animation=>animation.cancel());
      }
      board = next;
    }
    if (!root) return;
    root.hidden = !board;
    if (!board) return;
    const active = run.phase === 'running';
    if (root.inert === active) root.inert = !active;
    const frozen = String(!active);
    if (root.dataset.frozen !== frozen) {
      root.dataset.frozen = frozen;
      for (const animation of comboPanel?.getAnimations() ?? []) {
        if (active) animation.play();
        else animation.pause();
      }
    }
    if (!active || board.phase !== 'drag') releasePointer();
    updateTimer();
    const {phase, cells, combo, cleared, removed, drops} = board;
    if (phase === 'drag') {
      const destination = board.cursor;
      if (previousDragCell === null) {
        origin = sockets[destination];
        origin.classList.add('origin');
        dragMoves = board.moves;
        stopMovement(nodes[destination]);
      }
      if (previousDragCell !== null && destination !== previousDragCell) {
        const from = previousDragCell;
        const displaced = nodes[destination];
        // When a bead is swapped again mid-animation, start from its actual
        // rendered position rather than its previous logical cell.
        const sourceRect = displaced.getBoundingClientRect();
        stopMovement(displaced);
        [nodes[from],nodes[destination]] = [nodes[destination],nodes[from]];
        sockets[from].append(nodes[from]);
        sockets[destination].append(nodes[destination]);
        moved.add(displaced);
        if (!reduced && displaced.animate) {
          const targetRect = displaced.getBoundingClientRect();
          const dx = sourceRect.left-targetRect.left, dy = sourceRect.top-targetRect.top;
          const animation = displaced.animate(
            [{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],
            {duration:85,easing:'cubic-bezier(.2,.7,.3,1)'}
          );
          movements.set(displaced,animation);
          animation.onfinish = () => {
            if (movements.get(displaced) === animation) movements.delete(displaced);
          };
        }
      }
      previousDragCell = destination;
      cursor = destination;
    } else {
      const cancelled = previousDragCell !== null && board.moves === dragMoves;
      origin?.classList.remove('origin');
      origin = null;
      previousDragCell = null;
      moved.clear();
      clearFloating();
      if (cancelled || phase === 'fall' || !active || reduced) {
        for (const gem of movements.keys()) stopMovement(gem);
      } else if (phase === 'clear') {
        for (const index of cleared) stopMovement(nodes[index]);
      }
    }
    const version = [board.moves,combo,phase,cursor,showCursor,reduced,speed].join('/');
    if (grid.dataset.version === version && grid.dataset.cells === cells.join('')) return;
    const preview = phase === 'drag' ? matches(cells) : null;
    previewCount=preview?.indices.length??0;
    if(preview)updateTimer();
    if (phase === 'clear' && (lastPhase !== phase || combo !== lastCombo)) {
      audio.play('orb',{pitch:Math.min(1.65,2**((combo-1)/12))});
    }
    lastPhase = phase;
    lastCombo = combo;
    const resolving = phase === 'clear' || phase === 'fall';
    const amount = resolving ? board.earned * run.stats.xpMultiplier : board.lastXp;
    if(resolving)root.classList.remove('settled');
    if(phase==='idle' && combo && lastResult?.move!==board.moves){
      lastResult={move:board.moves,combo,amount};
      root.classList.toggle('settled',active&&!reduced);
    }
    const display=resolving?{combo,amount}:lastResult;
    const text = phase === 'drag' ? (preview.xp ? `可消 ${preview.indices.length} 顆 · 放手消除` : '移動中 · 放手消除') :
      combo ? `${combo} COMBO　+${Number(amount.toFixed(2))} XP` :
      board.moves ? '再試一次 · 橫排或直排' : '拖曳換位 · 同色三連';
    const label = (board.timedOut?'時間到 · ':'') + (board.reshuffled?'已重新排珠　':'') + text;
    if (feedback !== label || orbTitle.dataset.phase!==phase) {
      orbTitle.dataset.phase=phase;
      root.querySelector('#orb-feedback').textContent = label;
      if(orbTitle?.firstElementChild){
        orbTitle.firstElementChild.textContent=display?.combo??0;
        orbTitle.classList.toggle('double',display?.combo>=10);
        const summary=root.querySelector('#orb-feedback');
        summary.dataset.combo=String(!!display);
        summary.dataset.amount='+'+Number((display?.amount??0).toFixed(2))+' XP';
        summary.classList.toggle('long',summary.dataset.amount.length>10);
      }
      feedback = label;
    }
    const description = `轉珠，第 ${Math.floor(cursor/COLS)+1} 排第 ${cursor%COLS+1} 顆，${elements[cells[cursor]]}，${text}`;
    if (grid.getAttribute('aria-label') !== description) grid.setAttribute('aria-label', description);
    const motion = reduced ? 'none' : phase;
    grid.dataset.version = version;
    grid.dataset.phase = phase;
    grid.dataset.cells = cells.join('');
    const clearMs = CLEAR_TICKS * 1000 / HZ / speed;
    const fallMs = FALL_TICKS * 1000 / HZ / speed;
    grid.style.setProperty('--fall', Math.min(180,fallMs) + 'ms');
    grid.style.setProperty('--pop', Math.min(130,clearMs) + 'ms');
    if (comboPanel) {
      comboPanel.hidden = !resolving;
      comboPanel.classList.toggle('first-group', combo === 1);
      if (resolving) {
        const multiplier = run.stats.xpMultiplier;
        const format = value => Number(value.toFixed(2));
        comboPanel.querySelector('#combo-count').textContent = combo;
        const gain=comboPanel.querySelector('#combo-gain');
        gain.textContent = `+${format(board.waveXp * multiplier)} XP`;
        const bonus = comboPanel.querySelector('#combo-bonus');
        bonus.dataset.factor = "×" + format(comboMultiplier(combo));
        comboPanel.classList.toggle('compact-gain',gain.textContent.length+bonus.dataset.factor.length>14);
        bonus.hidden = combo < 4;
        bonus.textContent = `COMBO 加成 ×${format(comboMultiplier(combo))}`;
        comboPanel.querySelector('#combo-total').textContent = `累計 +${format(board.earned * multiplier)} XP`;
        const wave = board.moves + ':' + combo;
        if (comboPanel.dataset.wave !== wave) {
          comboPanel.dataset.wave = wave;
          if (!reduced && comboPanel.animate) {
            comboPanel.getAnimations().forEach(animation=>animation.cancel());
            comboPanel.animate([
              {transform:'scale(.76)',opacity:.55},
              {transform:'scale(1.04)',opacity:1,offset:.25},
              {transform:'scale(1)',opacity:1}
            ],{duration:Math.min(240,(clearMs+fallMs)*.65),easing:'ease-out'});
          }
        }
      }
    }
    nodes.forEach((gem,i) => {
      const color = cells[i];
      const socket = sockets[i];
      gem.dataset.element = elements[color];
      socket.dataset.element = elements[color];
      gem.style.setProperty('--offset', -100 * (drops[i] || 0) + 'cqh');
      gem.style.setProperty('--drop-delay', (i % COLS) * fallMs * .018 + 'ms');
      socket.classList.toggle('burst', motion === 'clear' && cleared.includes(i));
      gem.classList.toggle('matched', Boolean(preview?.indices.includes(i)));
      gem.classList.toggle('clearing', motion === 'clear' && cleared.includes(i));
      gem.classList.toggle('removed', phase === 'clear' && (removed.includes(i) || (reduced && cleared.includes(i))));
      gem.classList.toggle('dropping', motion === 'fall' && drops[i] > 0);
      gem.classList.toggle('held', phase === 'drag' && cursor === i);
      gem.classList.toggle('displaced', phase === 'drag' && moved.has(gem) && cursor !== i);
      gem.parentNode.classList.toggle('cursor', showCursor && cursor === i);
    });
    followPointer();
  }
  function focus(enabled) {
    showCursor = enabled;
    if (enabled) grid?.focus({preventScroll:true});
    else grid?.blur();
  }
  return {update, control, focus};
}
