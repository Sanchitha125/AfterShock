function getDifficultyConfig(amount) {
  if (amount >= 50000) {
    return {
      label: 'EXTREME',
      cls: 'extreme',
      p1Blocks: 28,
      p1VentWidth: 20,
      p1SparkSpeed: 60,
      p1SpawnMs: 320,
      p2Target: 28,
      p2Speed: 62,
      p2SpawnMs: 360,
      p3TargetPoints: 300,
    };
  }
  if (amount >= 15000) {
    return {
      label: 'EXPERT',
      cls: 'extreme',
      p1Blocks: 22,
      p1VentWidth: 23,
      p1SparkSpeed: 52,
      p1SpawnMs: 380,
      p2Target: 22,
      p2Speed: 54,
      p2SpawnMs: 430,
      p3TargetPoints: 240,
    };
  }
  if (amount >= 5000) {
    return {
      label: 'HARD',
      cls: 'hard',
      p1Blocks: 18,
      p1VentWidth: 26,
      p1SparkSpeed: 46,
      p1SpawnMs: 440,
      p2Target: 18,
      p2Speed: 46,
      p2SpawnMs: 500,
      p3TargetPoints: 185,
    };
  }
  if (amount >= 1000) {
    return {
      label: 'MEDIUM',
      cls: 'hard',
      p1Blocks: 14,
      p1VentWidth: 30,
      p1SparkSpeed: 40,
      p1SpawnMs: 510,
      p2Target: 14,
      p2Speed: 40,
      p2SpawnMs: 570,
      p3TargetPoints: 140,
    };
  }
  return {
    label: 'STANDARD',
    cls: '',
    p1Blocks: 10,
    p1VentWidth: 34,
    p1SparkSpeed: 34,
    p1SpawnMs: 580,
    p2Target: 10,
    p2Speed: 34,
    p2SpawnMs: 650,
    p3TargetPoints: 100,
  };
}

export function launchIntelPowerUpRescue({
  rewardPerStage = 500,
  missingNote = '',
  playSfx,
  onPauseChange,
  onInstantCredit,
  onClaimFunds,
  onCloseWithoutClaim,
}) {
  document.querySelectorAll('.rescue-backdrop').forEach((el) => el.remove());

  const grantAmount = Math.max(500, Math.round(rewardPerStage || 500));
  const diff = getDifficultyConfig(grantAmount);
  const TIME_LIMIT = 60;

  onPauseChange?.(true);

  const backdrop = document.createElement('div');
  backdrop.className = 'rescue-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Intel Power-Up Rescue Challenge');

  const modal = document.createElement('div');
  modal.className = 'rescue-modal';
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  let activePuzzle = 1 + Math.floor(Math.random() * 3);
  let lastPuzzle = activePuzzle;
  let timeLeft = TIME_LIMIT;
  let status = 'playing'; // 'playing' | 'won' | 'lost'
  let hasClaimed = false;
  let autoCloseTimer = null;
  let rafId = null;
  let closed = false;
  let lastFrame = performance.now();

  // State per puzzle
  const p1 = { ventX: 50, blocked: 0, temp: 28, lastSpawn: 0, sparks: [] };
  const p2 = { saved: 0, combo: 0, lastSpawn: 0, orbs: [] };
  const heroTypes = [
    { key: 'cpu', label: 'CPU', icon: '⚙' },
    { key: 'gpu', label: 'GPU', icon: '⚡' },
    { key: 'npu', label: 'NPU', icon: '🧠' },
  ];
  const p3 = { board: [], selected: null, points: 0 };

  const randomHero = () => heroTypes[Math.floor(Math.random() * heroTypes.length)].key;

  const pickNextRandomPuzzle = () => {
    const choices = [1, 2, 3].filter((n) => n !== lastPuzzle);
    activePuzzle = choices[Math.floor(Math.random() * choices.length)];
    lastPuzzle = activePuzzle;
  };

  const formatTimer = (sec) => {
    const s = Math.max(0, Math.ceil(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const renderChallenge = () => {
    p1.sparks.forEach((s) => s.el?.remove());
    p1.sparks = [];
    p1.ventX = 50;
    p1.blocked = 0;
    p1.temp = 28;
    p1.lastSpawn = performance.now();

    p2.orbs.forEach((o) => o.el?.remove());
    p2.orbs = [];
    p2.saved = 0;
    p2.combo = 0;
    p2.lastSpawn = performance.now();

    p3.selected = null;
    p3.points = 0;
    p3.board = Array.from({ length: 25 }, () => randomHero());

    timeLeft = TIME_LIMIT;
    status = 'playing';
    lastFrame = performance.now();

    const meta =
      activePuzzle === 1
        ? {
            title: 'COOLING SHIELD SLIDER',
            sub: `BLOCK ${diff.p1Blocks} HEAT SPARKS BEFORE CHIP OVERHEATS!`,
            intelBadge: '<b>INTEL CORE ULTRA:</b>COOL &amp; FAST · 100% ONLINE',
            legacyBadge: '<b>LEGACY CHIP:</b>OVERHEATING! THROTTLE · 98°C',
            speech: `Slide the Intel cooling vents (or press ← / →) to block ${diff.p1Blocks} heat waves within 1 minute to earn ₹${grantAmount.toLocaleString('en-IN')}!`,
          }
        : activePuzzle === 2
          ? {
              title: 'OFFLINE STORM SIGNAL',
              sub: `CATCH ${diff.p2Target} FALLING SOS BEACONS (NO INTERNET!)`,
              intelBadge: '<b>INTEL ON-DEVICE AI:</b>ACTIVE (0 LAG)',
              legacyBadge: '<b>CLOUD-ONLY BOT:</b>DISCONNECTED <span class="legacy-spin">✕</span>',
              speech: `Cloud network is down! Tap RED [1], YELLOW [2], or BLUE [3] as ${diff.p2Target} SOS beacons reach the pads within 1 minute!`,
            }
          : {
              title: '3-HERO CHIP COMBO',
              sub: `MATCH CPU + GPU + NPU TILES TO CHARGE SUPER BEAM!`,
              intelBadge: '<b>INTEL 3-HERO TEAM:</b>CPU + GPU + NPU COMBINED!',
              legacyBadge: '<b>SINGLE-CORE RIVAL:</b>OVERLOADED!',
              speech: `Click clusters of 3+ or swap adjacent CPU, GPU, and NPU tiles to charge the Super Beam to 100% within 1 minute!`,
            };

    modal.innerHTML = `
      <span class="rescue-corner tl"></span>
      <span class="rescue-corner tr"></span>
      <span class="rescue-corner bl"></span>
      <span class="rescue-corner br"></span>
      <button type="button" class="rescue-close" id="rescue-close" aria-label="Close">✕</button>

      <header class="rescue-header">
        <h2 class="rescue-title">INTEL POWER-UP RESCUE: BEAT THE LAG!</h2>
        <p class="rescue-subtitle">${missingNote || 'WIN THIS 1-MINUTE CHALLENGE TO UNLOCK INTEL TREASURY FUNDS'}</p>
        <div class="rescue-meta-row">
          <span class="rescue-grant-pill">REWARD: <b>₹${grantAmount.toLocaleString('en-IN')}</b></span>
          <span class="rescue-diff-pill ${diff.cls}">DIFFICULTY: ${diff.label}</span>
          <span class="rescue-timer-pill" id="rescue-timer">⏱ 01:00</span>
        </div>
      </header>

      <section class="rescue-card" id="rescue-card">
        <div class="rescue-card-head">
          <h3>${meta.title}</h3>
          <small>${meta.sub}</small>
        </div>
        <div class="rescue-vs-strip">
          <div class="rescue-vs-box intel">${meta.intelBadge}</div>
          <span class="rescue-vs-badge">VS</span>
          <div class="rescue-vs-box legacy">${meta.legacyBadge}</div>
        </div>
        <div class="rescue-arena ${activePuzzle === 1 ? 'p1-arena' : activePuzzle === 2 ? 'p2-arena' : 'p3-arena'}" id="rescue-arena">
          ${
            activePuzzle === 1
              ? `
            <div class="p1-stage" id="p1-stage">
              <span class="p1-shield-badge">🛡 SHIELD ACTIVE</span>
              <div class="p1-chip-die" id="p1-chip"><div><b>intel</b><small>CORE ULTRA DIE</small></div></div>
              <div class="p1-vent-deflector" id="p1-vent" style="left:50%;width:${diff.p1VentWidth}%"></div>
            </div>
            <div class="p1-temp-readout" id="p1-temp">✓ INTEL CHIP TEMP: 28°C · COOL &amp; STABLE</div>
            <div class="p1-slider-wrap">
              <input type="range" min="15" max="85" value="50" class="p1-slider" id="p1-slider" aria-label="Slide cooling vent" />
              <span class="p1-slider-hint">← DRAG SLIDER OR PRESS LEFT / RIGHT →</span>
            </div>`
              : activePuzzle === 2
                ? `
            <div class="p2-lane" data-lane="0"><button type="button" class="p2-pad red" data-pad="0">RED [1]</button></div>
            <div class="p2-lane" data-lane="1"><button type="button" class="p2-pad yellow" data-pad="1">YELLOW [2]</button></div>
            <div class="p2-lane" data-lane="2"><button type="button" class="p2-pad blue" data-pad="2">BLUE [3]</button></div>`
                : `<div class="p3-grid" id="p3-grid"></div>`
          }
        </div>
        <div class="rescue-meter">
          <div class="rescue-meter-fill ${activePuzzle === 3 ? 'beam' : ''}" id="rescue-fill" style="width:0%"></div>
          <span class="rescue-meter-text" id="rescue-status">0%</span>
        </div>
      </section>

      <footer class="rescue-footer">
        <div class="rescue-mascot-bar">
          <img class="rescue-mascot-img" src="/assets/mascot-commander-wide.jpg" alt="Commander Cyborg" />
          <div class="rescue-speech" id="rescue-speech">
            <strong>COMMANDER CYBORG:</strong>
            <span>“${meta.speech}”</span>
          </div>
        </div>
        <div class="rescue-cta-row">
          <div class="rescue-auto-banner" id="rescue-auto-banner">⚡ WIN WITHIN 1 MINUTE — FUNDS AUTO-CREDIT INSTANTLY!</div>
        </div>
      </footer>
    `;

    wireChallengeControls();
  };

  const wireChallengeControls = () => {
    const card = modal.querySelector('#rescue-card');
    const arena = modal.querySelector('#rescue-arena');
    const timerEl = modal.querySelector('#rescue-timer');
    const fillEl = modal.querySelector('#rescue-fill');
    const statusEl = modal.querySelector('#rescue-status');
    const autoBanner = modal.querySelector('#rescue-auto-banner');
    const closeBtn = modal.querySelector('#rescue-close');
    const speechSpan = modal.querySelector('#rescue-speech span');

    const updateProgress = (pct, label) => {
      fillEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
      statusEl.textContent = label;
    };

    const winChallenge = (msg) => {
      if (status !== 'playing' || hasClaimed) return;
      hasClaimed = true;
      status = 'won';
      card.classList.add('cleared');
      const grantedStr = `₹${grantAmount.toLocaleString('en-IN')}`;
      updateProgress(100, `GRANT APPROVED: +${grantedStr} CREDITED!`);
      playSfx?.('goal');
      if (speechSpan) speechSpan.textContent = `“${msg}”`;
      if (autoBanner) {
        autoBanner.classList.add('approved');
        autoBanner.textContent = `✓ GRANT APPROVED: +${grantedStr} CREDITED! RESUMING CITY...`;
      }
      onInstantCredit?.(grantAmount, activePuzzle);
      if (autoCloseTimer) clearTimeout(autoCloseTimer);
      autoCloseTimer = setTimeout(() => {
        autoCloseTimer = null;
        closeModal(true);
      }, 1000);
    };

    const loseChallenge = (reason) => {
      if (status !== 'playing') return;
      status = 'lost';
      card.classList.add('failed');
      playSfx?.('error');
      if (speechSpan) {
        speechSpan.textContent = `“Time ran out! Try again to win ₹${grantAmount.toLocaleString('en-IN')} for your city!”`;
      }
      const failBox = document.createElement('div');
      failBox.className = 'rescue-fail-overlay';
      failBox.innerHTML = `
        <h4>⏱ CHALLENGE FAILED!</h4>
        <p>${reason}</p>
        <div class="rescue-cta-row">
          <button type="button" class="rescue-retry-btn" id="rescue-try-again">↻ TRY AGAIN FOR FUNDS</button>
        </div>
      `;
      arena.appendChild(failBox);
      failBox.querySelector('#rescue-try-again').onclick = () => {
        playSfx?.('click');
        pickNextRandomPuzzle();
        renderChallenge();
      };
    };

    if (activePuzzle === 1) {
      const slider = modal.querySelector('#p1-slider');
      const vent = modal.querySelector('#p1-vent');
      slider.addEventListener('input', () => {
        p1.ventX = Number(slider.value);
        vent.style.left = `${p1.ventX}%`;
      });
      updateProgress(0, `HEAT BLOCKED: 0 / ${diff.p1Blocks} (0%)`);
    } else if (activePuzzle === 2) {
      const pads = [...modal.querySelectorAll('.p2-pad')];
      const hitPad = (laneIdx) => {
        if (status !== 'playing') return;
        const pad = pads[laneIdx];
        pad?.classList.add('flash');
        setTimeout(() => pad?.classList.remove('flash'), 120);

        let bestIdx = -1;
        let bestY = -1;
        p2.orbs.forEach((o, i) => {
          if (o.lane === laneIdx && o.y >= 50 && o.y <= 97 && o.y > bestY) {
            bestY = o.y;
            bestIdx = i;
          }
        });
        if (bestIdx !== -1) {
          p2.orbs[bestIdx].el.remove();
          p2.orbs.splice(bestIdx, 1);
          p2.saved += 1;
          p2.combo += 1;
          playSfx?.('coin');
          const pct = Math.round((p2.saved / diff.p2Target) * 100);
          updateProgress(pct, `SOS SAVED: ${p2.saved} / ${diff.p2Target} • COMBO: x${p2.combo}`);
          if (p2.saved >= diff.p2Target) {
            winChallenge(`Brilliant signal rescue! Claim your ₹${grantAmount.toLocaleString('en-IN')} Intel Grant!`);
          }
        } else {
          p2.combo = 0;
          playSfx?.('click');
          const pct = Math.round((p2.saved / diff.p2Target) * 100);
          updateProgress(pct, `SOS SAVED: ${p2.saved} / ${diff.p2Target} • COMBO: x0`);
        }
      };
      pads.forEach((pad) => {
        pad.onclick = () => hitPad(Number(pad.dataset.pad));
      });
      modal._hitPad = hitPad;
      updateProgress(0, `SOS SAVED: 0 / ${diff.p2Target} • COMBO: x0`);
    } else if (activePuzzle === 3) {
      const gridEl = modal.querySelector('#p3-grid');
      const findClusterAt = (startIdx) => {
        const t = p3.board[startIdx];
        const visited = new Set([startIdx]);
        const q = [startIdx];
        while (q.length) {
          const idx = q.shift();
          const r = Math.floor(idx / 5), c = idx % 5;
          for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
            if (nr < 0 || nr >= 5 || nc < 0 || nc >= 5) continue;
            const ni = nr * 5 + nc;
            if (!visited.has(ni) && p3.board[ni] === t) {
              visited.add(ni);
              q.push(ni);
            }
          }
        }
        return [...visited];
      };
      const findLines = () => {
        const m = new Set();
        for (let r = 0; r < 5; r++)
          for (let c = 0; c < 3; c++) {
            const i = r * 5 + c;
            if (p3.board[i] === p3.board[i + 1] && p3.board[i] === p3.board[i + 2]) {
              m.add(i); m.add(i + 1); m.add(i + 2);
            }
          }
        for (let c = 0; c < 5; c++)
          for (let r = 0; r < 3; r++) {
            const i = r * 5 + c;
            if (p3.board[i] === p3.board[i + 5] && p3.board[i] === p3.board[i + 10]) {
              m.add(i); m.add(i + 5); m.add(i + 10);
            }
          }
        return [...m];
      };
      const clearMatches = (indices) => {
        const beam = document.createElement('div');
        beam.className = 'p3-beam-overlay';
        arena.appendChild(beam);
        setTimeout(() => beam.remove(), 650);
        indices.forEach((idx) => {
          p3.board[idx] = randomHero();
        });
        p3.points = Math.min(diff.p3TargetPoints, p3.points + Math.max(20, indices.length * 8));
        const pct = Math.round((p3.points / diff.p3TargetPoints) * 100);
        updateProgress(pct, `SUPER BEAM: ${pct}% CHARGED!`);
        playSfx?.('repair');
        if (p3.points >= diff.p3TargetPoints) {
          winChallenge(`3-in-1 Super Beam charged! Claim your ₹${grantAmount.toLocaleString('en-IN')} Intel Grant!`);
        }
      };
      const drawGrid = () => {
        gridEl.innerHTML = '';
        for (let i = 0; i < 25; i++) {
          const hero = heroTypes.find((h) => h.key === p3.board[i]) || heroTypes[0];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `p3-tile ${hero.key}${p3.selected === i ? ' selected' : ''}`;
          btn.innerHTML = `<span>${hero.icon}</span><small>${hero.label}</small>`;
          btn.onclick = () => {
            if (status !== 'playing') return;
            const cluster = findClusterAt(i);
            if (cluster.length >= 3) {
              p3.selected = null;
              clearMatches(cluster);
              drawGrid();
              return;
            }
            if (p3.selected === null) {
              p3.selected = i;
              playSfx?.('click');
              drawGrid();
              return;
            }
            if (p3.selected === i) {
              p3.selected = null;
              drawGrid();
              return;
            }
            const sr = Math.floor(p3.selected / 5), sc = p3.selected % 5;
            const tr = Math.floor(i / 5), tc = i % 5;
            if (Math.abs(sr - tr) + Math.abs(sc - tc) === 1) {
              const prev = p3.selected;
              const tmp = p3.board[prev];
              p3.board[prev] = p3.board[i];
              p3.board[i] = tmp;
              p3.selected = null;
              const lines = findLines();
              const cA = findClusterAt(prev);
              const cB = findClusterAt(i);
              const hit = lines.length >= 3 ? lines : cA.length >= 3 ? cA : cB.length >= 3 ? cB : [];
              if (hit.length >= 3) {
                clearMatches(hit);
              } else {
                p3.board[i] = p3.board[prev];
                p3.board[prev] = tmp;
                playSfx?.('error');
              }
              drawGrid();
            } else {
              p3.selected = i;
              playSfx?.('click');
              drawGrid();
            }
          };
          gridEl.appendChild(btn);
        }
      };
      drawGrid();
      updateProgress(0, 'SUPER BEAM: 0% CHARGED!');
    }

    modal._winChallenge = winChallenge;
    modal._loseChallenge = loseChallenge;
    modal._updateProgress = updateProgress;
    modal._timerEl = timerEl;

    closeBtn.onclick = () => {
      playSfx?.('click');
      closeModal(hasClaimed);
    };
  };

  const loop = (now) => {
    if (closed) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (status === 'playing') {
      timeLeft = Math.max(0, timeLeft - dt);
      const timerEl = modal._timerEl;
      if (timerEl) {
        timerEl.textContent = `⏱ ${formatTimer(timeLeft)}`;
        timerEl.classList.toggle('warn', timeLeft <= 20 && timeLeft > 10);
        timerEl.classList.toggle('danger', timeLeft <= 10);
      }
      if (timeLeft <= 0) {
        modal._loseChallenge?.(`1-minute timer expired! Try again to win ₹${grantAmount.toLocaleString('en-IN')}.`);
      }
    }

    if (status === 'playing' && activePuzzle === 1) {
      const stage = modal.querySelector('#p1-stage');
      const chip = modal.querySelector('#p1-chip');
      const tempEl = modal.querySelector('#p1-temp');
      if (stage && now - p1.lastSpawn > diff.p1SpawnMs) {
        p1.lastSpawn = now;
        const el = document.createElement('div');
        el.className = 'p1-spark';
        const x = 14 + Math.random() * 72;
        el.style.left = `${x}%`;
        el.style.top = '92%';
        stage.appendChild(el);
        p1.sparks.push({ el, x, y: 92, speed: diff.p1SparkSpeed + Math.random() * 14 });
      }
      const halfVent = diff.p1VentWidth * 0.56;
      for (let i = p1.sparks.length - 1; i >= 0; i--) {
        const sp = p1.sparks[i];
        sp.y -= sp.speed * dt;
        sp.el.style.top = `${sp.y}%`;
        if (sp.y <= 87 && sp.y >= 72 && Math.abs(sp.x - p1.ventX) <= halfVent) {
          sp.el.classList.add('blocked');
          setTimeout(() => sp.el.remove(), 180);
          p1.sparks.splice(i, 1);
          p1.blocked += 1;
          p1.temp = Math.max(26, p1.temp - 3);
          playSfx?.('click');
          const pct = Math.round((p1.blocked / diff.p1Blocks) * 100);
          modal._updateProgress?.(pct, `HEAT BLOCKED: ${p1.blocked} / ${diff.p1Blocks} (${pct}%)`);
          if (p1.blocked >= diff.p1Blocks) {
            modal._winChallenge?.(`Cooling shield held steady! Claim your ₹${grantAmount.toLocaleString('en-IN')} Intel Grant!`);
            break;
          }
          continue;
        }
        if (sp.y <= 43) {
          sp.el.remove();
          p1.sparks.splice(i, 1);
          p1.temp = Math.min(98, p1.temp + 10);
          if (p1.temp >= 98) {
            modal._loseChallenge?.(`Chip reached 98°C thermal throttle! Try again to win ₹${grantAmount.toLocaleString('en-IN')}.`);
            break;
          }
        }
      }
      if (chip && tempEl && status === 'playing') {
        const isWarm = p1.temp >= 52;
        chip.classList.toggle('hot', isWarm);
        tempEl.classList.toggle('warm', isWarm);
        tempEl.textContent = isWarm
          ? `⚠ CHIP HEATING: ${Math.round(p1.temp)}°C (FAIL AT 98°C) · SLIDE VENT!`
          : `✓ INTEL CHIP TEMP: ${Math.round(p1.temp)}°C · COOL & STABLE`;
      }
    }

    if (status === 'playing' && activePuzzle === 2) {
      const lanes = [...modal.querySelectorAll('.p2-lane')];
      const colors = ['red', 'yellow', 'blue'];
      if (lanes.length === 3 && now - p2.lastSpawn > diff.p2SpawnMs && p2.orbs.length < 8) {
        p2.lastSpawn = now;
        const lane = Math.floor(Math.random() * 3);
        const el = document.createElement('div');
        el.className = `p2-orb ${colors[lane]}`;
        el.textContent = 'SOS';
        el.style.top = '8%';
        lanes[lane].appendChild(el);
        p2.orbs.push({ el, lane, y: 8, speed: diff.p2Speed + Math.random() * 14 });
      }
      for (let i = p2.orbs.length - 1; i >= 0; i--) {
        const o = p2.orbs[i];
        o.y += o.speed * dt;
        o.el.style.top = `${o.y}%`;
        if (o.y > 97) {
          o.el.remove();
          p2.orbs.splice(i, 1);
          p2.combo = 0;
          const pct = Math.round((p2.saved / diff.p2Target) * 100);
          modal._updateProgress?.(pct, `SOS SAVED: ${p2.saved} / ${diff.p2Target} • COMBO: x0`);
        }
      }
    }

    rafId = requestAnimationFrame(loop);
  };

  const onKeyDown = (e) => {
    if (closed) return;
    if (e.key === 'Escape') {
      closeModal(false);
    } else if (status === 'playing' && activePuzzle === 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const delta = e.key === 'ArrowLeft' ? -8 : 8;
      p1.ventX = Math.max(15, Math.min(85, p1.ventX + delta));
      const slider = modal.querySelector('#p1-slider');
      const vent = modal.querySelector('#p1-vent');
      if (slider) slider.value = String(p1.ventX);
      if (vent) vent.style.left = `${p1.ventX}%`;
    } else if (status === 'playing' && activePuzzle === 2 && (e.key === '1' || e.key === '2' || e.key === '3')) {
      modal._hitPad?.(Number(e.key) - 1);
    }
  };

  const closeModal = (claimed = false) => {
    if (closed) return;
    closed = true;
    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    onPauseChange?.(false);
    if (hasClaimed || (claimed && status === 'won')) {
      onClaimFunds?.(grantAmount, activePuzzle);
    } else {
      onCloseWithoutClaim?.();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  renderChallenge();
  rafId = requestAnimationFrame(loop);
}
