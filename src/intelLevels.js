const LEVEL_PROGRESS_KEY = 'aftershock-intel-levels-v1';

export const INTEL_LEVELS = [
  {
    id: 'lvl_1',
    number: 1,
    shortLabel: 'LVL 1: CORE ULTRA CORRIDOR',
    name: 'CORE ULTRA CORRIDOR',
    zone: 'Tech & Lake Basin',
    theme: 'On-device AI flood early-warning across a growing smart-city sector.',
    briefing: 'Deploy drains & coastal hubs cleanly. Hold 75%+ citizen safety across 3 waves!',
    starterBudget: 15000,
    targetWaves: 3,
    hazardPaceMultiplier: 1.0,
    targetSafetyPct: 75,
    campaignSeconds: 600,
  },
  {
    id: 'lvl_2',
    number: 2,
    shortLabel: 'LVL 2: OPENVINO SURGE ZONE',
    name: 'OPENVINO SURGE ZONE',
    zone: 'Seismic & Monsoon Crossfire',
    theme: 'Aftershocks stress city structures while heavy rain tests rapid adaptation.',
    briefing: 'Faster storms & tremors incoming! Keep 80%+ citizen safety through 3 waves.',
    starterBudget: 12000,
    targetWaves: 3,
    hazardPaceMultiplier: 1.15,
    targetSafetyPct: 80,
    campaignSeconds: 600,
  },
  {
    id: 'lvl_3',
    number: 3,
    shortLabel: 'LVL 3: XEON & AI PC CITADEL',
    name: 'XEON & AI PC CITADEL',
    zone: 'High-Density Megacity Crisis',
    theme: 'Peak urban resilience test balancing high population density, critical hubs, and compound waves.',
    briefing: 'Elite resilience challenge: survive 4 intense waves with 85%+ citizen safety!',
    starterBudget: 10000,
    targetWaves: 4,
    hazardPaceMultiplier: 1.3,
    targetSafetyPct: 85,
    campaignSeconds: 600,
  },
];

function safeReadProgress() {
  const fallback = { selectedId: 'lvl_1', unlockedIds: ['lvl_1'], completedIds: [] };
  try {
    const raw = localStorage.getItem(LEVEL_PROGRESS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const unlocked = new Set(['lvl_1', ...(Array.isArray(parsed?.unlockedIds) ? parsed.unlockedIds : [])]);
    const completed = Array.isArray(parsed?.completedIds) ? parsed.completedIds : [];
    const selectedId =
      parsed?.selectedId && unlocked.has(parsed.selectedId) ? parsed.selectedId : 'lvl_1';
    return { selectedId, unlockedIds: [...unlocked], completedIds: completed };
  } catch {
    return fallback;
  }
}

function safeWriteProgress(prog) {
  try {
    localStorage.setItem(LEVEL_PROGRESS_KEY, JSON.stringify(prog));
    return true;
  } catch {
    return false;
  }
}

export function getLevelById(id) {
  return INTEL_LEVELS.find((l) => l.id === id) || INTEL_LEVELS[0];
}

export function getLevelProgress() {
  return safeReadProgress();
}

export function getSelectedLevel() {
  const prog = safeReadProgress();
  return getLevelById(prog.selectedId);
}

export function selectIntelLevel(levelId) {
  const prog = safeReadProgress();
  if (!prog.unlockedIds.includes(levelId)) return getLevelById(prog.selectedId);
  prog.selectedId = levelId;
  safeWriteProgress(prog);
  return getLevelById(levelId);
}

export function markIntelLevelCleared(levelId) {
  const prog = safeReadProgress();
  const completedSet = new Set(prog.completedIds);
  completedSet.add(levelId);
  const unlockedSet = new Set(prog.unlockedIds);

  const idx = INTEL_LEVELS.findIndex((l) => l.id === levelId);
  const nextLevel = idx >= 0 && idx + 1 < INTEL_LEVELS.length ? INTEL_LEVELS[idx + 1] : null;
  let newlyUnlocked = null;
  if (nextLevel && !unlockedSet.has(nextLevel.id)) {
    unlockedSet.add(nextLevel.id);
    newlyUnlocked = nextLevel;
  }

  const nextProg = {
    selectedId: prog.selectedId,
    unlockedIds: [...unlockedSet],
    completedIds: [...completedSet],
  };
  safeWriteProgress(nextProg);
  return { progress: nextProg, nextLevel, newlyUnlocked };
}

export function getNextUnlockedLevelId(currentLevelId) {
  const prog = safeReadProgress();
  const idx = INTEL_LEVELS.findIndex((l) => l.id === currentLevelId);
  const next = idx >= 0 && idx + 1 < INTEL_LEVELS.length ? INTEL_LEVELS[idx + 1] : INTEL_LEVELS[0];
  return prog.unlockedIds.includes(next.id) ? next.id : INTEL_LEVELS[0].id;
}
