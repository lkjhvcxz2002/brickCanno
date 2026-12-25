import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dispatch } from '../dist/game/engine.mjs';
import { catalog } from '../dist/game/catalog.mjs';
import { derive, offer } from '../dist/game/upgrades.mjs';

const caps = {
  bounce: Infinity, pierce: Infinity, count: 19, damage: Infinity, haste: 22, choice: 2, xp: Infinity,
  finisher: Infinity, size: 10, crit: Infinity,
  blast: 5, chain: 3, burn: 3, lightning: 5, overload: 3, frost: 5, shatter: 3, split: 3,
  momentum: 5, accelerate: 3, aim: 3, heavy: 3, charge: 3, turret: 2, nova: 1, plasma: 1, fission: 1
};
const requires = {
  chain: { blast: 1 }, overload: { lightning: 1 }, shatter: { frost: 1 },
  nova: { frost: 5, blast: 3 }, plasma: { lightning: 5, bounce: 5 }, fission: { blast: 5, split: 3 }
};
const sources = { nova: 'frost', plasma: 'lightning', fission: 'blast' };
const notes = {
  bounce: ['反彈', '10%', '3600', '一秒'], pierce: ['穿過'], count: ['100%'], damage: ['50%'], haste: ['85%', '0.10'],
  choice: ['下一組'], xp: ['20%'], finisher: ['30%'],
  size: ['20%'], crit: ['10', '100%', '0.5'],
  blast: ['範圍'], chain: ['60%'], burn: ['半秒', '四次'], lightning: ['180', '45%'],
  overload: ['三次'], frost: ['20%', '2 秒', '三次'], shatter: ['凍結'], split: ['35%', '2 秒'],
  momentum: ['反彈'], accelerate: ['3 倍'], aim: ['最近'], heavy: ['速度'], charge: ['第 5 輪'],
  turret: ['50%'], nova: ['凍結 1 秒'], plasma: ['0.25', '30%', '120'], fission: ['4 顆', '25%']
};
const firstAfter = {
  blast: '40% / 半徑 84', chain: '1 層 / 60% 傷害', burn: '10% 傷害 × 4', lightning: '2 跳 / 45% 傷害',
  overload: '每 3 擊追加 100% 傷害', frost: '減速 20% / 2 秒', shatter: '凍結目標傷害 × 1.5',
  split: '2 顆 / 35% 傷害', momentum: '每次反彈 +15% 直擊傷害', accelerate: '每次反彈速度 +10%',
  aim: '偏轉最多 15°', heavy: '半徑 +50% / 速度 −10% / 傷害 +60%', charge: '第 5 輪傷害 × 2 / 半徑 × 1.5',
  turret: '1 座 / 每座 1 發/秒', nova: '直接爆炸凍結 1 秒', plasma: '120 單位 / 30% 傷害 / 0.25 秒',
  fission: '額外 4 顆 / 25% 傷害'
};
const requirementText = {
  chain: '需爆裂彈 Lv.1', overload: '需閃電彈 Lv.1', shatter: '需冰霜彈 Lv.1',
  nova: '需冰霜彈 Lv.5、爆裂彈 Lv.3', plasma: '需閃電彈 Lv.5、反彈 Lv.5', fission: '需爆裂彈 Lv.5、分裂彈 Lv.3'
};

function ready(id, rank) {
  const run = createRun();
  const card = catalog[id];
  Object.assign(run.ranks, requires[id] ?? {});
  if (card.type === 'evolution') run.slots = [card.source];
  else if (card.type === 'special' && rank > 0) run.slots = [id];
  run.ranks[id] = rank;
  run.stats = derive(run);
  run.phase = 'choosing';
  run.offerId = 2;
  return run;
}
function offered(id, rank) {
  const run = ready(id, rank);
  const others = Object.values(catalog).filter(card => card.id !== id && card.maxRank === Infinity);
  const need = run.stats.choiceCount - 1;
  run.offers = offer(run, Object.fromEntries([catalog[id], ...others.slice(0, need)].map(card => [card.id, card])));
  return run.offers.find(card => card.id === id);
}

test('catalog lists 10 base, 14 special and 3 evolution cards with caps and prerequisites', () => {
  const cards = Object.values(catalog);
  assert.equal(cards.filter(card => card.type === 'base').length, 10);
  assert.equal(cards.filter(card => card.type === 'special').length, 14);
  assert.equal(cards.filter(card => card.type === 'evolution').length, 3);
  assert.equal(cards.length, 27);
  assert.equal(catalog.sweep, undefined);
  assert.equal(catalog.speed, undefined);
  assert.equal(catalog.lifetime, undefined);
  assert.equal(catalog.critPower, undefined);
  for (const card of cards) {
    assert.equal(typeof card.name, 'string');
    assert.ok(card.name);
    assert.equal(typeof card.description, 'string');
    assert.ok(card.description);
    assert.equal(card.maxRank, caps[card.id]);
    assert.deepEqual(card.requires, requires[card.id] ?? {});
    if (card.type === 'evolution') assert.equal(card.source, sources[card.id]);
    for (const note of notes[card.id]) assert.ok(card.description.includes(note), card.id + ' ' + note);
  }
  assert.match(catalog.frost.description, /20%/);
  assert.doesNotMatch(catalog.frost.description, /8%/);
});

test('every card reports first and cap offer values, stable derive, and prerequisite text', () => {
  for (const card of Object.values(catalog)) {
    const fresh = offered(card.id, 0);
    assert.ok(fresh, card.id);
    assert.equal(fresh.requirement, requirementText[card.id] ?? '');
    assert.equal(fresh.slotCost, card.type === 'special' ? 1 : 0);
    if (card.type !== 'base') {
      assert.equal(fresh.before, card.type === 'evolution' ? fresh.before : '未取得');
      assert.equal(fresh.after, firstAfter[card.id]);
    } else {
      assert.notEqual(fresh.after, fresh.before);
    }
    const cap = card.id === 'haste' ? 15 : Number.isFinite(card.maxRank) ? card.maxRank : 30;
    if (cap > 1) {
      const grown = offered(card.id, cap - 1);
      assert.equal(grown.rank, cap - 1);
      assert.equal(grown.nextRank, cap);
      assert.notEqual(grown.after, grown.before);
    }
    const run = ready(card.id, Math.min(1, cap));
    assert.deepEqual(derive(run), derive(run));
    assert.deepEqual(derive(run), run.stats);
  }
});

test('cards stay unavailable until every prerequisite rank is met', () => {
  for (const [id, need] of Object.entries(requires)) {
    const run = ready(id, 0);
    const [missing, rank] = Object.entries(need)[0];
    run.ranks[missing] = rank - 1;
    run.stats = derive(run);
    const others = Object.values(catalog).filter(card => card.maxRank === Infinity);
    const pool = Object.fromEntries([catalog[id], ...others.slice(0, 5)].map(card => [card.id, card]));
    const cards = offer(run, pool);
    assert.ok(!cards.some(card => card.id === id), id);
    run.offers = [catalog[id]];
    assert.equal(dispatch(run, { type: 'pick', offerId: 2, id }), false);
  }
});
