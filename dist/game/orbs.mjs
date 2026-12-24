import { HZ, MAX_STEPS_PER_FRAME } from './config.mjs';

export const COLS = 6, ROWS = 4, TYPES = 4;
// Keep each group visible even when the clock processes a full catch-up frame.
export const CLEAR_TICKS = Math.max(MAX_STEPS_PER_FRAME, Math.round(.3 * HZ));
export const FALL_TICKS = Math.round(.32 * HZ);
export const DRAG_LIMIT_MS = 4000;
export const comboMultiplier = combo => 1.33 ** Math.max(0,combo-3);
const SIZE = ROWS * COLS;
const bonuses = [0, 0, 0, 0, 1, 3, 6];
const valid = i => Number.isInteger(i) && i >= 0 && i < SIZE;

// Independent of brick generation, critical hits and the card pool.
function nextColor(board) {
  board.seed = (Math.imul(board.seed, 1664525) + 1013904223) >>> 0;
  return board.seed >>> 30;
}

export function matches(cells) {
  const cleared = new Set();
  const lineBonuses = new Map();
  function scan(start, stride, length) {
    for (let i = 0; i < length;) {
      let end = i + 1;
      while (end < length && cells[start + i * stride] === cells[start + end * stride]) end++;
      if (end - i >= 3) {
        const first = start + i * stride;
        lineBonuses.set(first, (lineBonuses.get(first) ?? 0) + bonuses[end - i]);
        for (let k = i; k < end; k++) cleared.add(start + k * stride);
      }
      i = end;
    }
  }
  for (let y = 0; y < ROWS; y++) scan(y * COLS, 1, COLS);
  for (let x = 0; x < COLS; x++) scan(x, COLS, ROWS);
  // Only matched, orthogonally connected orbs of the same element form
  // one combo. Intersecting lines merge; separate matches count individually.
  const remaining = new Set(cleared);
  const groups = [];
  while (remaining.size) {
    const first = remaining.values().next().value;
    const pending = [first];
    remaining.delete(first);
    for (let n = 0; n < pending.length; n++) {
      const index = pending[n];
      const neighbors = [index-COLS,index+COLS];
      if (index % COLS > 0) neighbors.push(index-1);
      if (index % COLS < COLS-1) neighbors.push(index+1);
      for (const next of neighbors) {
        if (remaining.has(next) && cells[next] === cells[index]) {
          remaining.delete(next);
          pending.push(next);
        }
      }
    }
    groups.push({
      indices:pending.sort((a,b)=>a-b),
      xp:pending.length + pending.reduce((sum,index)=>sum+(lineBonuses.get(index)??0),0)
    });
  }
  groups.sort((a,b)=>a.indices[0]-b.indices[0]);
  return { indices: [...cleared], xp:groups.reduce((sum,group)=>sum+group.xp,0), combos:groups.length, groups };
}

function swap(cells, a, b) {
  [cells[a], cells[b]] = [cells[b], cells[a]];
}

export function hasMove(cells) {
  const copy = cells.slice();
  for (let i = 0; i < SIZE; i++) {
    for (const stride of [1, COLS]) {
      if (i + stride >= SIZE || (stride === 1 && i % COLS === COLS - 1)) continue;
      if (cells[i] === cells[i + stride]) continue;
      swap(copy, i, i + stride);
      if (matches(copy).xp) return true;
      swap(copy, i, i + stride);
    }
  }
  return false;
}

function deal(board) {
  const cells = board.cells;
  do {
    for (let i = 0; i < SIZE; i++) {
      let color = nextColor(board);
      while ((i % COLS >= 2 && cells[i-1] === color && cells[i-2] === color) ||
             (i >= 2 * COLS && cells[i-COLS] === color && cells[i-2*COLS] === color)) {
        color = (color + 1) % TYPES;
      }
      cells[i] = color;
    }
  } while (!hasMove(cells));
}

export function createBoard(seed) {
  const board = {
    seed: (seed ^ 0x73f42519) >>> 0, cells: [], phase: 'idle', cursor: 0, original: null,
    timer: 0, dragRemaining: null, timedOut: false, cleared: [], removed: [], pendingGroups: [], drops: [], combo: 0, waveXp: 0, earned: 0, lastXp: 0, moves: 0, total: 0, reshuffled: false
  };
  deal(board);
  return board;
}

function nextGroup(board) {
  const group = board.pendingGroups.shift();
  if (!group) return false;
  board.combo++;
  board.waveXp = Number((group.xp * comboMultiplier(board.combo)).toFixed(9));
  board.earned = Number((board.earned + board.waveXp).toFixed(9));
  board.cleared = group.indices;
  board.phase = 'clear';
  board.timer = CLEAR_TICKS;
  return true;
}

function mark(board) {
  const match = matches(board.cells);
  if (!match.xp) return false;
  board.pendingGroups = match.groups;
  board.removed = [];
  return nextGroup(board);
}

export function orbAction(board, {type, index, elapsedMs}) {
  if (type === 'orbStart' && board.phase === 'idle' && valid(index)) {
    board.original = board.cells.slice();
    board.cursor = index;
    board.phase = 'drag';
    board.dragRemaining = null;
    board.timedOut = false;
    return true;
  }
  if (board.phase !== 'drag') return false;
  if (type === 'orbTick') {
    if (board.dragRemaining === null || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return false;
    board.dragRemaining = Math.max(0,board.dragRemaining-elapsedMs);
    if (board.dragRemaining === 0) {
      board.timedOut = true;
      return orbAction(board,{type:'orbEnd'});
    }
    return true;
  }
  if (type === 'orbMove' && valid(index)) {
    const from = board.cursor;
    const dx = Math.abs(index % COLS - from % COLS);
    const dy = Math.abs(Math.floor(index / COLS) - Math.floor(from / COLS));
    if (Math.max(dx, dy) !== 1) return false;
    swap(board.cells, from, index);
    board.dragRemaining ??= DRAG_LIMIT_MS;
    board.cursor = index;
    return true;
  }
  if (type !== 'orbEnd' && type !== 'orbCancel') return false;
  if (type === 'orbCancel') board.cells = board.original;
  else {
    board.moves++;
    board.combo = board.waveXp = board.earned = 0;
    board.reshuffled = false;
    if (!mark(board) && !hasMove(board.cells)) {
      deal(board);
      board.reshuffled = true;
    }
  }
  board.original = null;
  board.dragRemaining = null;
  if (board.phase === 'drag') board.phase = 'idle';
  return true;
}

function refill(board) {
  const holes = new Set(board.removed);
  board.drops = Array(SIZE).fill(0);
  for (let x = 0; x < COLS; x++) {
    let write = SIZE - COLS + x;
    for (let read = write; read >= 0; read -= COLS) {
      if (holes.has(read)) continue;
      board.cells[write] = board.cells[read];
      board.drops[write] = (write - read) / COLS;
      write -= COLS;
    }
    const distance = Math.floor(write / COLS) + 1;
    for (; write >= 0; write -= COLS) {
      board.cells[write] = nextColor(board);
      board.drops[write] = distance;
    }
  }
  board.cleared = [];
  board.removed = [];
  board.phase = 'fall';
  board.timer = FALL_TICKS;
}

// Commit a whole move together so card selection cannot interrupt gravity.
export function advanceBoard(board) {
  if (!board.timer || --board.timer) return 0;
  if (board.phase === 'clear') {
    board.removed.push(...board.cleared);
    if (nextGroup(board)) return 0;
    refill(board);
    return 0;
  }
  board.drops = [];
  if (mark(board)) return 0;
  board.phase = 'idle';
  if (!hasMove(board.cells)) {
    deal(board);
    board.reshuffled = true;
  }
  board.total += board.earned;
  return board.earned;
}
