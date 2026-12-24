import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dispatch, step } from '../dist/game/engine.mjs';
import { emptyProfile, loadProfile, purchase, saveProfile, STORAGE_KEY } from '../dist/game/profile.mjs';

test('normal runs start with automatic aim and fire', () => {
  const run = createRun({ seed: 42 });
  run.controls.spawn = false;
  run.bricks = [];
  assert.equal(run.autoAim, true);
  assert.equal(run.autoFire, true);
  step(run);
  assert.equal(run.metrics.mainShots, 1);
  assert.equal(dispatch(run, { type: 'aim', turn: -1 }), true);
  const before = run.cannon.angle;
  step(run);
  assert.ok(run.cannon.angle < before);
  assert.equal(dispatch(run, { type: 'fire', held: true }), true);
  step(run);
  assert.equal(run.metrics.mainShots, 1);
  dispatch(run, { type: 'pause' });
  assert.equal(dispatch(run, { type: 'fire', held: true }), false);
  assert.equal(dispatch(run, { type: 'aim', turn: 1 }), false);
});

test('cooldown recovers while the trigger is released and a tap fires when ready', () => {
  const run = createRun({ seed: 42 });
  run.autoFire = false;
  run.controls.spawn = false;
  run.bricks = [];
  for (let i = 0; i < 30; i++) step(run);
  assert.equal(run.metrics.mainShots, 0);
  assert.equal(run.cannon.cooldown, 0);
  dispatch(run, { type: 'fire', held: true });
  step(run);
  assert.equal(run.metrics.mainShots, 1);
  dispatch(run, { type: 'fire', held: false });
  const cooling = run.cannon.cooldown;
  assert.ok(cooling > 0);
  step(run);
  assert.ok(run.cannon.cooldown < cooling);
  dispatch(run, { type: 'fire', held: true });
  step(run);
  assert.equal(run.metrics.mainShots, 1);
  dispatch(run, { type: 'fire', held: false });
  for (let i = 0; i < 120; i++) step(run);
  assert.equal(run.cannon.cooldown, 0);
  dispatch(run, { type: 'fire', held: true });
  step(run);
  assert.equal(run.metrics.mainShots, 2);
});

test('touch aim overrides automatic aim and a fresh run targets bricks', () => {
  const run = createRun();
  run.controls.spawn = false;
  run.bricks = [{ id: 1, x: 322, y: 200, w: 76, h: 36, hp: 10000, maxHp: 10000, column: 4, speed: 0, status: {} }];
  dispatch(run, { type: 'aim', angle: 45 });
  step(run);
  assert.equal(run.cannon.angle, 45);

  const assisted = createRun();
  assisted.controls.spawn = false;
  assisted.bricks = [{ id: 1, x: 82, y: 800, w: 76, h: 36, hp: 10000, maxHp: 10000, column: 1, speed: 0, status: {} }];
  assert.equal(assisted.autoAim, true);
  assert.equal(assisted.autoFire, true);
  const start = assisted.cannon.angle;
  step(assisted);
  assert.notEqual(assisted.cannon.angle, start);
  assert.equal(assisted.metrics.mainShots, 1);
});

test('demo forces auto aim and auto fire without writing tech', () => {
  const profile = emptyProfile();
  const demo = createRun({ mode: 'demo', preset: 'stars', profile });
  assert.equal(demo.autoAim, true);
  assert.equal(demo.autoFire, true);
  demo.controls.spawn = false;
  demo.bricks = [];
  step(demo);
  assert.equal(demo.metrics.mainShots, 8);
  assert.equal(profile.tech.autoAim, undefined);
  assert.equal(profile.tech.autoFire, undefined);
});

test('automatic technology cannot be purchased and old purchases are refunded once', () => {
  const profile = emptyProfile();
  profile.parts = 10;
  assert.equal(purchase(profile, 'autoAim').ok, false);
  assert.equal(purchase(profile, 'autoFire').ok, false);
  assert.equal(profile.parts, 10);
  assert.equal(createRun({ profile }).autoAim, true);
  assert.equal(createRun({ profile }).autoFire, true);

  const storage = {
    raw: JSON.stringify({
      version: 1, parts: 3, tech: { damage: 0, haste: 0, xp: 0, analysis: 0, autoAim:1, autoFire:1 },
      achievements: { bounceHits: 0, turretSkin: false, rapid: false },
      selectedCannon: 'normal', normalBest: null, lastSettledRunId: null
    }),
    getItem(key) { return key === STORAGE_KEY ? this.raw : null; },
    setItem(key, value) { if (key === STORAGE_KEY) this.raw = String(value); }
  };
  const loaded = loadProfile(storage);
  assert.equal(loaded.tech.autoAim, undefined);
  assert.equal(loaded.tech.autoFire, undefined);
  assert.equal(loaded.parts,13);
  assert.equal(saveProfile(loaded, storage).ok, true);
  assert.equal(JSON.parse(storage.raw).tech.autoAim, undefined);
  assert.equal(loadProfile(storage).parts,13);
});
