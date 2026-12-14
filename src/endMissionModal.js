function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeVictoryRank(score) {
  if (score >= 85) {
    return { letter: 'S', title: 'S-RANK: INTEL AI ARCHITECT', stars: 3 };
  }
  if (score >= 68) {
    return { letter: 'A', title: 'A-RANK: URBAN GUARDIAN', stars: 2 };
  }
  return { letter: 'B', title: 'B-RANK: FIRST RESPONDER', stars: 1 };
}

function renderStars(count) {
  let out = '';
  for (let i = 0; i < 3; i++) {
    out += i < count ? '<span>★</span>' : '<span class="dim">★</span>';
  }
  return out;
}

function startBackdropFx(canvas, isVictory) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const victoryPalette = ['#38BDF8', '#22D3EE', '#FACC15', '#22C55E'];
  const defeatPalette = ['#F59E0B', '#F97316', '#22D3EE'];

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const rockets = [];
  const sparks = [];
  const ambients = [];

  const spawnBurst = (bx, by, count = 42) => {
    const baseColor = victoryPalette[Math.floor(Math.random() * victoryPalette.length)];
    const accentColor = victoryPalette[Math.floor(Math.random() * victoryPalette.length)];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 1.8 + Math.random() * 4.4;
      sparks.push({
        x: bx,
        y: by,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        radius: 1.6 + Math.random() * 2.1,
        color: i % 3 === 0 ? accentColor : baseColor,
        life: 1,
        decay: 0.013 + Math.random() * 0.012,
        trail: [],
      });
    }
  };

  const launchRocket = () => {
    const edgeMargin = Math.max(60, width * 0.08);
    // Bias launches around left/right/top flanks of the centered card
    const sidePick = Math.random();
    let rx;
    let targetY;
    if (sidePick < 0.35) {
      rx = edgeMargin + Math.random() * Math.max(90, width * 0.22);
      targetY = height * (0.14 + Math.random() * 0.36);
    } else if (sidePick < 0.7) {
      rx = width - edgeMargin - Math.random() * Math.max(90, width * 0.22);
      targetY = height * (0.14 + Math.random() * 0.36);
    } else {
      rx = width * (0.22 + Math.random() * 0.56);
      targetY = height * (0.06 + Math.random() * 0.16);
    }
    rockets.push({
      x: rx,
      y: height + 10,
      vx: (Math.random() - 0.5) * 1.1,
      vy: -(9.2 + Math.random() * 3.8),
      targetY,
      color: victoryPalette[Math.floor(Math.random() * victoryPalette.length)],
    });
  };

  if (isVictory) {
    // Immediate multi-burst fanfare
    spawnBurst(width * 0.18, height * 0.24, 44);
    spawnBurst(width * 0.82, height * 0.22, 44);
    setTimeout(() => {
      if (stopped) return;
      spawnBurst(width * 0.28, height * 0.15, 36);
      spawnBurst(width * 0.72, height * 0.16, 36);
    }, 240);
    for (let i = 0; i < 34; i++) {
      ambients.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: 0.35 + Math.random() * 0.65,
        size: 1.4 + Math.random() * 2.2,
        color: victoryPalette[i % victoryPalette.length],
        alpha: 0.35 + Math.random() * 0.5,
      });
    }
  } else {
    // Defeat: rising amber/gold embers + gentle diagonal cyan rain streaks
    for (let i = 0; i < 48; i++) {
      const isEmber = i % 3 !== 0;
      ambients.push({
        isEmber,
        x: Math.random() * width,
        y: Math.random() * height,
        vx: isEmber ? (Math.random() - 0.5) * 0.55 : -1.1,
        vy: isEmber ? -(0.65 + Math.random() * 1.15) : 5.5 + Math.random() * 4.2,
        size: isEmber ? 1.6 + Math.random() * 2.4 : 11 + Math.random() * 10,
        color: isEmber ? defeatPalette[i % 2] : '#22D3EE',
        alpha: isEmber ? 0.35 + Math.random() * 0.45 : 0.18 + Math.random() * 0.18,
      });
    }
  }

  let rafId = null;
  let stopped = false;
  let lastLaunch = performance.now();

  const tick = (now) => {
    if (stopped) return;
    ctx.clearRect(0, 0, width, height);

    if (isVictory) {
      if (now - lastLaunch > 520 && rockets.length < 5) {
        lastLaunch = now;
        launchRocket();
      }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.14;
        ctx.save();
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = r.color;
        ctx.fill();
        ctx.restore();
        if (r.y <= r.targetY || r.vy >= -1.2) {
          spawnBurst(r.x, r.y, 38 + Math.floor(Math.random() * 14));
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.trail.push([s.x, s.y]);
        if (s.trail.length > 5) s.trail.shift();
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + 0.055;
        s.life -= s.decay;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.life);
        if (s.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(s.trail[0][0], s.trail[0][1]);
          for (let t = 1; t < s.trail.length; t++) ctx.lineTo(s.trail[t][0], s.trail[t][1]);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.radius * 0.9;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = s.color;
        ctx.fill();
        ctx.restore();
      }

      for (const p of ambients) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > height + 10) {
          p.y = -10;
          p.x = Math.random() * width;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      for (const p of ambients) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.isEmber && p.y < -12) {
          p.y = height + 10;
          p.x = Math.random() * width;
        } else if (!p.isEmber && (p.y > height + 16 || p.x < -16)) {
          p.y = -16;
          p.x = Math.random() * (width + 80);
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        if (p.isEmber) {
          ctx.fillStyle = p.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.8, p.y + p.size);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    stopped = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}

export function showEndMissionModal({
  outcome = 'victory',
  cityName = 'YOUR CITY',
  commanderName = 'COMMANDER',
  stats = {},
  recoveryTip = '',
  scoreBreakdown = null,
  activeLevelLabel = '',
  nextLevelLabel = '',
  playSfx,
  onSaveBlueprint,
  onSaveSnapshotPng,
  onOpenGallery,
  onOpenLeaderboard,
  isNewRecord = false,
  onPlayNext,
  onReplay,
  onContinueSandbox,
  onTryAgain,
  onEarnGrant,
  onCleanup,
}) {
  document.querySelectorAll('.mission-end-backdrop').forEach((el) => el.remove());

  const isVictory = outcome === 'victory';
  const safetyPct = Math.max(0, Math.min(100, Math.round(stats.citizenSafetyPct ?? (isVictory ? 94 : 64))));
  const infraPct = Math.max(0, Math.min(100, Math.round(stats.infraSavedPct ?? (isVictory ? 100 : 45))));
  const latencyMs = Number(stats.latencyMs ?? 4.2).toFixed(1);
  const engineLabel = stats.engineLabel || (isVictory ? 'NPU ACTIVE' : 'NPU BENCHMARKED');
  const missionScore = Number(stats.score ?? Math.round((safetyPct + infraPct) * 0.5));
  const rank = computeVictoryRank(missionScore);

  const backdrop = document.createElement('div');
  backdrop.className = 'mission-end-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', isVictory ? 'Mission Victory Card' : 'Mission Defeat Card');

  const canvas = document.createElement('canvas');
  canvas.className = 'mission-fx-canvas';
  canvas.id = 'mission-fx-canvas';

  const card = document.createElement('div');
  card.className = `mission-end-card ${isVictory ? 'victory' : 'defeat'}`;

  const speechText = isVictory
    ? '“Outstanding work, Commander! Powered by Intel Core Ultra on-device AI, our predictive defenses outsmarted every aftershock and saved the city!”'
    : '“Don’t give up, Commander! Even the best engineers iterate. Let’s recalibrate our Intel AI defenses and conquer the next wave!”';

  card.innerHTML = `
    <span class="mission-corner tl"></span>
    <span class="mission-corner tr"></span>
    <span class="mission-corner bl"></span>
    <span class="mission-corner br"></span>
    <button type="button" class="mission-close" id="mission-close" aria-label="Close">×</button>

    <header class="mission-header">
      <div class="mission-ribbon">${isVictory ? 'VICTORY' : 'DEFEAT'}</div>
      <span class="mission-pill">${isVictory ? 'VICTORY • CITY RESILIENCE ACHIEVED' : 'SIMULATION COMPLETE • SECTOR OVERWHELMED'}${activeLevelLabel ? ` · ${escapeHtml(activeLevelLabel)}` : ''}</span>
      ${isNewRecord ? '<span class="lb-record-badge">★ NEW PERSONAL RECORD!</span>' : ''}
      <h2 class="mission-headline">${isVictory ? 'CONGRATULATIONS, COMMANDER!' : 'BETTER LUCK NEXT TIME, COMMANDER!'}</h2>
      <p class="mission-subheadline">${
        isVictory
          ? `MISSION ACCOMPLISHED — ${escapeHtml(String(cityName).toUpperCase())} SAVED BY COMMANDER ${escapeHtml(String(commanderName).toUpperCase())}`
          : 'Every simulation trains our Intel AI to build a stronger city.'
      }</p>

      ${
        isVictory
          ? `
        <div class="mission-rank-box">
          <div class="mission-rank-pill">
            <span class="mission-rank-letter">${rank.letter}</span>
            <span class="mission-rank-label">${rank.title}</span>
          </div>
          <div class="mission-stars" aria-label="${rank.stars} out of 3 stars">${renderStars(rank.stars)}</div>
        </div>`
          : ''
      }
    </header>

    <div class="mission-stats-title">${isVictory ? 'PERFORMANCE STATS SUMMARY' : 'PERFORMANCE STATS'}</div>
    <section class="mission-stats-grid">
      <div class="mission-stat-card">
        <small>CITIZEN SAFETY (%)</small>
        <strong class="${safetyPct >= 80 ? 'good' : safetyPct >= 60 ? 'warn' : 'bad'}">${safetyPct}%</strong>
        <span>(${safetyPct >= 85 ? 'EXCELLENT' : safetyPct >= 65 ? 'GUARDED' : 'OVERWHELMED'})</span>
      </div>
      <div class="mission-stat-card">
        <small>INFRASTRUCTURE SAVED</small>
        <strong class="${infraPct >= 80 ? 'gold' : infraPct >= 50 ? 'warn' : 'bad'}">${infraPct}%</strong>
        <span>(${escapeHtml(stats.infraDetail || (isVictory ? 'CRITICAL GRID INTACT' : 'REBUILD NEEDED'))})</span>
      </div>
      <div class="mission-stat-card">
        <small>INTEL AI PC EFFICIENCY</small>
        <strong class="cyan">${latencyMs} ms</strong>
        <span>(${escapeHtml(engineLabel)})</span>
      </div>
    </section>

    ${
      scoreBreakdown
        ? `
      <section class="mission-score-breakdown">
        <div class="msb-equation">
          <span>BASE SCORE: <b>${scoreBreakdown.baseScore}</b></span>
          <span>+</span>
          <span>INTEL BONUS POINTS: <b class="bonus">+${scoreBreakdown.bonusPoints}</b></span>
          <span>=</span>
          <span>FINAL SCORE: <b class="final">${scoreBreakdown.finalScore}</b></span>
        </div>
        ${
          scoreBreakdown.entries?.length
            ? `<div class="msb-pills">${scoreBreakdown.entries
                .map((e) => `<span class="msb-pill">⚡ ${escapeHtml(e.title)} +${e.points}</span>`)
                .join('')}</div>`
            : ''
        }
      </section>`
        : ''
    }

    ${
      !isVictory
        ? `
      <section class="mission-insight-box">
        <div class="mission-insight-icon">💡</div>
        <div class="mission-insight-body">
          <h4>INTEL AI RECOVERY INSIGHT</h4>
          <p>${escapeHtml(recoveryTip || 'Intel AI Insight: Deploy Smart Storm Drains in low-lying sectors earlier, or unlock the Intel AI Hub to cut flood prediction cooldowns by 50%!')}</p>
        </div>
      </section>`
        : ''
    }

    <section class="mission-mascot-row">
      <div class="mission-mascot-wrap">
        <img class="mission-mascot-img" src="/assets/mascot-commander-wide.jpg" alt="Commander Cyborg" />
        <span class="mission-mascot-badges">intel · DIA</span>
      </div>
      <div class="mission-speech">
        <strong>COMMANDER CYBORG:</strong>
        <span>${speechText}</span>
      </div>
    </section>

    <section class="mission-blueprint-bar">
      <button type="button" class="mission-bp-btn" id="mission-save-bp">💾 SAVE CITY BLUEPRINT</button>
      <button type="button" class="mission-bp-btn" id="mission-save-png">🖼 SAVE SNAPSHOT PNG</button>
      <button type="button" class="mission-bp-btn" id="mission-open-gallery">🗂 SAVED CITIES</button>
      <button type="button" class="mission-bp-btn" id="mission-open-leaderboard">🏆 VIEW LEADERBOARD &amp; PERSONAL BEST</button>
    </section>

    <footer class="mission-actions">
      ${
        isVictory
          ? `
        <button type="button" class="mission-btn victory-primary" id="mission-primary-btn">
          <span>PLAY NEXT MISSION</span>
          <small>${nextLevelLabel ? escapeHtml(nextLevelLabel) : 'NEW CITY SECTOR'}</small>
        </button>
        <button type="button" class="mission-btn victory-secondary" id="mission-secondary-btn">
          <span>REPLAY FOR HIGHER RANK</span>
          <small>BEAT SCORE ${missionScore}</small>
        </button>`
          : `
        <button type="button" class="mission-btn defeat-primary" id="mission-primary-btn">
          <span>TRY AGAIN &amp; REBUILD</span>
          <small>FRESH MISSION START</small>
        </button>
        <button type="button" class="mission-btn defeat-secondary" id="mission-secondary-btn">
          <span>EARN INTEL GRANT</span>
          <small>(+₹500 Cr BONUS FUNDS)</small>
        </button>`
      }
    </footer>
    ${
      isVictory && onContinueSandbox
        ? '<button type="button" class="mission-sandbox-link" id="mission-sandbox-btn">CONTINUE IN SANDBOX VIEW</button>'
        : ''
    }
  `;

  backdrop.append(canvas, card);
  document.body.appendChild(backdrop);

  const stopFx = startBackdropFx(canvas, isVictory);
  let closed = false;

  const closeAndCleanup = (runAction) => {
    if (closed) return;
    closed = true;
    stopFx();
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    onCleanup?.();
    runAction?.();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      playSfx?.('click');
      closeAndCleanup(isVictory ? onContinueSandbox : undefined);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  card.querySelector('#mission-close')?.addEventListener('click', () => {
    playSfx?.('click');
    closeAndCleanup(isVictory ? onContinueSandbox : undefined);
  });

  card.querySelector('#mission-primary-btn')?.addEventListener('click', () => {
    playSfx?.('click');
    closeAndCleanup(isVictory ? onPlayNext : onTryAgain);
  });

  card.querySelector('#mission-secondary-btn')?.addEventListener('click', () => {
    playSfx?.('click');
    closeAndCleanup(isVictory ? onReplay : onEarnGrant);
  });

  card.querySelector('#mission-sandbox-btn')?.addEventListener('click', () => {
    playSfx?.('click');
    closeAndCleanup(onContinueSandbox);
  });

  const saveBpBtn = card.querySelector('#mission-save-bp');
  saveBpBtn?.addEventListener('click', () => {
    const res = onSaveBlueprint?.();
    if (res?.ok) {
      playSfx?.('purchase');
      saveBpBtn.classList.add('saved');
      saveBpBtn.textContent = '✓ BLUEPRINT SAVED!';
    } else {
      playSfx?.('error');
    }
  });

  card.querySelector('#mission-save-png')?.addEventListener('click', () => {
    playSfx?.('click');
    onSaveSnapshotPng?.();
  });

  card.querySelector('#mission-open-gallery')?.addEventListener('click', () => {
    playSfx?.('click');
    onOpenGallery?.();
  });

  card.querySelector('#mission-open-leaderboard')?.addEventListener('click', () => {
    playSfx?.('click');
    onOpenLeaderboard?.();
  });

  return () => closeAndCleanup();
}
