import { BASE } from './config.mjs';

export const STORAGE_KEY = 'brick-cannon.v1';
export const MEMORY_WARNING = '本次進度僅保留到關閉頁面';
export const TECH = Object.freeze({
  damage: Object.freeze({ id: 'damage', name: '火藥改良', max: 20 }),
  haste: Object.freeze({ id: 'haste', name: '自動裝填', max: 10 }),
  xp: Object.freeze({ id: 'xp', name: '經驗研究', max: 15 }),
  analysis: Object.freeze({ id: 'analysis', name: '戰術分析', max: 5 })
});
export const CANNONS = Object.freeze({
  normal: Object.freeze({ id: 'normal', name: '一般砲', damage: BASE.damage, cd: BASE.cd }),
  rapid: Object.freeze({ id: 'rapid', name: '速射砲', damage: 5.6, cd: 0.8 })
});

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function emptyProfile() {
  return {
    version: 1,
    parts: 0,
    tech: { damage: 0, haste: 0, xp: 0, analysis: 0 },
    achievements: { bounceHits: 0, turretSkin: false, rapid: false },
    selectedCannon: 'normal',
    normalBest: null,
    lastSettledRunId: null,
    warning: null,
    corruptRaw: null,
    persistent: true
  };
}

export function cannonFor(profile, mode = 'normal') {
  if (mode === 'demo') return CANNONS.normal;
  if (profile?.selectedCannon === 'rapid' && profile.achievements?.rapid) return CANNONS.rapid;
  return CANNONS.normal;
}

export function techCost(rank) {
  return 5 * (rank + 1);
}

export function rerollsFor(profile) {
  return 3 + (profile?.tech?.analysis ?? 0);
}

function dataOf(profile) {
  return {
    version: 1,
    parts: profile.parts,
    tech: { ...profile.tech },
    achievements: { ...profile.achievements },
    selectedCannon: profile.selectedCannon,
    normalBest: profile.normalBest ? { ...profile.normalBest } : null,
    lastSettledRunId: profile.lastSettledRunId
  };
}

function validBest(best) {
  if (best === null) return true;
  return best && typeof best === 'object'
    && typeof best.timeSec === 'number' && Number.isFinite(best.timeSec) && best.timeSec >= 0
    && isInt(best.level, 1, 100000)
    && isInt(best.kills, 0, 100000000);
}

function parseProfile(raw) {
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object' || data.version !== 1) throw new Error('bad version');
  if (!isInt(data.parts, 0, 100000000)) throw new Error('bad parts');
  const tech = data.tech;
  if (!tech || typeof tech !== 'object') throw new Error('bad tech');
  for (const item of Object.values(TECH)) {
    const value = tech[item.id];
    if (!isInt(value, 0, item.max)) throw new Error('bad tech');
  }
  const achievements = data.achievements;
  if (!achievements || typeof achievements !== 'object') throw new Error('bad achievements');
  if (!isInt(achievements.bounceHits, 0, 100000000)) throw new Error('bad bounce');
  if (typeof achievements.turretSkin !== 'boolean' || typeof achievements.rapid !== 'boolean') throw new Error('bad flags');
  if (data.selectedCannon !== 'normal' && data.selectedCannon !== 'rapid') throw new Error('bad cannon');
  if (!validBest(data.normalBest)) throw new Error('bad best');
  if (data.lastSettledRunId !== null && typeof data.lastSettledRunId !== 'string') throw new Error('bad run id');
  const profile = emptyProfile();
  // Refund obsolete purchases; subsequent saves omit the old technology keys.
  profile.parts = Math.min(100000000,data.parts + 5 * Number(tech.autoAim===1) + 5 * Number(tech.autoFire===1));
  profile.tech = { damage: tech.damage, haste: tech.haste, xp: tech.xp, analysis: tech.analysis };
  profile.achievements = {
    bounceHits: achievements.bounceHits,
    turretSkin: achievements.bounceHits >= 50 || achievements.turretSkin,
    rapid: achievements.rapid
  };
  profile.selectedCannon = data.selectedCannon === 'rapid' && profile.achievements.rapid ? 'rapid' : 'normal';
  profile.normalBest = data.normalBest ? { timeSec: data.normalBest.timeSec, level: data.normalBest.level, kills: data.normalBest.kills } : null;
  profile.lastSettledRunId = data.lastSettledRunId;
  return profile;
}

function memoryProfile(warning, corruptRaw = null) {
  const profile = emptyProfile();
  profile.persistent = false;
  profile.warning = warning;
  profile.corruptRaw = corruptRaw;
  return profile;
}

export function loadProfile(storage) {
  if (!storage) return memoryProfile(MEMORY_WARNING);
  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return memoryProfile(MEMORY_WARNING);
  }
  if (raw == null || raw === '') return emptyProfile();
  try {
    return parseProfile(raw);
  } catch {
    return memoryProfile('存檔損壞，已改用本次記憶體進度，原資料未覆蓋。', raw);
  }
}

export function saveProfile(profile, storage) {
  if (!profile?.persistent || !storage) {
    return { ok: false, error: profile?.warning ?? MEMORY_WARNING };
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(dataOf(profile)));
    return { ok: true };
  } catch {
    profile.warning = '存檔寫入失敗，本次進度仍保留在記憶體。';
    return { ok: false, error: profile.warning };
  }
}

export function purchase(profile, techId) {
  const item = TECH[techId];
  if (!item) return { ok: false, error: '未知科技' };
  const rank = profile.tech[techId] ?? 0;
  if (rank >= item.max) return { ok: false, error: item.name + ' 已滿級' };
  const cost = techCost(rank);
  if (profile.parts < cost) return { ok: false, error: '零件不足' };
  profile.parts -= cost;
  profile.tech[techId] = rank + 1;
  return { ok: true, cost };
}

export function selectCannon(profile, id) {
  if (id !== 'normal' && id !== 'rapid') return { ok: false, error: '未知砲台' };
  if (id === 'rapid' && !profile.achievements.rapid) return { ok: false, error: '速射砲尚未解鎖' };
  profile.selectedCannon = id;
  return { ok: true };
}

export function partsFor(run) {
  const seconds = (run.endedAt ?? run.tick) / 120;
  return Math.floor(run.metrics.kills / 10) + Math.floor(seconds / 30) + run.level - 1;
}

export function award(profile, run) {
  if (!profile || run?.mode !== 'normal') return { awarded: false, parts: 0, unlocks: [] };
  if (profile.lastSettledRunId === run.runId) return { awarded: false, duplicate: true, parts: 0, unlocks: [] };
  const parts = partsFor(run);
  const unlocks = [];
  profile.parts += parts;
  profile.achievements.bounceHits += run.metrics.bounceHits ?? 0;
  if (!profile.achievements.turretSkin && profile.achievements.bounceHits >= 50) {
    profile.achievements.turretSkin = true;
    unlocks.push('副砲新外觀');
  }
  const timeSec = (run.endedAt ?? run.tick) / 120;
  if (!profile.achievements.rapid && timeSec >= 600) {
    profile.achievements.rapid = true;
    unlocks.push('速射砲');
  }
  if (!profile.normalBest || timeSec > profile.normalBest.timeSec) {
    profile.normalBest = { timeSec, level: run.level, kills: run.metrics.kills };
  }
  profile.lastSettledRunId = run.runId;
  return { awarded: true, parts, unlocks };
}

export function profileSummary(profile, awardResult = null) {
  if (!profile) return null;
  return {
    parts: profile.parts,
    tech: { ...profile.tech },
    achievements: { ...profile.achievements },
    selectedCannon: profile.selectedCannon,
    normalBest: profile.normalBest ? { ...profile.normalBest } : null,
    warning: profile.warning,
    award: awardResult
  };
}
