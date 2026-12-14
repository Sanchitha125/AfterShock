export const HIGHLIGHT_DURATION_MS = 10000;

function readLiveTelemetry() {
  const fps = document.querySelector('#fps')?.textContent?.trim() || '60';
  const renderer = document.querySelector('#renderer')?.textContent?.trim() || 'WEBGL';
  const ai = document.querySelector('#ai-hardware')?.textContent?.trim() || 'ON-DEVICE MLP (8T)';
  const device = document.querySelector('#device-label')?.textContent?.trim() || 'INTEL CORE / GPU';
  const tool = document.querySelector('#selected-label')?.textContent?.trim() || 'SELECT TOOL OR BUILDING';
  return { fps, renderer, ai, device, tool };
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function showPostTutorialHighlight({ durationMs = HIGHLIGHT_DURATION_MS, playSfx } = {}) {
  document.querySelectorAll('.post-hl-layer').forEach((el) => el._cleanup?.());

  const layer = document.createElement('div');
  layer.className = 'post-hl-layer';
  layer.setAttribute('role', 'region');
  layer.setAttribute('aria-label', 'Intel Emergency Funds and Hardware Telemetry Highlights');

  const fundsRing = document.createElement('div');
  fundsRing.className = 'post-hl-ring';
  fundsRing.innerHTML = '<span class="post-hl-ring-tag below">▲ EARN +₹500 Cr INTEL GRANT HERE</span>';

  const perfRing = document.createElement('div');
  perfRing.className = 'post-hl-ring';
  perfRing.innerHTML = '<span class="post-hl-ring-tag above">▼ LIVE INTEL AI &amp; WEBGL TELEMETRY</span>';

  const card = document.createElement('div');
  card.className = 'post-hl-card';

  const t0 = readLiveTelemetry();
  card.innerHTML = `
    <div class="post-hl-head">
      <div class="post-hl-title-wrap">
        <img class="post-hl-mascot" src="/assets/mascot-commander-wide.jpg" alt="Commander Cyborg" />
        <div>
          <h3>COMMANDER TIPS // INTEL AI FEATURES</h3>
          <small>QUICK GUIDE · AUTO-HIDES IN <span id="post-hl-sec">${Math.ceil(durationMs / 1000)}</span>S</small>
        </div>
      </div>
      <div class="post-hl-controls">
        <span class="post-hl-timer" id="post-hl-pill">${Math.ceil(durationMs / 1000)}s</span>
        <button type="button" class="post-hl-gotit" id="post-hl-gotit">GOT IT</button>
      </div>
    </div>

    <div class="post-hl-items">
      <section class="post-hl-box">
        <div class="post-hl-box-head">⚡ INTEL EMERGENCY FUNDS</div>
        <p>Short on treasury while expanding or building defenses? Click <b>⚡ EARN INTEL GRANT (+₹500 Cr)</b> at the top bar to play the <b>Intel Power-Up Rescue</b> mini-game and earn instant bonus funds!</p>
      </section>

      <section class="post-hl-box">
        <div class="post-hl-box-head">🧠 ON-DEVICE INTEL AI PC</div>
        <p>Your city runs <b>on-device AI directly on Intel hardware</b>. Watch your right-corner live readout:</p>
        <div class="post-hl-telemetry" id="post-hl-telemetry">
          <span class="post-hl-chip">${escapeHtml(t0.tool)}</span>
          <span class="post-hl-chip">FPS ${escapeHtml(t0.fps)}</span>
          <span class="post-hl-chip">RENDERER ${escapeHtml(t0.renderer)}</span>
          <span class="post-hl-chip">AI ${escapeHtml(t0.ai)}</span>
          <span class="post-hl-chip">DEVICE ${escapeHtml(t0.device)}</span>
        </div>
      </section>
    </div>

    <div class="post-hl-bar"><div class="post-hl-bar-fill" id="post-hl-fill"></div></div>
  `;

  layer.append(fundsRing, perfRing, card);
  document.body.appendChild(layer);

  const positionRings = () => {
    const grantBtn = document.querySelector('#intel-grant-game-btn') || document.querySelector('#dev-funds-bar');
    if (grantBtn) {
      const r = grantBtn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        fundsRing.style.display = 'block';
        fundsRing.style.left = `${Math.round(r.left - 4)}px`;
        fundsRing.style.top = `${Math.round(r.top - 4)}px`;
        fundsRing.style.width = `${Math.round(r.width + 8)}px`;
        fundsRing.style.height = `${Math.round(r.height + 8)}px`;
      } else {
        fundsRing.style.display = 'none';
      }
    } else {
      fundsRing.style.display = 'none';
    }

    const perfHud = document.querySelector('.perf-hud');
    if (perfHud) {
      const r = perfHud.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        perfRing.style.display = 'block';
        perfRing.style.left = `${Math.round(r.left - 5)}px`;
        perfRing.style.top = `${Math.round(r.top - 4)}px`;
        perfRing.style.width = `${Math.round(r.width + 10)}px`;
        perfRing.style.height = `${Math.round(r.height + 8)}px`;
      } else {
        perfRing.style.display = 'none';
      }
    } else {
      perfRing.style.display = 'none';
    }
  };

  positionRings();

  const startedAt = performance.now();
  let dismissed = false;
  let autoTimer = null;
  let fadeTimer = null;
  let tickInterval = null;

  const dismiss = (silent = false) => {
    if (dismissed) return;
    dismissed = true;
    if (!silent) playSfx?.('click');
    if (autoTimer) clearTimeout(autoTimer);
    if (tickInterval) clearInterval(tickInterval);
    window.removeEventListener('resize', positionRings);
    window.removeEventListener('pointerdown', onOutsidePointerDown, true);
    window.removeEventListener('keydown', onKeyDown);

    layer.classList.add('fading');
    fadeTimer = setTimeout(() => {
      layer.remove();
    }, 320);
  };

  layer._cleanup = () => {
    if (autoTimer) clearTimeout(autoTimer);
    if (fadeTimer) clearTimeout(fadeTimer);
    if (tickInterval) clearInterval(tickInterval);
    window.removeEventListener('resize', positionRings);
    window.removeEventListener('pointerdown', onOutsidePointerDown, true);
    window.removeEventListener('keydown', onKeyDown);
    layer.remove();
  };

  const onOutsidePointerDown = (e) => {
    if (!card.contains(e.target)) {
      // Dismiss cleanly without blocking the underlying click/camera interaction
      dismiss(true);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') dismiss(false);
  };

  card.querySelector('#post-hl-gotit')?.addEventListener('click', () => dismiss(false));
  window.addEventListener('resize', positionRings);
  window.addEventListener('keydown', onKeyDown);
  // Defer binding outside pointerdown slightly so the tutorial close click itself doesn't dismiss immediately
  const bindOutsideTimer = setTimeout(() => {
    if (!dismissed) window.addEventListener('pointerdown', onOutsidePointerDown, true);
  }, 160);

  const origCleanup = layer._cleanup;
  layer._cleanup = () => {
    clearTimeout(bindOutsideTimer);
    origCleanup();
  };

  const secEl = card.querySelector('#post-hl-sec');
  const pillEl = card.querySelector('#post-hl-pill');
  const fillEl = card.querySelector('#post-hl-fill');
  const telEl = card.querySelector('#post-hl-telemetry');

  tickInterval = setInterval(() => {
    if (dismissed) return;
    const elapsed = performance.now() - startedAt;
    const remMs = Math.max(0, durationMs - elapsed);
    const remSec = Math.ceil(remMs / 1000);
    if (secEl) secEl.textContent = String(remSec);
    if (pillEl) pillEl.textContent = `${remSec}s`;
    if (fillEl) fillEl.style.width = `${Math.max(0, (remMs / durationMs) * 100)}%`;

    const tl = readLiveTelemetry();
    if (telEl) {
      telEl.innerHTML = `
        <span class="post-hl-chip">${escapeHtml(tl.tool)}</span>
        <span class="post-hl-chip">FPS ${escapeHtml(tl.fps)}</span>
        <span class="post-hl-chip">RENDERER ${escapeHtml(tl.renderer)}</span>
        <span class="post-hl-chip">AI ${escapeHtml(tl.ai)}</span>
        <span class="post-hl-chip">DEVICE ${escapeHtml(tl.device)}</span>
      `;
    }
    positionRings();
  }, 250);

  autoTimer = setTimeout(() => dismiss(true), durationMs);

  return () => dismiss(true);
}
