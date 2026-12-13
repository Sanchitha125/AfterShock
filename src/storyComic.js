function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createCloudClusterSprite(seed = 1) {
  const w = 440;
  const h = 270;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');

  // Deterministic pseudo-random helper for fluffy multi-lobed cumulus clusters
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Shaded slate-blue cumulus underbelly
  for (let i = 0; i < 12; i++) {
    const px = w * (0.2 + rand() * 0.6);
    const py = h * (0.56 + rand() * 0.2);
    const r = 52 + rand() * 58;
    const grad = g.createRadialGradient(px, py, r * 0.12, px, py, r);
    grad.addColorStop(0, 'rgba(130, 158, 186, 0.72)');
    grad.addColorStop(0.58, 'rgba(150, 178, 204, 0.42)');
    grad.addColorStop(1, 'rgba(150, 178, 204, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
  }

  // Main volumetric mid-cloud body
  for (let i = 0; i < 18; i++) {
    const px = w * (0.16 + rand() * 0.68);
    const py = h * (0.34 + rand() * 0.34);
    const r = 46 + rand() * 64;
    const grad = g.createRadialGradient(px - r * 0.15, py - r * 0.18, r * 0.1, px, py, r);
    grad.addColorStop(0, 'rgba(244, 249, 255, 0.88)');
    grad.addColorStop(0.55, 'rgba(216, 231, 245, 0.56)');
    grad.addColorStop(1, 'rgba(210, 228, 244, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
  }

  // Bright sunlit top billows
  for (let i = 0; i < 10; i++) {
    const px = w * (0.24 + rand() * 0.52);
    const py = h * (0.22 + rand() * 0.24);
    const r = 36 + rand() * 48;
    const grad = g.createRadialGradient(px - r * 0.18, py - r * 0.2, r * 0.08, px, py, r);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.55, 'rgba(245, 250, 255, 0.48)');
    grad.addColorStop(1, 'rgba(245, 250, 255, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
  }

  return c;
}

function playRealisticCloudTransition(onCovered, onVanished) {
  const canvas = document.createElement('canvas');
  canvas.className = 'comic-cloud-canvas';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const sprites = [1, 2, 3, 4, 5, 6].map((seed) => createCloudClusterSprite(seed));

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  // 64 dense clouds across 3 depth layers entering from all edges to completely envelop the viewport
  const clouds = [];
  const total = 64;
  for (let i = 0; i < total; i++) {
    const layer = i < 20 ? 0 : i < 46 ? 1 : 2;
    const cols = 8;
    const rows = 8;
    const gx = (i % cols) / (cols - 1);
    const gy = Math.floor(i / cols) / (rows - 1);
    const targetX = vw * (gx + (Math.random() - 0.5) * 0.18);
    const targetY = vh * (gy + (Math.random() - 0.5) * 0.18);

    // Push outside screen radially from center so clouds billow inward from every side
    const dx = targetX - vw * 0.5;
    const dy = targetY - vh * 0.5;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const pushOut = Math.max(vw, vh) * (0.68 + Math.random() * 0.45);
    const startX = targetX + ux * pushOut;
    const startY = targetY + uy * pushOut;
    const exitX = targetX + ux * pushOut * 1.15;
    const exitY = targetY + uy * pushOut * 1.15 - vh * 0.08;

    clouds.push({
      sprite: sprites[i % sprites.length],
      layer,
      startX,
      startY,
      targetX,
      targetY,
      exitX,
      exitY,
      scale: (layer === 0 ? 1.55 : layer === 1 ? 1.28 : 1.02) * (0.85 + Math.random() * 0.45),
      alpha: layer === 0 ? 0.92 : layer === 1 ? 0.88 : 0.78,
      driftPhase: Math.random() * Math.PI * 2,
    });
  }

  const startTime = performance.now();
  const coverDur = 1100;
  const holdDur = 260;
  const vanishDur = 1450;
  let switched = false;

  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

  const renderFrame = (now) => {
    const elapsed = now - startTime;
    ctx.clearRect(0, 0, vw, vh);

    let mistAlpha = 0;
    let mode = 'cover';
    let progress = 0;

    if (elapsed < coverDur) {
      mode = 'cover';
      progress = easeOutCubic(Math.min(1, elapsed / coverDur));
      mistAlpha = Math.max(0, (progress - 0.35) / 0.65) * 0.94;
    } else if (elapsed < coverDur + holdDur) {
      mode = 'hold';
      progress = 1;
      mistAlpha = 0.96;
      if (!switched) {
        switched = true;
        onCovered?.();
      }
    } else {
      mode = 'vanish';
      if (!switched) {
        switched = true;
        onCovered?.();
      }
      const vElapsed = elapsed - (coverDur + holdDur);
      progress = easeInOutSine(Math.min(1, vElapsed / vanishDur));
      mistAlpha = Math.max(0, 0.96 * (1 - Math.min(1, progress * 1.35)));
    }

    if (mistAlpha > 0.01) {
      const skyGrad = ctx.createRadialGradient(vw * 0.5, vh * 0.45, vw * 0.1, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.8);
      skyGrad.addColorStop(0, `rgba(232, 242, 250, ${mistAlpha})`);
      skyGrad.addColorStop(0.55, `rgba(186, 209, 230, ${mistAlpha})`);
      skyGrad.addColorStop(1, `rgba(126, 156, 186, ${mistAlpha})`);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, vw, vh);
    }

    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      let x = c.targetX;
      let y = c.targetY;
      let a = c.alpha;
      let sc = c.scale;

      if (mode === 'cover') {
        x = c.startX + (c.targetX - c.startX) * progress;
        y = c.startY + (c.targetY - c.startY) * progress;
        a = c.alpha * Math.min(1, progress * 1.35);
      } else if (mode === 'vanish') {
        x = c.targetX + (c.exitX - c.targetX) * progress;
        y = c.targetY + (c.exitY - c.targetY) * progress;
        sc = c.scale * (1 + progress * 0.24);
        a = c.alpha * Math.max(0, 1 - Math.pow(progress, 1.15));
      }

      if (a <= 0.01) continue;
      const swayX = Math.sin(elapsed * 0.0014 + c.driftPhase) * 14;
      const swayY = Math.cos(elapsed * 0.0011 + c.driftPhase) * 8;
      const drawW = c.sprite.width * sc * (vw / 1280);
      const drawH = c.sprite.height * sc * (vw / 1280);

      ctx.globalAlpha = a;
      ctx.drawImage(c.sprite, x + swayX - drawW * 0.5, y + swayY - drawH * 0.5, drawW, drawH);
    }
    ctx.globalAlpha = 1;

    if (elapsed < coverDur + holdDur + vanishDur) {
      requestAnimationFrame(renderFrame);
    } else {
      window.removeEventListener('resize', resize);
      canvas.remove();
      onVanished?.();
    }
  };

  requestAnimationFrame(renderFrame);
}

export function launchIntroComicStory({ player, city, playSfx, onComplete, onCloudsCleared }) {
  document.querySelectorAll('.comic-overlay, .comic-cloud-canvas').forEach((el) => el.remove());

  const commanderName = escapeHtml(player || 'Aarav');
  const cityName = escapeHtml(city || 'Indiranagar');
  const commanderUpper = commanderName.toUpperCase();
  const cityUpper = cityName.toUpperCase();

  const overlay = document.createElement('div');
  overlay.className = 'comic-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'AfterShock Mission Cutscene');

  const beats = [
    {
      image: '/assets/comic-intel-hq.jpg',
      alt: 'Intel India Head Office campus',
      artClass: 'hq-focus',
      showOfficeIntelSign: false,
      sfxCue: 'modal',
      sceneStamp: 'SCENE 01 · INTEL INDIA HEAD OFFICE',
      speaker: 'NARRATOR',
      speakerTone: 'narrator',
      talking: false,
      text: `At <strong>Intel's Head Office</strong>, the board has just acquired a strategic new coastal area—<strong>${cityName}</strong>—to pioneer upskillment labs and next-gen city technology.`,
      nextLabel: 'NEXT ▸',
    },
    {
      image: '/assets/comic-step-boots.jpg',
      alt: 'Commander boots stepping toward Intel Head Office',
      artClass: 'step-boot-impact',
      showOfficeIntelSign: false,
      sfxCue: 'move',
      sceneStamp: 'SCENE 02 · WALKING INTO INTEL HQ',
      speaker: 'STEP 01 · FOOTFALL',
      speakerTone: 'narrator',
      talking: false,
      text: `<em>*THUD...*</em> Armored boots hit the stone promenade—you arrive at headquarters ready to take on Intel's biggest new expansion.`,
      nextLabel: 'STEP FORWARD ▸',
    },
    {
      image: '/assets/comic-step-boots.jpg',
      alt: 'Striding toward Intel Head Office glass entrance',
      artClass: 'step-approach-doors',
      showOfficeIntelSign: false,
      sfxCue: 'move',
      sceneStamp: 'SCENE 02 · ENTERING HEADQUARTERS',
      speaker: 'STEP 02 · APPROACHING DOORS',
      speakerTone: 'narrator',
      talking: false,
      text: `Stride after stride toward the glowing <em>intel.</em> glass revolving doors—the elevator whisks you straight up to the executive suite.`,
      nextLabel: 'STEP INSIDE ▸',
    },
    {
      image: '/assets/comic-ceo-meeting.jpg',
      alt: 'Commander entering Intel CEO office with Intel logo on wall',
      artClass: 'enter-office-reveal',
      showOfficeIntelSign: false,
      sfxCue: 'modal',
      sceneStamp: 'SCENE 03 · INSIDE THE INTEL CEO OFFICE',
      speaker: 'INTEL CEO',
      speakerTone: 'ceo',
      talking: true,
      text: `"Right on time, <strong>${commanderName}</strong>! We bought this new <strong>${cityName}</strong> territory for our upskillment programs and future tech R&amp;D."`,
      nextLabel: 'CONTINUE ▸',
    },
    {
      image: '/assets/comic-ceo-office.jpg',
      alt: 'Intel CEO explaining the new city branch role',
      artClass: 'ceo-talking',
      showOfficeIntelSign: true,
      sfxCue: 'click',
      sceneStamp: 'SCENE 03 · EXECUTIVE APPOINTMENT',
      speaker: 'INTEL CEO',
      speakerTone: 'ceo',
      talking: true,
      text: `"And we are putting <em>you</em> in charge as Head of the <strong>${cityName}</strong> branch—develop the land, build smart infrastructure, and protect every citizen."`,
      nextLabel: 'RESPOND ▸',
    },
    {
      image: '/assets/mascot-commander-wide.jpg',
      alt: `Commander ${commanderName} Intel Branch Head`,
      artClass: 'mascot-talking',
      showOfficeIntelSign: false,
      sfxCue: 'click',
      sceneStamp: `SCENE 04 · COMMANDER ${commanderUpper} (YOU)`,
      speaker: `COMMANDER ${commanderUpper} · YOU`,
      speakerTone: 'hero',
      talking: true,
      text: `"Count on me, Chief! I'll build <strong>${cityName}</strong> from the ground up—turning raw coastal land into an unstoppable Intel AI smart city."`,
      nextLabel: 'YOUR MISSION ROLES ▸',
    },
    {
      image: '/assets/mascot-commander-wide.jpg',
      alt: `Commander ${commanderName} briefing role 1`,
      artClass: 'mascot-talking',
      showOfficeIntelSign: false,
      sfxCue: 'click',
      sceneStamp: 'SCENE 05 · YOUR JOB · CITY & UPSKILLMENT',
      speaker: `COMMANDER ${commanderUpper} · ROLE 1 OF 3`,
      speakerTone: 'role',
      talking: true,
      text: `<strong>1. Build &amp; Upskill:</strong> Level uneven ground, buy new chunks across the highway, add housing &amp; markets, and deploy <em>Intel AI Hubs</em> to boost City Value &amp; funding.`,
      nextLabel: 'NEXT ROLE ▸',
    },
    {
      image: '/assets/comic-ceo-meeting.jpg',
      alt: 'CEO and Commander reviewing city lifelines hologram',
      artClass: 'ceo-talking',
      showOfficeIntelSign: false,
      sfxCue: 'click',
      sceneStamp: 'SCENE 05 · YOUR JOB · LIFELINES & DRAINAGE',
      speaker: 'INTEL CEO · ROLE 2 OF 3',
      speakerTone: 'role',
      talking: true,
      text: `<strong>2. Connect Lifelines:</strong> Link roads from the highway, install <em>Traffic Signals</em> to prevent crashes, keep <em>Power &amp; Water</em> flowing, and clear floods via the <em>Drainage Pipe</em> mini-game.`,
      nextLabel: 'FINAL ROLE ▸',
    },
    {
      image: '/assets/mascot-commander-wide.jpg',
      alt: `Commander ${commanderName} ready for launch`,
      artClass: 'mascot-talking',
      showOfficeIntelSign: false,
      sfxCue: 'click',
      sceneStamp: 'SCENE 05 · YOUR JOB · DISASTER DEFENCE',
      speaker: `COMMANDER ${commanderUpper} · ROLE 3 OF 3`,
      speakerTone: 'role',
      talking: true,
      text: `<strong>3. Protect Citizens:</strong> Build <em>Safe Shelters</em> &amp; <em>Sea Walls</em> before monsoons, earthquakes, or tsunamis strike. All systems ready—entering <strong>${cityName}</strong>!`,
      nextLabel: `LAUNCH ${cityUpper} →`,
      isLast: true,
    },
  ];

  let beatIdx = 0;
  let lastSceneBase = '';
  let lastArtClass = '';
  let finishing = false;

  const stage = document.createElement('div');
  stage.className = 'comic-cinema-stage';
  overlay.appendChild(stage);
  document.body.appendChild(overlay);

  const cleanup = () => {
    window.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  };

  const finishWithClouds = () => {
    if (finishing) return;
    finishing = true;
    playSfx?.('purchase');

    playRealisticCloudTransition(
      () => {
        onComplete?.();
        overlay.classList.add('clouds-vanishing');
        overlay.style.opacity = '0';
        cleanup();
      },
      () => {
        onCloudsCleared?.();
      }
    );
  };

  const renderBeat = () => {
    const b = beats[beatIdx];
    const sceneChanged = b.image !== lastSceneBase || b.artClass !== lastArtClass || !stage.querySelector('.comic-full-art');
    lastSceneBase = b.image;
    lastArtClass = b.artClass;

    if (sceneChanged) {
      stage.innerHTML = `
        <div class="comic-scene-layer">
          <img class="comic-full-art ${b.artClass}" src="${b.image}" alt="${b.alt}" />
          ${b.showOfficeIntelSign ? `<div class="office-intel-sign"><span>intel<i>.</i></span></div>` : ''}
        </div>
        <div class="comic-cinema-halftone"></div>
        <div class="comic-cinema-scrim"></div>
        <div class="comic-cinema-top">
          <div class="comic-scene-stamp"><span id="comic-stamp-text"></span></div>
          <div class="comic-top-right">
            <div class="comic-progress-dots" id="comic-dots"></div>
            <button type="button" class="comic-skip-btn" id="comic-skip">SKIP STORY ⏭</button>
          </div>
        </div>
        <div class="comic-subtitle-dock" id="comic-dock"></div>
      `;
      stage.querySelector('#comic-skip').onclick = (e) => {
        e.stopPropagation();
        finishWithClouds();
      };
    }

    const stampEl = stage.querySelector('#comic-stamp-text');
    if (stampEl) stampEl.textContent = b.sceneStamp;

    const dotsEl = stage.querySelector('#comic-dots');
    if (dotsEl) {
      dotsEl.innerHTML = beats
        .map((_, idx) => `<span class="comic-dot ${idx < beatIdx ? 'done' : idx === beatIdx ? 'active' : ''}"></span>`)
        .join('');
    }

    const dockEl = stage.querySelector('#comic-dock');
    if (dockEl) {
      const voiceBars = b.talking
        ? `<span class="comic-voice-bars" aria-hidden="true"><i></i><i></i><i></i></span>`
        : '';
      dockEl.innerHTML = `
        <div class="comic-subtitle-header">
          <div class="comic-speaker-tag ${b.speakerTone}"><span>${b.speaker}${voiceBars}</span></div>
        </div>
        <p class="comic-subtitle-text">${b.text}</p>
        <div class="comic-subtitle-controls">
          <button type="button" class="comic-btn-ghost" id="comic-prev" ${beatIdx === 0 ? 'disabled' : ''}>← BACK</button>
          <span class="comic-beat-hint">CLICK OR SPACE · ${beatIdx + 1}/${beats.length}</span>
          <button type="button" class="comic-btn-primary ${b.isLast ? 'launch' : ''}" id="comic-next">${b.nextLabel}</button>
        </div>
      `;

      dockEl.querySelector('#comic-prev').onclick = (e) => {
        e.stopPropagation();
        if (beatIdx <= 0 || finishing) return;
        playSfx?.('click');
        beatIdx -= 1;
        renderBeat();
      };
      dockEl.querySelector('#comic-next').onclick = (e) => {
        e.stopPropagation();
        advanceBeat();
      };
    }
  };

  const advanceBeat = () => {
    if (finishing) return;
    if (beatIdx < beats.length - 1) {
      beatIdx += 1;
      playSfx?.(beats[beatIdx].sfxCue || 'click');
      renderBeat();
    } else {
      finishWithClouds();
    }
  };

  stage.onclick = () => advanceBeat();

  const onKeyDown = (e) => {
    if (finishing) return;
    if (e.key === 'Escape') {
      finishWithClouds();
    } else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      advanceBeat();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (beatIdx > 0) {
        playSfx?.('click');
        beatIdx -= 1;
        renderBeat();
      }
    }
  };

  window.addEventListener('keydown', onKeyDown);
  renderBeat();
}
