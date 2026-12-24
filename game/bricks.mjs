import { FIELD, DT } from './config.mjs';
import { random } from './rng.mjs';
import { isFrozen } from './effects.mjs';

export const FROST_SLOW_PER_RANK = 0.2;
export const BRICK_KINDS = Object.freeze({
  normal: { hp: 1 },
  enhanced: { hp: 3 },
  gold: { hp: 1 },
  armor: { hp: 1 },
  shield: { hp: 1, shield: 3 },
  regen: { hp: 1 },
  bomb: { hp: 1 }
});

export function unlockedSpecialKinds(t) {
  if (t < 30) return [];
  const kinds = ['enhanced', 'gold'];
  if (t >= 60) kinds.push('armor', 'shield');
  if (t >= 90) kinds.push('regen', 'bomb');
  return kinds;
}

function chooseKind(run, t) {
  if (run.mode === 'demo') return 'normal';
  const kinds = unlockedSpecialKinds(t);
  if (!kinds.length || random(run.rng, 'bricks') >= 0.2) return 'normal';
  return kinds[Math.floor(random(run.rng, 'bricks') * kinds.length)];
}

export function difficulty(t) {
  const wave = Math.floor(t / 30);
  return { wave, hp: Math.round(10 * 1.18 ** wave), speed: 8 + 0.8 * wave, interval: Math.max(0.7, 3.5 * 0.94 ** wave) };
}
export function createBrick(run, column, y, t = run.tick * DT) {
  const d = difficulty(t);
  const kind = chooseKind(run, t);
  const spec = BRICK_KINDS[kind] ?? BRICK_KINDS.normal;
  const hp = run.mode === 'demo' ? (run.preset?.hp ?? 500) : d.hp * spec.hp;
  const brick = {
    id: run.nextId++, column, kind, x: column * FIELD.columnWidth + 2, y,
    w: FIELD.brickWidth, h: FIELD.brickHeight, hp, maxHp: hp,
    speed: d.speed * (0.85 + 0.3 * random(run.rng, 'bricks')), status: {}
  };
  if (spec.shield) brick.shield = spec.shield;
  return brick;
}
export function initBricks(run) {
  const rows = run.mode === 'demo' ? Array.from({ length: 12 }, (_, i) => 40 + i * 40) : [80, 120, 160, 200];
  for (const y of rows) {
    for (let column = 0; column < FIELD.columns; column++) run.bricks.push(createBrick(run, column, y, 0));
  }
}
export function moveBricks(bricks,tick=0) {
  const columns = Array.from({ length: FIELD.columns }, () => []);
  for (const b of bricks) if (b.hp > 0) columns[b.column].push(b);
  for (const col of columns) {
    col.sort((a,b)=>b.y-a.y || a.id-b.id);
    let front = Infinity;
    for (const b of col) {
      if(b.status?.frost && b.status.frost.until<tick)delete b.status.frost;
      if(b.status?.allySlowUntil<tick)delete b.status.allySlowUntil;
      if(b.status?.frozenUntil!==undefined&&b.status.frozenUntil<tick)delete b.status.frozenUntil;
      const slow=Math.max(b.status?.frost?.rank??0,b.status?.allySlowUntil>=tick?1:0);
      const speed=isFrozen(b,tick)?0:b.speed*(1-FROST_SLOW_PER_RANK*slow);
      b.y = Math.min(b.y + speed * DT, front - b.h - FIELD.brickGap);
      front = b.y;
    }
  }
}
export function generateBricks(run, t = run.tick * DT) {
  if (run.controls.spawn === false) return;
  const interval = run.mode === 'demo' ? (run.preset?.interval ?? 1) : difficulty(t).interval;
  run.spawnElapsed += DT;
  if (run.spawnElapsed + 1e-9 < interval) return;
  run.spawnElapsed = Math.max(0, run.spawnElapsed - interval);
  for (let col = 0; col < FIELD.columns; col++) {
    if (run.bricks.some(b => b.hp > 0 && b.column === col && b.y < FIELD.brickGap)) continue;
    run.bricks.push(createBrick(run, col, -FIELD.brickHeight, t));
  }
}
export function reachedDeathLine(bricks) {
  return bricks.some(b => b.hp > 0 && b.y + b.h >= FIELD.deathY);
}
export function removeCrossedBricks(bricks) {
  return bricks.filter(b => !(b.hp > 0 && b.y + b.h >= FIELD.deathY));
}
