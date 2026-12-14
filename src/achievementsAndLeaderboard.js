const PROFILE_STORAGE_KEY = 'aftershock-achievements-profile-v1';
const LOCAL_BOARD_KEY = 'aftershock-local-leaderboard-v1';
const BROADCAST_CHANNEL_NAME = 'aftershock-live-commanders-v1';

const SUPABASE_URL = (import.meta?.env?.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = import.meta?.env?.VITE_SUPABASE_ANON_KEY || '';
const SUPABASE_TABLE = import.meta?.env?.VITE_SUPABASE_LEADERBOARD_TABLE || 'aftershock_leaderboard';

export const ACHIEVEMENT_DEFS = [
  {
    id: 'first_responder',
    icon: '🚨',
    title: 'FIRST RESPONDER',
    desc: 'Complete your first disaster wave.',
    target: 1,
    valueOf: (p) => Math.min(1, p.wavesCompleted || 0),
  },
  {
    id: 'intel_ai_architect',
    icon: '🏢',
    title: 'INTEL AI ARCHITECT',
    desc: 'Construct the Intel AI Hub in a mission.',
    target: 1,
    valueOf: (p) => (p.intelHubBuilt ? 1 : 0),
  },
  {
    id: 'zero_lag_defender',
    icon: '⚡',
    title: 'ZERO-LAG DEFENDER',
    desc: 'Win a wave with Citizen Safety >= 90%.',
    target: 1,
    valueOf: (p) => (p.zeroLagWin ? 1 : 0),
  },
  {
    id: 'silicon_master',
    icon: '🧠',
    title: 'SILICON MASTER',
    desc: 'Clear all 3 puzzles in the Intel Power-Up Rescue mini-game.',
    target: 3,
    valueOf: (p) => Math.min(3, Array.isArray(p.clearedPuzzles) ? p.clearedPuzzles.length : 0),
  },
  {
    id: 'unbreakable_city',
    icon: '🛡',
    title: 'UNBREAKABLE CITY',
    desc: 'Beat your own Personal Best score 3 times.',
    target: 3,
    valueOf: (p) => Math.min(3, p.recordBeatCount || 0),
  },
];

const DEMO_RIVAL_ENTRIES = [
  {
    playerId: 'rival_aria_npu',
    callsign: 'CMDR_ARIA',
    score: 94,
    citizenSafety: 96,
    rank: 'S',
    engine: 'Intel Core Ultra NPU',
    status: 'MISSION VICTORY',
    isLive: true,
    updatedAt: Date.now() - 18000,
  },
  {
    playerId: 'rival_rohan_arc',
    callsign: 'ROHAN_ARC',
    score: 88,
    citizenSafety: 92,
    rank: 'S',
    engine: 'Intel Arc iGPU + MLP',
    status: 'PLAYING WAVE 3',
    isLive: true,
    updatedAt: Date.now() - 32000,
  },
  {
    playerId: 'rival_meera_v',
    callsign: 'MEERA_V',
    score: 79,
    citizenSafety: 87,
    rank: 'A',
    engine: 'WebGL On-Device',
    status: 'PLAYING WAVE 2',
    isLive: true,
    updatedAt: Date.now() - 45000,
  },
  {
    playerId: 'rival_vikram_k',
    callsign: 'VIKRAM_K',
    score: 71,
    citizenSafety: 81,
    rank: 'A',
    engine: 'Intel i5 + ONNX MLP',
    status: 'REBUILDING SECTOR',
    isLive: false,
    updatedAt: Date.now() - 180000,
  },
  {
    playerId: 'rival_tara_99',
    callsign: 'TARA_99',
    score: 62,
    citizenSafety: 74,
    rank: 'B',
    engine: 'WebGL On-Device',
    status: 'PLAYING WAVE 1',
    isLive: false,
    updatedAt: Date.now() - 420000,
  },
];

function scoreToRank(score) {
  if (score >= 85) return 'S';
  if (score >= 68) return 'A';
  if (score > 0) return 'B';
  return '—';
}

function rankOrder(rank) {
  return rank === 'S' ? 3 : rank === 'A' ? 2 : rank === 'B' ? 1 : 0;
}

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function makeDefaultProfile() {
  return {
    playerId: `cmdr_${Math.random().toString(36).slice(2, 8)}`,
    callsign: 'COMMANDER',
    bestScore: 0,
    bestSafetyPct: 0,
    bestRank: '—',
    fastestInferenceMs: null,
    recordBeatCount: 0,
    wavesCompleted: 0,
    intelHubBuilt: false,
    zeroLagWin: false,
    clearedPuzzles: [],
    unlockedBadges: [],
    lastRunScore: 0,
    lastRunWasRecord: false,
  };
}

export function getPlayerProfile() {
  const stored = safeReadJson(PROFILE_STORAGE_KEY, null);
  const base = makeDefaultProfile();
  if (!stored || typeof stored !== 'object') {
    safeWriteJson(PROFILE_STORAGE_KEY, base);
    return base;
  }
  return {
    ...base,
    ...stored,
    clearedPuzzles: Array.isArray(stored.clearedPuzzles) ? stored.clearedPuzzles : [],
    unlockedBadges: Array.isArray(stored.unlockedBadges) ? stored.unlockedBadges : [],
  };
}

export function setCommanderCallsign(nextCallsign) {
  const clean = String(nextCallsign || '')
    .trim()
    .toUpperCase()
    .slice(0, 20);
  if (!clean) return getPlayerProfile();
  const profile = getPlayerProfile();
  profile.callsign = clean;
  safeWriteJson(PROFILE_STORAGE_KEY, profile);
  updateLocalPlayerRow(profile);
  return profile;
}

export function getBadgeProgressList(profile = getPlayerProfile()) {
  const unlockedSet = new Set(profile.unlockedBadges || []);
  return ACHIEVEMENT_DEFS.map((def) => {
    const current = def.valueOf(profile);
    const unlocked = unlockedSet.has(def.id) || current >= def.target;
    const pct = Math.min(100, Math.round((current / def.target) * 100));
    return { ...def, current, unlocked, pct };
  });
}

function updateLocalPlayerRow(profile, liveFields = {}) {
  const rows = safeReadJson(LOCAL_BOARD_KEY, []);
  const existingIdx = Array.isArray(rows) ? rows.findIndex((r) => r.playerId === profile.playerId) : -1;
  const entry = {
    playerId: profile.playerId,
    callsign: profile.callsign || 'COMMANDER',
    score: Math.max(liveFields.score ?? 0, profile.bestScore || 0),
    citizenSafety: Math.max(liveFields.citizenSafety ?? 0, profile.bestSafetyPct || 0),
    rank: profile.bestRank !== '—' ? profile.bestRank : scoreToRank(liveFields.score ?? 0),
    engine: liveFields.engine || 'WebGL On-Device',
    status: liveFields.status || 'IN COMMAND',
    isLive: true,
    updatedAt: Date.now(),
  };
  const next = Array.isArray(rows) ? rows.slice() : [];
  if (existingIdx >= 0) next[existingIdx] = { ...next[existingIdx], ...entry };
  else next.push(entry);
  safeWriteJson(LOCAL_BOARD_KEY, next.slice(0, 40));
  return entry;
}

export function showAchievementUnlockedToast(badge) {
  if (!badge) return;
  let stack = document.querySelector('.achv-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'achv-toast-stack';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'achv-toast';
  el.innerHTML = `
    <div class="achv-toast-icon">${badge.icon}</div>
    <div class="achv-toast-body">
      <small>ACHIEVEMENT UNLOCKED!</small>
      <strong>${badge.title}</strong>
      <span>${badge.desc}</span>
    </div>
  `;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add('hiding');
    setTimeout(() => {
      el.remove();
      if (stack && !stack.children.length) stack.remove();
    }, 280);
  }, 3800);
}

// Live multi-tab + optional Supabase Realtime manager
const listeners = new Set();
let remoteEntries = new Map();
let presenceEntries = new Map();
let broadcastChannel = null;
let supabaseSocket = null;
let supabaseHeartbeat = null;
let supabaseConnected = false;
let lastBroadcastRow = null;

function notifyListeners() {
  const snapshot = getLeaderboardState();
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // keep isolated
    }
  });
}

function mergeLeaderboardRows() {
  const profile = getPlayerProfile();
  const localRows = safeReadJson(LOCAL_BOARD_KEY, []);
  const byId = new Map();

  for (const demo of DEMO_RIVAL_ENTRIES) {
    byId.set(demo.playerId, { ...demo });
  }
  if (Array.isArray(localRows)) {
    for (const r of localRows) {
      if (r && r.playerId) byId.set(r.playerId, { ...r });
    }
  }
  for (const [id, r] of remoteEntries.entries()) {
    byId.set(id, { ...byId.get(id), ...r });
  }
  for (const [id, p] of presenceEntries.entries()) {
    const prev = byId.get(id) || {};
    byId.set(id, { ...prev, ...p, isLive: true });
  }

  // Ensure current player always appears with "YOU" marker
  const cur = byId.get(profile.playerId) || updateLocalPlayerRow(profile);
  byId.set(profile.playerId, { ...cur, isSelf: true, isLive: true });

  return [...byId.values()].sort((a, b) => {
    if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
    return (b.citizenSafety || 0) - (a.citizenSafety || 0);
  });
}

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function getLeaderboardState() {
  const profile = getPlayerProfile();
  return {
    mode: supabaseConnected ? 'supabase-live' : 'local-demo',
    modeLabel: supabaseConnected ? 'LIVE NETWORK SYNC' : 'LOCAL / DEMO RANKINGS',
    rows: mergeLeaderboardRows(),
    profile,
    badges: getBadgeProgressList(profile),
  };
}

async function fetchSupabaseLeaderboard() {
  if (!isSupabaseConfigured()) return;
  try {
    const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?select=player_id,callsign,score,citizen_safety,rank,engine,status,updated_at&order=score.desc&limit=25`;
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data)) {
      remoteEntries.clear();
      for (const row of data) {
        if (!row?.player_id) continue;
        remoteEntries.set(row.player_id, {
          playerId: row.player_id,
          callsign: row.callsign || 'COMMANDER',
          score: Number(row.score || 0),
          citizenSafety: Number(row.citizen_safety || 0),
          rank: row.rank || scoreToRank(row.score || 0),
          engine: row.engine || 'Intel AI PC',
          status: row.status || 'ACTIVE',
          isLive: Date.now() - new Date(row.updated_at || 0).getTime() < 90000,
          updatedAt: new Date(row.updated_at || Date.now()).getTime(),
        });
      }
      notifyListeners();
    }
  } catch {
    // Graceful offline fallback
  }
}

async function upsertSupabaseScore(entry) {
  if (!isSupabaseConfigured() || !entry) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?on_conflict=player_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        player_id: entry.playerId,
        callsign: entry.callsign,
        score: entry.score,
        citizen_safety: entry.citizenSafety,
        rank: entry.rank,
        engine: entry.engine,
        status: entry.status,
        updated_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Graceful offline fallback
  }
}

function connectRealtimeTransport(playerRow) {
  // 1. Multi-tab offline BroadcastChannel for concurrent browser tabs on same PC
  if (typeof BroadcastChannel !== 'undefined' && !broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = (ev) => {
        const msg = ev?.data;
        if (!msg || !msg.playerId) return;
        if (msg.type === 'leave') {
          presenceEntries.delete(msg.playerId);
        } else if (msg.row) {
          presenceEntries.set(msg.playerId, { ...msg.row, isLive: true, updatedAt: Date.now() });
        }
        notifyListeners();
      };
    } catch {
      broadcastChannel = null;
    }
  }
  if (broadcastChannel && playerRow) {
    try {
      broadcastChannel.postMessage({ type: 'presence', playerId: playerRow.playerId, row: playerRow });
    } catch {
      // ignore
    }
  }

  // 2. Optional Supabase Realtime WebSocket (Presence + postgres_changes)
  if (!isSupabaseConfigured() || supabaseSocket) return;
  try {
    const wsBase = SUPABASE_URL.replace(/^http/i, 'ws');
    const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_KEY)}&vsn=1.0.0`;
    const ws = new WebSocket(wsUrl);
    supabaseSocket = ws;

    ws.onopen = () => {
      supabaseConnected = true;
      const topic = `realtime:public:${SUPABASE_TABLE}`;
      ws.send(
        JSON.stringify({
          topic,
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { self: true },
              presence: { key: playerRow?.playerId || 'cmdr' },
              postgres_changes: [{ event: '*', schema: 'public', table: SUPABASE_TABLE }],
            },
          },
          ref: '1',
        })
      );
      if (playerRow) {
        ws.send(
          JSON.stringify({
            topic,
            event: 'presence',
            payload: { type: 'presence', event: 'track', payload: playerRow },
            ref: '2',
          })
        );
      }
      supabaseHeartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(Date.now()) }));
        }
      }, 25000);
      fetchSupabaseLeaderboard();
      notifyListeners();
    };

    ws.onmessage = (ev) => {
      try {
        const pkt = JSON.parse(ev.data);
        if (pkt.event === 'postgres_changes') {
          fetchSupabaseLeaderboard();
        } else if (pkt.event === 'presence_state' && pkt.payload) {
          Object.entries(pkt.payload).forEach(([k, val]) => {
            const meta = val?.metas?.[0];
            if (meta) presenceEntries.set(k, { ...meta, isLive: true });
          });
          notifyListeners();
        } else if (pkt.event === 'presence_diff' && pkt.payload) {
          Object.entries(pkt.payload.joins || {}).forEach(([k, val]) => {
            const meta = val?.metas?.[0];
            if (meta) presenceEntries.set(k, { ...meta, isLive: true });
          });
          Object.keys(pkt.payload.leaves || {}).forEach((k) => presenceEntries.delete(k));
          notifyListeners();
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onerror = () => {
      supabaseConnected = false;
      notifyListeners();
    };
    ws.onclose = () => {
      supabaseConnected = false;
      supabaseSocket = null;
      if (supabaseHeartbeat) {
        clearInterval(supabaseHeartbeat);
        supabaseHeartbeat = null;
      }
      notifyListeners();
    };
  } catch {
    supabaseConnected = false;
  }
}

export function disconnectRealtimeLeaderboard() {
  if (broadcastChannel && lastBroadcastRow) {
    try {
      broadcastChannel.postMessage({ type: 'leave', playerId: lastBroadcastRow.playerId });
    } catch {
      // ignore
    }
  }
  if (broadcastChannel) {
    try {
      broadcastChannel.close();
    } catch {
      // ignore
    }
    broadcastChannel = null;
  }
  if (supabaseHeartbeat) {
    clearInterval(supabaseHeartbeat);
    supabaseHeartbeat = null;
  }
  if (supabaseSocket) {
    try {
      supabaseSocket.close();
    } catch {
      // ignore
    }
    supabaseSocket = null;
  }
  supabaseConnected = false;
}

export function subscribeLeaderboardUpdates(callback) {
  listeners.add(callback);
  const state = getLeaderboardState();
  connectRealtimeTransport(lastBroadcastRow);
  if (isSupabaseConfigured()) fetchSupabaseLeaderboard();
  callback(state);
  return () => {
    listeners.delete(callback);
    if (listeners.size === 0) {
      // Keep BroadcastChannel lightweight; close socket only if requested or keep idle
    }
  };
}

export function recordProgressSnapshot({
  callsign,
  score = 0,
  citizenSafety = 0,
  wave = 0,
  intelHubBuilt = false,
  clearedPuzzleId = null,
  isVictory = false,
  isWaveComplete = false,
  isMissionEnd = false,
  avgInferenceMs = null,
  engineLabel = 'WebGL On-Device',
  statusText = 'IN COMMAND',
} = {}) {
  const profile = getPlayerProfile();
  if (callsign && String(callsign).trim() && (!profile.callsign || profile.callsign === 'COMMANDER')) {
    profile.callsign = String(callsign).trim().toUpperCase().slice(0, 20);
  }

  const prevUnlocked = new Set(profile.unlockedBadges || []);
  const cleanScore = Math.max(0, Math.round(score || 0));
  const cleanSafety = Math.max(0, Math.min(100, Math.round(citizenSafety || 0)));

  if (intelHubBuilt) profile.intelHubBuilt = true;
  if (isWaveComplete || isVictory) {
    profile.wavesCompleted = Math.max(profile.wavesCompleted || 0, wave || 1) + (isWaveComplete ? 0 : 0);
    if (isWaveComplete) profile.wavesCompleted = (profile.wavesCompleted || 0) + 1;
    else if (isVictory && profile.wavesCompleted === 0) profile.wavesCompleted = 1;
  }
  if ((isWaveComplete || isVictory) && cleanSafety >= 90) {
    profile.zeroLagWin = true;
  }
  if (clearedPuzzleId && [1, 2, 3].includes(Number(clearedPuzzleId))) {
    const set = new Set(profile.clearedPuzzles || []);
    set.add(Number(clearedPuzzleId));
    profile.clearedPuzzles = [...set];
  }

  let isNewRecord = false;
  if ((isMissionEnd || isWaveComplete) && cleanScore > 0) {
    profile.lastRunScore = cleanScore;
    if (profile.bestScore > 0 && cleanScore > profile.bestScore) {
      isNewRecord = true;
      profile.recordBeatCount = (profile.recordBeatCount || 0) + 1;
    } else if (profile.bestScore === 0) {
      isNewRecord = true;
    }
    profile.bestScore = Math.max(profile.bestScore || 0, cleanScore);
    profile.lastRunWasRecord = isNewRecord;
  } else {
    profile.lastRunWasRecord = false;
  }

  profile.bestSafetyPct = Math.max(profile.bestSafetyPct || 0, cleanSafety);
  const runRank = scoreToRank(cleanScore);
  if (rankOrder(runRank) > rankOrder(profile.bestRank)) {
    profile.bestRank = runRank;
  }
  if (avgInferenceMs && avgInferenceMs > 0) {
    profile.fastestInferenceMs =
      profile.fastestInferenceMs === null
        ? Number(avgInferenceMs.toFixed(2))
        : Math.min(profile.fastestInferenceMs, Number(avgInferenceMs.toFixed(2)));
  }

  // Evaluate newly unlocked badges
  const badges = getBadgeProgressList(profile);
  const unlockedNow = [];
  for (const b of badges) {
    if (b.unlocked && !prevUnlocked.has(b.id)) {
      prevUnlocked.add(b.id);
      unlockedNow.push(b);
    }
  }
  profile.unlockedBadges = [...prevUnlocked];
  safeWriteJson(PROFILE_STORAGE_KEY, profile);

  const liveRow = updateLocalPlayerRow(profile, {
    score: cleanScore,
    citizenSafety: cleanSafety,
    engine: engineLabel,
    status: statusText,
  });
  lastBroadcastRow = liveRow;

  unlockedNow.forEach((b, idx) => {
    setTimeout(() => showAchievementUnlockedToast(b), idx * 350);
  });

  // Non-blocking realtime sync
  connectRealtimeTransport(liveRow);
  if (isSupabaseConfigured() && (isMissionEnd || isWaveComplete || unlockedNow.length)) {
    upsertSupabaseScore(liveRow);
  }
  notifyListeners();

  return { isNewRecord, unlockedNow, profile, badges };
}
