import { catalog } from './catalog.mjs';
import { SLOT_LIMIT } from './config.mjs';

const baseRanks = Object.freeze({ damage: 12, count: 7, haste: 16, bounce: 3 });
const presetList = [
  { id: 'stars', name: '滿天星', ranks: { split: 1 }, cd: 0.2 },
  { id: 'nuke', name: '核彈', ranks: { count: 0, haste: 2, heavy: 3, blast: 5, chain: 3 } },
  { id: 'tesla', name: '電磁機關砲', ranks: { count: 19, haste: 22, lightning: 5, overload: 3 } },
  { id: 'ricochet', name: '永動彈射', ranks: { bounce: 15, momentum: 5, accelerate: 3, aim: 3, lifetime: 4 } },
  { id: 'icefire', name: '冰火爆破', ranks: { frost: 5, shatter: 3, blast: 5 }, evolved: { frost: 'nova' } }
];

function blankRanks() {
  return Object.fromEntries(Object.keys(catalog).map(id => [id, 0]));
}

function presetById(id) {
  return presetList.find(preset => preset.id === id) ?? null;
}

function withDefaults(source) {
  const known = presetById(source.id);
  return {
    id: source.id ?? 'custom',
    name: source.name ?? known?.name ?? '自訂試演',
    level: source.level ?? 50,
    hp: source.hp ?? 500,
    interval: source.interval ?? 1,
    death: source.death ?? true,
    cd: source.cd === undefined ? known?.cd ?? null : source.cd,
    ranks: { ...blankRanks(), ...baseRanks, ...known?.ranks, ...source.ranks },
    evolved: { ...known?.evolved, ...source.evolved }
  };
}

function slotsFor(ranks, evolved) {
  const used = new Set(Object.values(evolved ?? {}));
  return Object.values(catalog)
    .filter(card => card.type === 'special' && (ranks[card.id] || 0) > 0 && !used.has(card.id))
    .map(card => card.id);
}

export function listPresets() {
  return Object.freeze(presetList.map(preset => Object.freeze(withDefaults(preset))));
}

export function validatePreset(input) {
  const errors = [];
  const source = typeof input === 'string' ? presetById(input) : input;
  if (!source || typeof source !== 'object') return { ok: false, errors: ['未知試演'], config: null };
  const config = withDefaults(source);
  if (!Number.isInteger(config.level) || config.level < 1) errors.push('等級標籤必須是正整數');
  if (!Number.isInteger(config.hp) || config.hp < 1 || config.hp > 100000) errors.push('HP 必須是 1 到 100000 的整數');
  if (typeof config.interval !== 'number' || config.interval < 0.25 || config.interval > 5) errors.push('生成間隔必須是 0.25 到 5 秒');
  if (typeof config.death !== 'boolean') errors.push('死亡判定必須是布林值');
  if (config.cd !== null && (typeof config.cd !== 'number' || config.cd < 0.1 || config.cd > 5)) errors.push('CD 覆寫必須是 0.10 到 5 秒');
  for (const [id, rank] of Object.entries(config.ranks)) {
    const card = catalog[id];
    if (!card || !Number.isInteger(rank) || rank < 0 || rank > card.maxRank) errors.push('卡等超出範圍：' + (card?.name ?? id));
  }
  const slots = slotsFor(config.ranks, config.evolved);
  if (slots.length > SLOT_LIMIT) errors.push('特殊能力超過 3 欄');
  for (const id of slots) {
    const card = catalog[id];
    if (!Object.entries(card.requires).every(([need, rank]) => config.ranks[need] >= rank)) errors.push(card.name + ' 缺少前置');
  }
  const evolved = {};
  for (const [sourceId, evolutionId] of Object.entries(config.evolved)) {
    const card = catalog[evolutionId];
    if (!card || card.type !== 'evolution' || card.source !== sourceId) {
      errors.push('未知進化：' + evolutionId);
      continue;
    }
    if (!slots.includes(sourceId)) errors.push(card.name + ' 缺少來源欄');
    if (!Object.entries(card.requires).every(([need, rank]) => config.ranks[need] >= rank)) errors.push(card.name + ' 缺少前置');
    evolved[sourceId] = evolutionId;
    config.ranks[evolutionId] = 1;
  }
  return {
    ok: errors.length === 0,
    errors,
    config: errors.length ? null : Object.freeze({ ...config, ranks: Object.freeze(config.ranks), evolved: Object.freeze(evolved), slots: Object.freeze(slots) })
  };
}
