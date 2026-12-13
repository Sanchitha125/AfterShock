import { renderIntelCityBackdrop } from './intelCityBackdrop.js';

const GRID_SIZE = 6;
const PORTS = { N: 0, E: 1, S: 2, W: 3 };
const DIRS = [
  { port: PORTS.N, dr: -1, dc: 0 },
  { port: PORTS.E, dr: 0, dc: 1 },
  { port: PORTS.S, dr: 1, dc: 0 },
  { port: PORTS.W, dr: 0, dc: -1 }
];

const ROUTES = [
  { engine: 'CPU', lane: 'cpu', row: 0, color: '#58aaff', title: 'CPU', label: 'OS & Telemetry' },
  { engine: 'GPU', lane: 'gpu', row: 2, color: '#c084fc', title: 'INTEL ARC GPU', label: '3D Flood Physics' },
  { engine: 'NPU', lane: 'npu', row: 5, color: '#45e4dc', title: 'INTEL NPU', label: 'OpenVINO™ AI Inference' }
];

// Curated 6x6 multi-bend fallback layouts in case random DFS hits iteration cap
const FALLBACK_LAYOUTS = [
  {
    cpu: [[0,0],[0,1],[1,1],[1,2],[1,3],[0,3],[0,4],[0,5]],
    gpu: [[2,0],[2,1],[3,1],[3,2],[2,2],[2,3],[3,3],[3,4],[2,4],[2,5]],
    npu: [[5,0],[4,0],[4,1],[4,2],[5,2],[5,3],[4,3],[4,4],[4,5],[5,5]]
  },
  {
    cpu: [[0,0],[1,0],[1,1],[0,1],[0,2],[1,2],[1,3],[1,4],[0,4],[0,5]],
    gpu: [[2,0],[2,1],[2,2],[3,2],[3,1],[4,1],[4,2],[4,3],[3,3],[3,4],[2,4],[2,5]],
    npu: [[5,0],[5,1],[5,2],[5,3],[5,4],[4,4],[4,5],[5,5]]
  }
];

function rotatedPorts(cell) {
  return cell.ports.map((port) => (port + cell.rotation) % 4);
}

function dirBetween(a, b) {
  const dr = b[0] - a[0];
  const dc = b[1] - a[1];
  const match = DIRS.find((d) => d.dr === dr && d.dc === dc);
  return match ? match.port : PORTS.E;
}

function findGoalRotation(ports, needA, needB) {
  for (let rot = 0; rot < 4; rot++) {
    const rotated = ports.map((p) => (p + rot) % 4);
    if (rotated.includes(needA) && rotated.includes(needB)) return rot;
  }
  return 0;
}

function countBends(path) {
  let bends = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const dIn = dirBetween(path[i], path[i - 1]);
    const dOut = dirBetween(path[i], path[i + 1]);
    if ((dIn + 2) % 4 !== dOut) bends++;
  }
  return bends;
}

function hasPathBFS(occupied, startRow, endRow) {
  const startKey = startRow * GRID_SIZE;
  const endKey = endRow * GRID_SIZE + (GRID_SIZE - 1);
  if (occupied.has(startKey) || occupied.has(endKey)) return false;
  const visited = new Set([startKey]);
  const queue = [startKey];
  while (queue.length) {
    const idx = queue.shift();
    if (idx === endKey) return true;
    const r = Math.floor(idx / GRID_SIZE);
    const c = idx % GRID_SIZE;
    for (const d of DIRS) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const nIdx = nr * GRID_SIZE + nc;
      if (visited.has(nIdx) || occupied.has(nIdx)) continue;
      visited.add(nIdx);
      queue.push(nIdx);
    }
  }
  return false;
}

function generateSinglePath(route, remainingRoutes, occupied, minLen, maxLen) {
  const start = [route.row, 0];
  const end = [route.row, GRID_SIZE - 1];
  const reservedEndpoints = new Set();
  for (const rem of remainingRoutes) {
    reservedEndpoints.add(rem.row * GRID_SIZE);
    reservedEndpoints.add(rem.row * GRID_SIZE + (GRID_SIZE - 1));
  }

  const path = [start];
  const localUsed = new Set([start[0] * GRID_SIZE + start[1]]);
  let steps = 0;

  const dfs = (r, c) => {
    if (++steps > 360) return false;
    if (r === end[0] && c === end[1]) {
      return path.length >= minLen && countBends(path) >= 2;
    }
    if (path.length >= maxLen) return false;

    const candidates = [];
    for (const d of DIRS) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const nIdx = nr * GRID_SIZE + nc;
      if (occupied.has(nIdx) || localUsed.has(nIdx) || reservedEndpoints.has(nIdx)) continue;
      const dist = Math.abs(nr - end[0]) + Math.abs(nc - end[1]);
      // Encourage meandering early, then steering toward exit once enough length is built
      const bias = path.length < minLen - 2 ? -dist * 0.25 : dist * 0.6;
      candidates.push({ nr, nc, nIdx, weight: bias + Math.random() * 2.4 });
    }
    candidates.sort((a, b) => a.weight - b.weight);

    for (const cand of candidates) {
      localUsed.add(cand.nIdx);
      path.push([cand.nr, cand.nc]);

      // Verify remaining un-routed lanes still have valid paths
      let feasible = true;
      if (remainingRoutes.length > 0) {
        const combined = new Set(occupied);
        for (const u of localUsed) combined.add(u);
        for (const rem of remainingRoutes) {
          if (!hasPathBFS(combined, rem.row, rem.row)) {
            feasible = false;
            break;
          }
        }
      }

      if (feasible && dfs(cand.nr, cand.nc)) return true;
      path.pop();
      localUsed.delete(cand.nIdx);
    }
    return false;
  };

  return dfs(start[0], start[1]) ? path : null;
}

function buildCellsFromPaths(pathsByLane) {
  const cells = Array.from({ length: GRID_SIZE * GRID_SIZE }, () => null);
  for (const route of ROUTES) {
    const path = pathsByLane[route.lane];
    for (let i = 0; i < path.length; i++) {
      const [r, c] = path[i];
      const prev = i === 0 ? [r, -1] : path[i - 1];
      const next = i === path.length - 1 ? [r, GRID_SIZE] : path[i + 1];
      const dIn = dirBetween([r, c], prev);
      const dOut = dirBetween([r, c], next);
      const isStraight = (dIn + 2) % 4 === dOut;
      const ports = isStraight ? [PORTS.E, PORTS.W] : [PORTS.N, PORTS.E];
      const goalRotation = findGoalRotation(ports, dIn, dOut);
      const isEndpoint = i === 0 || i === path.length - 1;

      let rotation = goalRotation;
      if (!isEndpoint) {
        if (isStraight) {
          rotation = (goalRotation + (Math.random() < 0.5 ? 1 : 3)) % 4;
        } else {
          rotation = (goalRotation + 1 + Math.floor(Math.random() * 3)) % 4;
        }
      }

      cells[r * GRID_SIZE + c] = {
        lane: route.lane,
        ports,
        goalRotation,
        rotation,
        fixed: isEndpoint
      };
    }
  }
  return cells;
}

function makeBoard() {
  for (let attempt = 0; attempt < 90; attempt++) {
    const order = [...ROUTES].sort(() => Math.random() - 0.5);
    const occupied = new Set();
    const pathsByLane = {};
    let ok = true;

    for (let i = 0; i < order.length; i++) {
      const route = order[i];
      const remaining = order.slice(i + 1);
      const minLen = 7 + Math.floor(Math.random() * 2); // 7-8 min cells per lane
      const maxLen = 11;
      const path = generateSinglePath(route, remaining, occupied, minLen, maxLen);
      if (!path) {
        ok = false;
        break;
      }
      pathsByLane[route.lane] = path;
      for (const [r, c] of path) occupied.add(r * GRID_SIZE + c);
    }

    if (ok) {
      const totalCells = Object.values(pathsByLane).reduce((sum, p) => sum + p.length, 0);
      if (totalCells >= 22) {
        return buildCellsFromPaths(pathsByLane);
      }
    }
  }

  const fallback = FALLBACK_LAYOUTS[Math.floor(Math.random() * FALLBACK_LAYOUTS.length)];
  return buildCellsFromPaths(fallback);
}

function traceLane(cells, route) {
  const start = route.row * GRID_SIZE;
  const startCell = cells[start];
  if (!startCell || startCell.lane !== route.lane || !rotatedPorts(startCell).includes(PORTS.W)) {
    return { reached: new Set(), complete: false };
  }
  const visited = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const idx = queue.shift();
    const row = Math.floor(idx / GRID_SIZE);
    const col = idx % GRID_SIZE;
    const ports = rotatedPorts(cells[idx]);
    for (const port of ports) {
      const d = DIRS[port];
      const nr = row + d.dr;
      const nc = col + d.dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const nIdx = nr * GRID_SIZE + nc;
      const nextCell = cells[nIdx];
      if (!nextCell || nextCell.lane !== route.lane || visited.has(nIdx)) continue;
      if (rotatedPorts(nextCell).includes((port + 2) % 4)) {
        visited.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  const socketIdx = route.row * GRID_SIZE + (GRID_SIZE - 1);
  const complete = visited.has(socketIdx) && rotatedPorts(cells[socketIdx]).includes(PORTS.E);
  return { reached: visited, complete };
}

function evaluateBoard(cells) {
  const liveCells = new Set();
  const connectedRows = new Set();
  const missingEngines = [];

  for (const route of ROUTES) {
    const { reached, complete } = traceLane(cells, route);
    reached.forEach((idx) => liveCells.add(idx));
    if (complete) connectedRows.add(route.row);
    else missingEngines.push(route.title);
  }

  const totalTraces = cells.filter((c) => c && !c.fixed).length || 1;
  const alignedCount = cells.filter((c) => c && !c.fixed && rotatedPorts(c).every((p) => {
    const goal = c.ports.map((gp) => (gp + c.goalRotation) % 4);
    return goal.includes(p);
  })).length;

  const laneScore = Math.round((connectedRows.size / ROUTES.length) * 850);
  const traceBonus = connectedRows.size === ROUTES.length
    ? 150
    : Math.round((alignedCount / totalTraces) * 150);
  const score = connectedRows.size === ROUTES.length ? 1000 : Math.min(960, laneScore + traceBonus);

  return { liveCells, connectedRows, missingEngines, score };
}

function traceSvg(cell, active) {
  if (!cell) {
    return `<svg class="si-pad-art" viewBox="0 0 100 100" aria-hidden="true"><rect x="26" y="26" width="48" height="48" rx="6"/><circle cx="50" cy="50" r="8"/></svg>`;
  }
  const ends = [[50, 0], [100, 50], [50, 100], [0, 50]];
  const paths = cell.ports.map((port) => `M50 50 L${ends[port][0]} ${ends[port][1]}`).join(' ');
  const type = cell.ports.length === 2 && cell.ports[0] % 2 !== cell.ports[1] % 2 ? 'bend' : 'line';
  return `<svg class="si-trace lane-${cell.lane} ${active ? 'is-live' : ''} ${type}" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${cell.rotation * 90} 50 50)"><path class="si-trace-shadow" d="${paths}"/><path class="si-trace-line" d="${paths}"/>${cell.ports.map((port) => `<circle class="si-trace-node" cx="${ends[port][0]}" cy="${ends[port][1]}" r="5.5"/>`).join('')}<circle class="si-trace-junction" cx="50" cy="50" r="6"/></g></svg>`;
}

function markup() {
  return `<div class="si-backdrop" role="dialog" aria-modal="true" aria-labelledby="si-title">
    <canvas class="si-city-backdrop" aria-hidden="true"></canvas>
    <section class="si-panel">
      <header class="si-header">
        <div>
          <small>SILICON ARCHITECT: INTEL AI PC ROUTER</small>
          <h2 id="si-title">UNLOCK INTEL AI INNOVATION HUB</h2>
        </div>
        <div class="si-head-actions">
          <button class="si-close" data-action="close" aria-label="Close puzzle">×</button>
        </div>
      </header>
      <div class="si-progress">
        <span class="active" data-phase-dot="1">01 · SILICON MATRIX WIRING</span>
        <i></i>
        <span data-phase-dot="2">02 · EVALUATE &amp; DEPLOY OFFICE</span>
      </div>
      <div class="si-content" data-content></div>
      <footer class="si-footer">
        <span><i class="si-live-dot"></i> INTEL CORE ULTRA · ON-DEVICE ROUTING</span>
        <span>HYBRID CPU + INTEL ARC GPU + INTEL NPU</span>
      </footer>
    </section>
  </div>`;
}

function wiringHtml(cells, evalState, moves, statusBanner, isEvaluating) {
  const { liveCells, connectedRows, score } = evalState;

  const busRows = Array.from({ length: GRID_SIZE }, (_, row) => {
    const route = ROUTES.find((entry) => entry.row === row);
    const cls = route ? `bus-${row}` : '';
    return `<i class="${cls}">${[0, 1, 2, 3].map(() => '<b></b>').join('')}</i>`;
  }).join('');

  const gridHtml = cells.map((cell, index) => {
    const live = liveCells.has(index);
    const fixed = Boolean(cell?.fixed);
    const laneCls = cell ? `lane-${cell.lane}` : '';
    return `<button class="si-cell ${cell ? 'has-trace' : 'empty'} ${laneCls} ${live ? 'trace-live' : ''} ${fixed ? 'fixed' : ''}" data-cell="${index}" ${!cell || fixed || isEvaluating ? 'disabled' : 'aria-label="Rotate circuit trace"'}>${traceSvg(cell, live)}${cell ? `<span class="si-rotate">${fixed ? '●' : '↻'}</span>` : ''}</button>`;
  }).join('');

  const socketRows = Array.from({ length: GRID_SIZE }, (_, row) => {
    const route = ROUTES.find((entry) => entry.row === row);
    if (!route) return '<div class="si-socket si-socket-spacer"></div>';
    const connected = connectedRows.has(row);
    const engine = route.lane;
    return `<div class="si-socket socket-${engine} ${connected ? 'socket-on' : ''}">
      <span class="si-engine-chip"><i></i><i></i><i></i><i></i><b>${route.engine === 'GPU' ? 'ARC' : route.engine}</b></span>
      <span class="si-socket-copy"><b>${route.title}</b><small>${route.label}</small></span>
    </div>`;
  }).join('');

  const bannerHtml = statusBanner
    ? `<div class="si-eval-banner ${statusBanner.ok ? 'is-ok' : 'is-warn'}" role="status">${statusBanner.text}</div>`
    : '';

  return `<div class="si-workbench">
    <aside class="si-side-col si-left-col">
      <div class="si-score-chip" role="status" aria-live="polite">
        <small>TOPS SCORE</small>
        <b>${score.toLocaleString()} <em>/ 1000</em></b>
        <span class="si-score-meter"><i style="width:${Math.min(100, score / 10)}%"></i></span>
      </div>
      <div class="si-bus-card">
        <div class="si-bus-label">DATA I/O BUS</div>
        <div class="si-bus">${busRows}</div>
      </div>
      <div class="si-stat-stack">
        <div class="si-stat-box"><small>THERMAL STATUS</small><b class="cool">34°C · OPTIMAL</b></div>
        <div class="si-stat-box"><small>NPU POWER EFFICIENCY</small><b class="cool">4.2× OPTIMAL</b></div>
        <div class="si-stat-box"><small>CIRCUIT LANES</small><b>${connectedRows.size} / 3 CONNECTED · ${moves} MOVES</b></div>
      </div>
    </aside>

    <div class="si-center-col">
      <div class="si-chip-package ${isEvaluating ? 'is-evaluating' : ''}">
        <div class="si-chip-meta"><b>INTEL CORE ULTRA DIE</b><span>6 × 6 SILICON MATRIX</span></div>
        <div class="si-grid si-grid-6">${gridHtml}</div>
        <div class="si-chip-footer"><span>INTEL 4 · TILED ARCHITECTURE</span><span>OPENVINO™ READY</span></div>
      </div>
      ${bannerHtml}
      <div class="si-action-bar">
        <button type="button" class="si-route-btn ${connectedRows.size === 3 ? 'is-ready' : ''}" data-action="evaluate" ${isEvaluating ? 'disabled' : ''}>${isEvaluating ? 'EVALUATING...' : 'ROUTE &amp; EVALUATE'}</button>
        <button type="button" class="si-new-btn" data-action="regenerate" ${isEvaluating ? 'disabled' : ''}>NEW WIRING ↻</button>
      </div>
      <div class="si-hint">CLICK ANY TRACE TO ROTATE <span>·</span> CONNECT CPU, ARC GPU &amp; NPU TO THEIR SOCKETS</div>
    </div>

    <aside class="si-side-col si-right-col">
      <div class="si-sockets-head">INTEL CORE ULTRA DIE</div>
      <div class="si-sockets">${socketRows}</div>
      <div class="si-buffs-card">
        <small>BUFFS ON DEPLOY</small>
        <span>−50% OPENVINO COOLDOWN</span>
        <span>+25% FORECAST ACCURACY</span>
        <span>+1 FREE EMERGENCY DRONE</span>
      </div>
    </aside>
    <svg class="si-interconnect" aria-hidden="true"></svg>
  </div>`;
}

function victoryHtml(locationLabel) {
  const locText = locationLabel ? ` at city location ${locationLabel}` : ' at your selected city location';
  return `<div class="si-victory">
    <div class="si-victory-chip">
      <span class="si-victory-orbit orbit-a"></span>
      <span class="si-victory-orbit orbit-b"></span>
      <b>AI</b>
    </div>
    <small>SILICON ROUTING VERIFIED · 1,000 / 1,000 TOPS</small>
    <h3>Congratulation</h3>
    <p class="si-welcome">Welcome to Intel Office</p>
    <p class="si-victory-copy">All CPU, Intel Arc GPU, and Intel NPU lanes passed evaluation. Return to the city to deploy the Intel Office${locText}.</p>
    <div class="si-reward-row">
      <span>−50% OPENVINO COOLDOWN</span>
      <span>+25% FORECAST ACCURACY</span>
      <span>+1 FREE EMERGENCY DRONE</span>
    </div>
    <button class="si-place-office" data-action="place">PLACE INTEL OFFICE IN CITY <b>→</b></button>
  </div>`;
}

export function launchIntelChipPuzzle({ onSuccess, onCancel, locationLabel = '' }) {
  const root = document.querySelector('#modal-root');
  if (!root) return () => {};

  let cells = makeBoard();
  let phase = 'wiring'; // 'wiring' | 'evaluating' | 'won'
  let moves = 0;
  let statusBanner = null;
  let evalTimer = null;
  let closed = false;
  let connectorFrame = 0;

  root.innerHTML = markup();
  const backdrop = root.querySelector('.si-backdrop');
  const content = root.querySelector('[data-content]');
  const cleanupCityBackdrop = renderIntelCityBackdrop(backdrop.querySelector('.si-city-backdrop'));

  const enterVictory = () => {
    if (evalTimer) clearTimeout(evalTimer);
    evalTimer = null;
    phase = 'won';
    render();
  };

  const triggerEvaluation = () => {
    if (phase !== 'wiring' || closed) return;
    const evalState = evaluateBoard(cells);
    if (evalState.connectedRows.size === ROUTES.length) {
      phase = 'evaluating';
      statusBanner = { ok: true, text: 'EVALUATING CONNECTIONS · 1,000 / 1,000 TOPS VERIFIED' };
      render();
      evalTimer = window.setTimeout(enterVictory, 750);
    } else {
      statusBanner = {
        ok: false,
        text: `EVALUATION: ${evalState.connectedRows.size}/3 CONNECTED · COMPLETE ${evalState.missingEngines.join(' & ')}`
      };
      render();
    }
  };

  const finish = (placed) => {
    if (closed) return;
    closed = true;
    if (evalTimer) clearTimeout(evalTimer);
    cancelAnimationFrame(connectorFrame);
    cleanupCityBackdrop();
    window.removeEventListener('keydown', onKeydown);
    window.removeEventListener('resize', onResize);
    root.innerHTML = '';
    if (placed) onSuccess?.();
    else onCancel?.();
  };

  const render = () => {
    backdrop.querySelector('[data-phase-dot="1"]').classList.toggle('active', phase === 'wiring');
    backdrop.querySelector('[data-phase-dot="2"]').classList.toggle('active', phase === 'evaluating' || phase === 'won');

    if (phase === 'won') {
      content.innerHTML = victoryHtml(locationLabel);
      return;
    }

    const evalState = evaluateBoard(cells);
    content.innerHTML = wiringHtml(cells, evalState, moves, statusBanner, phase === 'evaluating');

    cancelAnimationFrame(connectorFrame);
    connectorFrame = requestAnimationFrame(drawInterconnects);

    content.querySelectorAll('[data-cell]').forEach((button) => {
      button.addEventListener('click', () => {
        if (phase !== 'wiring') return;
        const cell = cells[Number(button.dataset.cell)];
        if (!cell || cell.fixed) return;
        cell.rotation = (cell.rotation + 1) % 4;
        moves++;
        statusBanner = null;
        const nextEval = evaluateBoard(cells);
        if (nextEval.connectedRows.size === ROUTES.length) {
          triggerEvaluation();
        } else {
          render();
        }
      });
    });
  };

  function drawInterconnects() {
    const workbench = content.querySelector('.si-workbench');
    const svg = content.querySelector('.si-interconnect');
    if (!workbench || !svg || phase === 'won') return;
    const bounds = workbench.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    svg.setAttribute('width', String(bounds.width));
    svg.setAttribute('height', String(bounds.height));

    svg.innerHTML = ROUTES.map((route) => {
      const bus = workbench.querySelector(`.si-bus .bus-${route.row}`);
      const input = workbench.querySelector(`[data-cell="${route.row * GRID_SIZE}"]`);
      const output = workbench.querySelector(`[data-cell="${route.row * GRID_SIZE + (GRID_SIZE - 1)}"]`);
      const socket = workbench.querySelector(`.socket-${route.lane} .si-engine-chip`);
      if (!bus || !input || !output || !socket) return '';

      const rect = (el) => el.getBoundingClientRect();
      const busRect = rect(bus);
      const inputRect = rect(input);
      const outputRect = rect(output);
      const socketRect = rect(socket);

      const points = [
        [busRect.right - bounds.left, busRect.top + busRect.height / 2 - bounds.top],
        [inputRect.left - bounds.left, inputRect.top + inputRect.height / 2 - bounds.top],
        [outputRect.right - bounds.left, outputRect.top + outputRect.height / 2 - bounds.top],
        [socketRect.left - bounds.left, socketRect.top + socketRect.height / 2 - bounds.top]
      ];
      const curve = (start, end) => {
        const reach = Math.max(10, Math.abs(end[0] - start[0]) * 0.45);
        return `M${start[0]} ${start[1]} C${start[0] + reach} ${start[1]},${end[0] - reach} ${end[1]},${end[0]} ${end[1]}`;
      };
      const pathIn = curve(points[0], points[1]);
      const pathOut = curve(points[2], points[3]);
      const dots = points.map(([x, y]) => `<circle class="si-bridge-node" cx="${x}" cy="${y}" r="3"/>`).join('');
      return `<g class="si-bridge lane-${route.lane}"><path class="si-bridge-shadow" d="${pathIn} ${pathOut}"/><path class="si-bridge-line" d="${pathIn} ${pathOut}"/>${dots}</g>`;
    }).join('');
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      finish(phase === 'won');
    } else if (phase === 'won' && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      finish(true);
    }
  }

  function onResize() {
    cancelAnimationFrame(connectorFrame);
    connectorFrame = requestAnimationFrame(drawInterconnects);
  }

  backdrop.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'close') {
      finish(phase === 'won');
      return;
    }
    if (action === 'place') {
      finish(true);
      return;
    }
    if (action === 'evaluate') {
      triggerEvaluation();
      return;
    }
    if (action === 'regenerate' && phase === 'wiring') {
      cells = makeBoard();
      moves = 0;
      statusBanner = null;
      render();
      return;
    }
    if (event.target === backdrop) {
      finish(phase === 'won');
    }
  });

  window.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', onResize);
  render();
  return () => finish(false);
}
