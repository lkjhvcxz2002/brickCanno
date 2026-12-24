import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, getView } from '../dist/game/engine.mjs';
import { createShot, moveShots } from '../dist/game/physics.mjs';
import { derive } from '../dist/game/upgrades.mjs';
import {
  STORAGE_KEY, MEMORY_WARNING, emptyProfile, loadProfile, saveProfile,
  purchase, selectCannon, award
} from '../dist/game/profile.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    raw(key = STORAGE_KEY) { return map.get(key) ?? null; }
  };
}
function settledRun(profile, { level = 4, kills = 25, seconds = 65, bounceHits = 0, runId = 'run-a' } = {}) {
  const run = createRun({ profile, runId });
  run.level = level;
  run.metrics.kills = kills;
  run.metrics.bounceHits = bounceHits;
  run.tick = seconds * 120;
  run.endedAt = run.tick;
  run.phase = 'over';
  return run;
}

test('settling Lv.4, 25 kills and 65 seconds awards 7 parts once, and the first damage tech costs 5', () => {
  const profile = emptyProfile();
  const run = settledRun(profile);
  const first = award(profile, run);
  assert.equal(first.awarded, true);
  assert.equal(first.parts, 7);
  assert.equal(profile.parts, 7);
  const again = award(profile, run);
  assert.equal(again.awarded, false);
  assert.equal(profile.parts, 7);

  const current = createRun({ profile, runId: 'run-live' });
  assert.equal(purchase(profile, 'damage').ok, true);
  assert.equal(profile.parts, 2);
  near(current.stats.damage, 7);
  const next = createRun({ profile, runId: 'run-next' });
  near(next.startStats.damage, 7.35);
  near(next.stats.damage, 7.35);

  profile.parts = 4;
  const before = profile.parts;
  assert.equal(purchase(profile, 'haste').ok, false);
  assert.equal(profile.parts, before);
  assert.ok(profile.parts >= 0);
});

test('bounce hits unlock the turret skin at 50 and 600 seconds unlocks the rapid cannon', () => {
  const profile = emptyProfile();
  profile.achievements.bounceHits = 49;
  const early = award(profile, settledRun(profile, { bounceHits: 0, seconds: 599, runId: 'run-599' }));
  assert.equal(early.unlocks.includes('副砲新外觀'), false);
  assert.equal(profile.achievements.turretSkin, false);
  assert.equal(profile.achievements.rapid, false);

  const skin = award(profile, settledRun(profile, { bounceHits: 1, seconds: 10, runId: 'run-50' }));
  assert.equal(profile.achievements.bounceHits, 50);
  assert.equal(profile.achievements.turretSkin, true);
  assert.ok(skin.unlocks.includes('副砲新外觀'));

  const rapid = award(profile, settledRun(profile, { seconds: 600, runId: 'run-600' }));
  assert.equal(profile.achievements.rapid, true);
  assert.ok(rapid.unlocks.includes('速射砲'));
  assert.equal(selectCannon(profile, 'rapid').ok, true);
  const run = createRun({ profile, runId: 'run-rapid' });
  near(run.startStats.damage, 5.6);
  near(run.startStats.cd, 0.8);
  assert.equal(run.stats.bounce, 0);
  const demo = createRun({ mode: 'demo', profile, preset: 'stars', runId: 'run-demo' });
  near(demo.startStats.damage, 7);
  near(demo.startStats.cd, 1);
});

test('a direct hit after a brick bounce increments bounceHits only when the shield does not block', () => {
  const run = createRun();
  run.controls.spawn = false;
  run.controls.fire = false;
  run.ranks.bounce = 1;
  run.stats = derive(run);
  const brick = { id: 1, x: 100, y: 200, w: 40, h: 36, hp: 10000, maxHp: 10000, column: 1, speed: 0, status: {} };
  run.bricks = [brick];
  const shot = { ...createShot(run, 90), x: 120, y: 244, vx: 0, vy: -1440, damage: 10, crit: 0, bounce: 1 };
  run.shots = [shot];
  moveShots(run);
  assert.equal(run.metrics.bounceHits, 0);
  shot.x = 120; shot.y = 244; shot.vx = 0; shot.vy = -1440; shot.contacts.clear();
  moveShots(run);
  assert.equal(shot.brickBounces, 1);
  assert.equal(run.metrics.bounceHits, 1);

  const shielded = createRun();
  shielded.ranks.bounce = 1;
  shielded.stats = derive(shielded);
  const guard = { id: 2, x: 100, y: 200, w: 40, h: 36, hp: 10000, maxHp: 10000, column: 1, speed: 0, status: {}, kind: 'shield', shield: 3 };
  shielded.bricks = [guard];
  const blocked = { ...createShot(shielded, 90), x: 120, y: 244, vx: 0, vy: -1440, damage: 10, crit: 0, bounce: 1, brickBounces: 1 };
  shielded.shots = [blocked];
  moveShots(shielded);
  assert.equal(shielded.metrics.bounceHits, 0);
});

test('corrupt saves, unknown versions, and storage failures keep the original text and stay playable', () => {
  const broken = memoryStorage({ [STORAGE_KEY]: '{bad' });
  const corrupt = loadProfile(broken);
  assert.equal(corrupt.persistent, false);
  assert.equal(corrupt.corruptRaw, '{bad');
  assert.ok(corrupt.warning);
  assert.equal(saveProfile(corrupt, broken).ok, false);
  assert.equal(broken.raw(), '{bad');
  assert.equal(createRun({ profile: corrupt }).stats.damage, 7);

  const versioned = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 2, parts: 9 }) });
  const unknown = loadProfile(versioned);
  assert.equal(unknown.parts, 0);
  assert.equal(unknown.corruptRaw, JSON.stringify({ version: 2, parts: 9 }));
  assert.equal(saveProfile(unknown, versioned).ok, false);
  assert.equal(versioned.raw(), JSON.stringify({ version: 2, parts: 9 }));

  const unreadable = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const denied = loadProfile(unreadable);
  assert.equal(denied.warning, MEMORY_WARNING);
  assert.equal(denied.persistent, false);

  const storage = memoryStorage();
  const profile = emptyProfile();
  profile.parts = 7;
  assert.equal(saveProfile(profile, storage).ok, true);
  storage.setItem = () => { throw new Error('quota'); };
  profile.parts = 12;
  const failed = saveProfile(profile, storage);
  assert.equal(failed.ok, false);
  assert.ok(profile.warning);
  assert.equal(JSON.parse(storage.raw()).parts, 7);
  assert.equal(loadProfile(null).warning, MEMORY_WARNING);
});

test('demo, restart, and leaving home do not change the normal save', () => {
  const storage = memoryStorage();
  const profile = emptyProfile();
  profile.parts = 7;
  saveProfile(profile, storage);
  const before = storage.raw();

  const demo = createRun({ mode: 'demo', profile, preset: 'stars', runId: 'demo-1' });
  demo.controls.fire = false;
  demo.autoFire = false;
  demo.bricks = [{ id: 1, column: 0, x: 2, y: 844, w: 76, h: 36, hp: 10, maxHp: 10, speed: 0, status: {}, kind: 'normal' }];
  step(demo);
  assert.equal(demo.phase, 'over');
  assert.equal(profile.parts, 7);
  assert.equal(storage.raw(), before);

  const abandoned = createRun({ profile, runId: 'run-quit' });
  abandoned.metrics.kills = 40;
  abandoned.tick = 1200;
  assert.equal(profile.parts, 7);
  assert.equal(profile.lastSettledRunId, null);
  assert.equal(getView(abandoned).profileSummary.parts, 7);
  assert.equal(storage.raw(), before);
});

test('saved profile reloads tech, cannon choice and best record', () => {
  const storage = memoryStorage();
  const profile = emptyProfile();
  profile.parts = 2;
  profile.tech.damage = 1;
  profile.achievements.rapid = true;
  profile.selectedCannon = 'rapid';
  profile.normalBest = { timeSec: 65, level: 4, kills: 25 };
  profile.lastSettledRunId = 'run-a';
  assert.equal(saveProfile(profile, storage).ok, true);
  const loaded = loadProfile(storage);
  assert.equal(loaded.parts, 2);
  assert.equal(loaded.tech.damage, 1);
  assert.equal(loaded.selectedCannon, 'rapid');
  assert.deepEqual(loaded.normalBest, { timeSec: 65, level: 4, kills: 25 });
  near(createRun({ profile: loaded }).startStats.damage, 5.6 * 1.05);
});
