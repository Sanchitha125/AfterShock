const RESILIENCE_STRUCTURE_IDS = new Set([
  'drain',
  'model:storm-drain',
  'pump',
  'model:pump-station',
  'seawall',
  'model:sea-wall',
  'wetland',
  'model:wetland-basin',
  'shelter',
  'model:safe-shelter',
  'quake',
  'model:seismic-hub',
  'park',
  'model:outdoor-fitness-park',
]);

export const INTEL_BONUS_RULES = {
  SILICON_SYNERGY: {
    id: 'SILICON_SYNERGY',
    title: 'SILICON SYNERGY',
    points: 250,
    desc: 'Intel AI Hub paired with 2+ resilience defenses',
  },
  ZERO_LAG_GUARDIAN: {
    id: 'ZERO_LAG_GUARDIAN',
    title: 'ZERO-LAG GUARDIAN',
    points: 200,
    desc: 'Wave cleared with Citizen Safety >= 85%',
  },
  RAPID_GRANT_BOOST: {
    id: 'RAPID_GRANT_BOOST',
    title: 'RAPID GRANT BOOST',
    points: 150,
    desc: 'Funding mini-game challenge completed',
  },
  PERFECT_CITADEL: {
    id: 'PERFECT_CITADEL',
    title: 'PERFECT CITADEL',
    points: 300,
    desc: 'Mission victory with Citizen Safety >= 90%',
  },
};

export function showIntelBonusToast(title, points, detail = '') {
  try {
    let stack = document.querySelector('.intel-bonus-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'intel-bonus-toast-stack';
      document.body.appendChild(stack);
    }
    const el = document.createElement('div');
    el.className = 'intel-bonus-toast';
    el.innerHTML = `
      <span class="ibt-bolt">⚡</span>
      <div class="ibt-text">
        <strong>INTEL BONUS +${points} PTS!</strong>
        <small>${title}${detail ? ` · ${detail}` : ''}</small>
      </div>
    `;
    stack.appendChild(el);
    setTimeout(() => {
      el.classList.add('hiding');
      setTimeout(() => {
        el.remove();
        if (stack && !stack.children.length) stack.remove();
      }, 250);
    }, 3200);
  } catch {
    // Non-blocking toast should never throw into gameplay
  }
}

export function createIntelBonusTracker() {
  let state = {
    totalBonus: 0,
    siliconSynergyAwarded: false,
    perfectCitadelAwarded: false,
    log: [],
  };

  const award = (rule, detail = '') => {
    state.totalBonus += rule.points;
    state.log.push({ id: rule.id, title: rule.title, points: rule.points, detail });
    showIntelBonusToast(rule.title, rule.points, detail);
    return rule.points;
  };

  return {
    reset() {
      state = {
        totalBonus: 0,
        siliconSynergyAwarded: false,
        perfectCitadelAwarded: false,
        log: [],
      };
    },
    checkSiliconSynergy(buildingsIterable, intelHubBuilt) {
      try {
        if (state.siliconSynergyAwarded || !intelHubBuilt) return 0;
        let defenseCount = 0;
        for (const b of buildingsIterable) {
          if (b && b.status !== 'destroyed' && RESILIENCE_STRUCTURE_IDS.has(b.id)) {
            defenseCount++;
          }
        }
        if (defenseCount >= 2) {
          state.siliconSynergyAwarded = true;
          return award(INTEL_BONUS_RULES.SILICON_SYNERGY, `${defenseCount} defenses linked`);
        }
      } catch {
        // safe
      }
      return 0;
    },
    onWaveCleared(citizenSafetyPct) {
      try {
        if ((citizenSafetyPct ?? 0) >= 85) {
          return award(INTEL_BONUS_RULES.ZERO_LAG_GUARDIAN, `${Math.round(citizenSafetyPct)}% safety`);
        }
      } catch {
        // safe
      }
      return 0;
    },
    onGrantMiniGameWon() {
      try {
        return award(INTEL_BONUS_RULES.RAPID_GRANT_BOOST, 'Grant challenge cleared');
      } catch {
        return 0;
      }
    },
    onMissionVictory(citizenSafetyPct) {
      try {
        if (!state.perfectCitadelAwarded && (citizenSafetyPct ?? 0) >= 90) {
          state.perfectCitadelAwarded = true;
          return award(INTEL_BONUS_RULES.PERFECT_CITADEL, `${Math.round(citizenSafetyPct)}% safety`);
        }
      } catch {
        // safe
      }
      return 0;
    },
    getBreakdown(baseScore = 0) {
      const cleanBase = Math.max(0, Math.round(baseScore || 0));
      const bonusPoints = Math.max(0, Math.round(state.totalBonus || 0));
      return {
        baseScore: cleanBase,
        bonusPoints,
        finalScore: cleanBase + bonusPoints,
        entries: state.log.slice(),
      };
    },
  };
}
