let activeTutorialController = null;

function isElementVisible(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0;
}

export function launchGameBasicsTutorial({ state, playSfx, onComplete }) {
  if (activeTutorialController) {
    activeTutorialController.destroy();
    activeTutorialController = null;
  }

  const layer = document.createElement('div');
  layer.className = 'coach-layer';
  layer.innerHTML = `
    <div class="coach-spotlight hidden-spot" id="coach-spotlight"></div>
    <div class="coach-card" id="coach-card" role="dialog" aria-label="Quick Start Tutorial">
      <div class="coach-header">
        <div class="coach-step-pill"><span id="coach-step-label">TUTORIAL</span><span class="coach-status-done hidden" id="coach-done-tag">✓ DONE</span></div>
        <div class="coach-dots" id="coach-dots"></div>
      </div>
      <p class="coach-text" id="coach-text"></p>
      <div class="coach-footer">
        <div class="coach-actions">
          <button type="button" class="coach-btn-back" id="coach-back">‹ BACK</button>
          <button type="button" class="coach-btn-next" id="coach-next">NEXT ›</button>
        </div>
        <button type="button" class="coach-skip" id="coach-skip">SKIP ✕</button>
      </div>
    </div>
  `;
  document.body.appendChild(layer);

  const spotlight = layer.querySelector('#coach-spotlight');
  const stepLabelEl = layer.querySelector('#coach-step-label');
  const doneTagEl = layer.querySelector('#coach-done-tag');
  const textEl = layer.querySelector('#coach-text');
  const dotsEl = layer.querySelector('#coach-dots');
  const backBtn = layer.querySelector('#coach-back');
  const nextBtn = layer.querySelector('#coach-next');
  const skipBtn = layer.querySelector('#coach-skip');

  const steps = [
    {
      title: '1 / 9 · OPEN INFRA',
      text: `Click the <strong>INFRA</strong> tab. Roads must connect from the highway to <em>every building</em> for your city to work.`,
      getTarget: () => document.querySelector('.tab[data-tab="infra"]'),
      isDone: () => state.tab === 'infra',
      autoAdvanceOn: ['tab-infra'],
    },
    {
      title: '2 / 9 · SELECT ROAD',
      text: `Click <strong>🛣️ Road</strong> and pick <em>Auto-Connect</em> or any of the 5 road parts.`,
      getTarget: () =>
        document.querySelector('#modal-root [data-road="auto"]') ||
        document.querySelector('#tool-list [data-tool="road"]') ||
        document.querySelector('.tab[data-tab="infra"]'),
      isDone: () => state.selected === 'road' && !document.querySelector('#modal-root .modal'),
      autoAdvanceOn: ['select-road'],
    },
    {
      title: '3 / 9 · PLACE ROAD',
      text: `Click a <strong>flat tile</strong> in front of the entry highway to lay your road.`,
      getTarget: () => null,
      isDone: () => [...state.buildings.values()].some((b) => b.id === 'road' || b.id === 'roundabout'),
      autoAdvanceOn: ['place-road'],
    },
    {
      title: '4 / 9 · PICK A HOME',
      text: `Open <strong>CITY</strong> → <strong>🏠 Homes</strong> and choose a house model.`,
      getTarget: () =>
        document.querySelector('#modal-root [data-house="small"]') ||
        (state.tab !== 'city'
          ? document.querySelector('.tab[data-tab="city"]')
          : document.querySelector('#tool-list [data-tool="home"]')),
      isDone: () => state.selected === 'home' && !document.querySelector('#modal-root .modal'),
      autoAdvanceOn: ['select-home'],
    },
    {
      title: '5 / 9 · ROTATE BUILDING',
      text: `Press <strong>R</strong> or click <strong>↻</strong> in the toolbar to rotate a building 90° before placing.`,
      getTarget: () => document.querySelector('#rotate-building'),
      isDone: () => false,
      autoAdvanceOn: ['rotate'],
    },
    {
      title: '6 / 9 · PLACE BY ROAD',
      text: `Click a <strong>flat tile beside your road</strong> to place it. Buildings need a road link to get citizens, power, and water.`,
      getTarget: () => null,
      isDone: () => [...state.buildings.values()].some((b) => b.id === 'home'),
      autoAdvanceOn: ['place-home'],
    },
    {
      title: '7 / 9 · POWER & WATER ON ROAD',
      text: `In <strong>INFRA</strong>, place a <strong>⚡ Power plant</strong> and a <strong>🚰 Jal Water Tank</strong> <em>connected to the road</em> so both reach every building.`,
      getTarget: () => {
        if (state.tab !== 'infra') return document.querySelector('.tab[data-tab="infra"]');
        if (state.selected === 'power' || state.selected === 'water') return null;
        const hasPower = [...state.buildings.values()].some((b) => b.id === 'power');
        return document.querySelector(`#tool-list [data-tool="${hasPower ? 'water' : 'power'}"]`);
      },
      isDone: () =>
        [...state.buildings.values()].some((b) => b.id === 'power') &&
        [...state.buildings.values()].some((b) => b.id === 'water'),
      autoAdvanceOn: ['place-water'],
    },
    {
      title: '8 / 9 · PLACE A DRAIN',
      text: `In <strong>INFRA</strong>, select <strong>▤ Storm Nala Drain</strong> and place it on a flat tile near your road to handle rainwater.`,
      getTarget: () => {
        if (state.tab !== 'infra') return document.querySelector('.tab[data-tab="infra"]');
        if (state.selected === 'drain') return null;
        return document.querySelector('#tool-list [data-tool="drain"]');
      },
      isDone: () => [...state.buildings.values()].some((b) => b.id === 'drain' || b.id === 'pump'),
      autoAdvanceOn: ['place-drain'],
    },
    {
      title: '9 / 9 · VIEW MODE → CLICK DRAIN',
      text: `Switch to <strong>👁 VIEW</strong> mode, then <em>click the placed drain on the map</em> to solve the pipe puzzle. Finish to receive a <strong>+₹ 2,000</strong> bonus!`,
      getTarget: () => (state.mode !== 'view' ? document.querySelector('#mode-view') : null),
      nextLabel: 'FINISH & CLAIM ₹ 2,000 ✓',
      isLast: true,
      isDone: () => state.waterSolved,
      autoAdvanceOn: ['solve-drain'],
    },
  ];

  let stepIdx = 0;
  let rafId = null;
  let destroyed = false;
  let autoTimer = null;

  const updateSpotlight = () => {
    if (destroyed) return;
    const step = steps[stepIdx];
    const target = step?.getTarget?.();

    if (isElementVisible(target)) {
      const rect = target.getBoundingClientRect();
      spotlight.classList.remove('hidden-spot');
      spotlight.style.left = `${Math.round(rect.left - 4)}px`;
      spotlight.style.top = `${Math.round(rect.top - 4)}px`;
      spotlight.style.width = `${Math.round(rect.width + 8)}px`;
      spotlight.style.height = `${Math.round(rect.height + 8)}px`;
    } else {
      spotlight.classList.add('hidden-spot');
    }

    rafId = requestAnimationFrame(updateSpotlight);
  };

  const renderStep = () => {
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
    const step = steps[stepIdx];
    stepLabelEl.textContent = step.title;
    textEl.innerHTML = step.text;
    backBtn.disabled = stepIdx === 0;
    nextBtn.textContent = step.nextLabel || 'NEXT ▸';
    nextBtn.classList.toggle('finish', Boolean(step.isLast));
    doneTagEl.classList.toggle('hidden', !step.isDone?.());
    dotsEl.innerHTML = steps
      .map((_, idx) => `<span class="coach-dot ${idx < stepIdx ? 'done' : idx === stepIdx ? 'active' : ''}"></span>`)
      .join('');
  };

  const finish = () => {
    playSfx?.('purchase');
    destroy();
    onComplete?.();
  };

  const destroy = () => {
    destroyed = true;
    if (autoTimer) clearTimeout(autoTimer);
    if (rafId) cancelAnimationFrame(rafId);
    layer.remove();
    if (activeTutorialController?.destroy === destroy) {
      activeTutorialController = null;
    }
  };

  backBtn.onclick = () => {
    if (stepIdx <= 0) return;
    playSfx?.('click');
    stepIdx -= 1;
    renderStep();
  };

  nextBtn.onclick = () => {
    if (stepIdx < steps.length - 1) {
      playSfx?.('click');
      stepIdx += 1;
      renderStep();
    } else {
      finish();
    }
  };

  skipBtn.onclick = () => {
    playSfx?.('click');
    destroy();
    onComplete?.();
  };

  const notifyEvent = (eventName) => {
    if (destroyed) return;
    const step = steps[stepIdx];
    if (!step?.autoAdvanceOn?.includes(eventName)) return;
    doneTagEl.classList.remove('hidden');
    playSfx?.('coin');
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(() => {
      if (destroyed) return;
      if (stepIdx < steps.length - 1) {
        stepIdx += 1;
        renderStep();
      }
    }, 550);
  };

  renderStep();
  rafId = requestAnimationFrame(updateSpotlight);

  activeTutorialController = { destroy, notifyEvent };
  return activeTutorialController;
}

export function notifyGameTutorial(eventName) {
  activeTutorialController?.notifyEvent?.(eventName);
}
