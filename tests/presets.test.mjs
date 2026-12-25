import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, getView } from '../dist/game/engine.mjs';
import { listPresets, validatePreset } from '../dist/game/presets.mjs';
import { createShot } from '../dist/game/physics.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const brick = (id, x, y, hp = 10000, column = 4) => ({
  id, x, y, w: 76, h: 36, hp, maxHp: hp, column, speed: 0, status: {}, kind: 'normal', xpMul: 1
});
function demo(preset, extra = {}) {
  return createRun({ seed: 42, mode: 'demo', preset, ...extra });
}
function hold(run) {
  run.controls.spawn = false;
  run.controls.fire = false;
  run.autoFire = false;
  return run;
}

test('five presets validate and keep the documented loadout', () => {
  const presets = listPresets();
  assert.deepEqual(presets.map(p => p.id), ['stars', 'nuke', 'tesla', 'ricochet', 'icefire']);
  for (const preset of presets) {
    const checked = validatePreset(preset.id);
    assert.equal(checked.ok, true, preset.name + ' ' + checked.errors.join('；'));
    const run = demo(preset.id);
    assert.equal(run.level, 50);
    assert.equal(run.preset.hp, 500);
    assert.equal(run.preset.interval, 1);
    assert.equal(run.ranks.damage, 12);
    assert.equal(run.bricks.length, 108);
    assert.deepEqual([...new Set(run.bricks.map(b => b.y))], [40, 80, 120, 160, 200, 240, 280, 320, 360, 400, 440, 480]);
    assert.ok(run.bricks.every(b => b.kind === 'normal' && b.hp === 500));
    assert.equal(getView(run).preset.id, preset.id);
  }

  const stars = demo('stars');
  assert.equal(stars.stats.count, 8);
  assert.equal(stars.stats.bounce, 3);
  assert.equal(stars.ranks.split, 1);
  near(stars.stats.cd, 0.2);
  stars.controls.spawn = false;
  stars.bricks = [brick(1, 322, 200)];
  for (let i = 0; i < 180 && stars.metrics.subShots === 0; i++) step(stars);
  const splits = stars.events.filter(e => e.type === 'fire' && e.tags.includes('split'));
  assert.ok(splits.length >= 2 && splits.length % 2 === 0);

  const nuke = demo('nuke');
  assert.equal(nuke.stats.count, 1);
  assert.equal(nuke.ranks.heavy, 3);
  assert.equal(nuke.ranks.charge, 0);
  assert.equal(nuke.ranks.blast, 5);
  assert.equal(nuke.ranks.chain, 3);
  nuke.controls.spawn = false;
  nuke.bricks = [];
  while (nuke.volleyCount < 5) step(nuke);
  const fifth = nuke.shots.filter(s => s.effects.heavy === 3);
  assert.ok(fifth.length >= 1);
  assert.equal(fifth[0].effects.blast, 5);
  assert.equal(fifth[0].effects.chain, 3);

  const tesla = demo('tesla');
  assert.equal(tesla.stats.count, 20);
  near(tesla.stats.cd, 0.1);
  assert.equal(tesla.ranks.lightning, 5);
  assert.equal(tesla.ranks.overload, 3);
  tesla.controls.spawn = false;
  tesla.bricks = [brick(1, 322, 200), brick(2, 400, 200, 10000, 5)];
  for (let i = 0; i < 180 && !tesla.events.some(e => e.type === 'damage' && e.tags.includes('lightning')); i++) step(tesla);
  assert.ok(tesla.events.some(e => e.type === 'damage' && e.tags.includes('lightning')));

  const ricochet = demo('ricochet');
  assert.equal(ricochet.stats.bounce, 15);
  assert.equal(ricochet.stats.lifetime, 21);
  near(ricochet.stats.speed, 1800);
  assert.equal(ricochet.ranks.momentum, 5);
  assert.equal(ricochet.ranks.accelerate, 3);
  assert.equal(ricochet.ranks.aim, 3);
  ricochet.controls.spawn = false;
  ricochet.bricks = [brick(1, 322, 200), brick(2, 200, 200, 10000, 2)];
  let bounced = null;
  for (let i = 0; i < 240 && !bounced; i++) {
    step(ricochet);
    bounced = ricochet.shots.find(s => s.kind === 'main' && s.brickBounces > 0);
  }
  assert.ok(bounced);
  assert.ok(Math.hypot(bounced.vx, bounced.vy) > bounced.launchSpeed);
  assert.equal(createShot(ricochet, 90).bounce, 15);
  assert.equal(createShot(ricochet, 90).ttl, 2520);

  const icefire = demo('icefire');
  assert.equal(icefire.ranks.frost, 5);
  assert.equal(icefire.ranks.shatter, 3);
  assert.equal(icefire.ranks.blast, 5);
  assert.equal(icefire.ranks.burn, 0);
  assert.equal(icefire.evolved.frost, 'nova');
  assert.ok(icefire.slots.includes('frost'));
  assert.equal(createShot(icefire, 90).effects.nova, true);
  icefire.controls.spawn = false;
  icefire.bricks = [brick(1, 322, 200, 400), brick(2, 400, 200, 10000, 5)];
  for (let i = 0; i < 180 && icefire.bricks.find(b => b.id === 2)?.status.frozenUntil === undefined; i++) step(icefire);
  assert.ok(icefire.bricks.find(b => b.id === 2)?.status.frozenUntil !== undefined);
});

test('stars and tesla fire the documented main-shot counts in one second', () => {
  const stars = demo('stars');
  stars.controls.spawn = false;
  stars.bricks = [];
  for (let i = 0; i < 120; i++) step(stars);
  assert.equal(stars.metrics.mainShots, 40);

  const tesla = demo('tesla');
  tesla.controls.spawn = false;
  tesla.bricks = [];
  for (let i = 0; i < 120; i++) step(tesla);
  assert.equal(tesla.metrics.mainShots, 200);
});

test('invalid slot count, missing prerequisites, and out-of-range HP or interval are rejected', () => {
  const seven = validatePreset({
    ranks: { blast: 1, chain: 1, burn: 1, lightning: 1, overload: 1, frost: 1, shatter: 1 }
  });
  assert.equal(seven.ok, false);
  assert.ok(seven.errors.some(error => error.includes('3 欄')));

  const missing = validatePreset({ ranks: { chain: 1 } });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some(error => error.includes('缺少前置')));

  assert.equal(validatePreset({ hp: 0 }).ok, false);
  assert.equal(validatePreset({ hp: 100001 }).ok, false);
  assert.equal(validatePreset({ hp: 1.5 }).ok, false);
  assert.equal(validatePreset({ interval: 0.2 }).ok, false);
  assert.equal(validatePreset({ interval: 5.1 }).ok, false);
  assert.equal(validatePreset({ level: 0 }).ok, false);
});

test('death off removes crossed bricks without ending or granting XP', () => {
  const run = hold(demo({ id: 'custom', death: false, ranks: {} }));
  run.bricks = [brick(1, 2, 844, 10, 0), brick(2, 82, 100, 10, 1)];
  const xp = run.xp, kills = run.metrics.kills;
  step(run);
  assert.equal(run.phase, 'running');
  assert.equal(run.xp, xp);
  assert.equal(run.metrics.kills, kills);
  assert.deepEqual(run.bricks.map(b => b.id), [2]);

  const lethal = hold(demo('stars'));
  lethal.bricks = [brick(1, 2, 844, 10, 0)];
  step(lethal);
  assert.equal(lethal.phase, 'over');
});

test('applying a new HP restarts the demo at tick 0', () => {
  const run = demo('stars');
  for (let i = 0; i < 30; i++) step(run);
  assert.ok(run.tick > 0);
  const checked = validatePreset({ ...run.preset, hp: 800 });
  assert.equal(checked.ok, true);
  const next = createRun({ seed: 42, mode: 'demo', preset: checked.config });
  assert.equal(next.tick, 0);
  assert.equal(next.phase, 'running');
  assert.ok(next.bricks.every(b => b.hp === 800 && b.kind === 'normal'));
  assert.equal(next.bricks.length, 108);

  const rejected = validatePreset({ ...run.preset, hp: 0 });
  assert.equal(rejected.ok, false);
  assert.equal(run.tick, 30);
});

test('demo ignores profile tech, skips card selection, and does not write localStorage', () => {
  const writes = [];
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    setItem(key, value) { writes.push([key, value]); },
    getItem() { return null; },
    removeItem() {},
    clear() {}
  };
  try {
    const profile = { tech: { damage: 5, haste: 10, xp: 3 } };
    const plain = demo('stars');
    const tech = demo('stars', { profile });
    assert.deepEqual(tech.stats, plain.stats);
    assert.equal(tech.startStats.damage, 7);
    tech.xp = 10000;
    step(tech);
    assert.equal(tech.phase, 'running');
    assert.equal(tech.level, 50);

    const ended = hold(demo('nuke', { profile }));
    ended.bricks = [brick(1, 2, 844, 10, 0)];
    step(ended);
    assert.equal(ended.phase, 'over');
    assert.deepEqual(writes, []);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test('demo spawn stays normal after 30 seconds and uses the preset interval', () => {
  const run = demo({ id: 'custom', death: false, ranks: {}, interval: 1 });
  run.controls.fire = false;
  run.autoFire = false;
  run.bricks = [];
  for (let i = 0; i < 119; i++) step(run);
  assert.equal(run.bricks.length, 0);
  step(run);
  assert.equal(run.bricks.length, 9);
  assert.ok(run.bricks.every(b => b.kind === 'normal' && b.hp === 500));
  for (let i = 0; i < 31 * 120; i++) step(run);
  assert.ok(run.bricks.every(b => b.kind === 'normal'));
});
