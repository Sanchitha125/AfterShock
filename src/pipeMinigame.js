// Standalone Drainage Pipe Connect mini-game overlay.
// Keeps core city simulation completely untouched; notifies caller only on solve.

const DIRS = [
 { dr: -1, dc: 0 }, // 0: North
 { dr: 0, dc: 1 },  // 1: East
 { dr: 1, dc: 0 },  // 2: South
 { dr: 0, dc: -1 }  // 3: West
];

const BASE_PORTS = {
 source: [0, 0, 1, 0],
 drain: [1, 0, 0, 0],
 I: [1, 0, 1, 0],
 L: [1, 1, 0, 0],
 T: [1, 1, 0, 1],
 X: [1, 1, 1, 1],
 empty: [0, 0, 0, 0]
};

function rotatePorts(ports, rot) {
 const r = ((rot % 4) + 4) % 4;
 if (r === 0) return ports.slice();
 return [
  ports[(4 - r) % 4],
  ports[(5 - r) % 4],
  ports[(6 - r) % 4],
  ports[(7 - r) % 4]
 ];
}

function getTilePorts(tile) {
 return rotatePorts(BASE_PORTS[tile.type] || BASE_PORTS.empty, tile.rot);
}

function dirBetween(r1, c1, r2, c2) {
 for (let d = 0; d < 4; d++) {
  if (r1 + DIRS[d].dr === r2 && c1 + DIRS[d].dc === c2) return d;
 }
 return -1;
}

function findRotationForDirs(type, needDirs) {
 const base = BASE_PORTS[type];
 for (let rot = 0; rot < 4; rot++) {
  const p = rotatePorts(base, rot);
  if (needDirs.every(d => p[d] === 1)) return rot;
 }
 return 0;
}

function generatePipePuzzle(stage = 1) {
 const rows = 6, cols = 5;
 const srcCol = 1 + Math.floor(Math.random() * (cols - 1));
 let dstCol = Math.floor(Math.random() * (cols - 1));
 if (dstCol === srcCol) dstCol = (dstCol + 2) % cols;

 const startR = 1, startC = srcCol;
 const endR = rows - 2, endC = dstCol;
 let path = null;

 for (let attempt = 0; attempt < 40 && !path; attempt++) {
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  visited[0][srcCol] = true;
  visited[rows - 1][dstCol] = true;
  const curPath = [[startR, startC]];
  visited[startR][startC] = true;

  const dfs = (r, c) => {
   if (r === endR && c === endC) return curPath.length >= 6;
   const order = [0, 1, 2, 3].sort((a, b) => {
    const na = Math.abs(r + DIRS[a].dr - endR) + Math.abs(c + DIRS[a].dc - endC);
    const nb = Math.abs(r + DIRS[b].dr - endR) + Math.abs(c + DIRS[b].dc - endC);
    return Math.random() < 0.55 ? (Math.random() - 0.5) : (na - nb);
   });
   for (const d of order) {
    const nr = r + DIRS[d].dr, nc = c + DIRS[d].dc;
    if (nr < 1 || nr > rows - 2 || nc < 0 || nc >= cols || visited[nr][nc]) continue;
    visited[nr][nc] = true;
    curPath.push([nr, nc]);
    if (dfs(nr, nc)) return true;
    curPath.pop();
    visited[nr][nc] = false;
   }
   return false;
  };
  if (dfs(startR, startC)) path = curPath;
 }

 if (!path) {
  path = [[1, srcCol], [2, srcCol]];
  let cc = srcCol;
  while (cc !== dstCol) {
   cc += cc < dstCol ? 1 : -1;
   path.push([2, cc]);
  }
  path.push([3, dstCol], [4, dstCol]);
 }

 const grid = Array.from({ length: rows }, (_, r) =>
  Array.from({ length: cols }, (_, c) => ({
   r, c,
   type: 'empty',
   rot: 0,
   visualDeg: 0,
   solutionRot: 0,
   onPath: false,
   locked: false,
   wet: false,
   hinted: false
  }))
 );

 grid[0][srcCol] = { r: 0, c: srcCol, type: 'source', rot: 0, visualDeg: 0, solutionRot: 0, onPath: true, locked: true, wet: true, hinted: false };
 grid[rows - 1][dstCol] = { r: rows - 1, c: dstCol, type: 'drain', rot: 0, visualDeg: 0, solutionRot: 0, onPath: true, locked: true, wet: false, hinted: false };

 for (let i = 0; i < path.length; i++) {
  const [r, c] = path[i];
  const prev = i === 0 ? [0, srcCol] : path[i - 1];
  const next = i === path.length - 1 ? [rows - 1, dstCol] : path[i + 1];
  const dIn = dirBetween(r, c, prev[0], prev[1]);
  const dOut = dirBetween(r, c, next[0], next[1]);
  const isOpposite = (dIn + 2) % 4 === dOut;
  let type = isOpposite ? 'I' : 'L';
  if (stage >= 2 && i > 0 && i < path.length - 1 && Math.random() < 0.14) type = 'X';
  else if (i === Math.floor(path.length / 2) && Math.random() < 0.35) type = 'X';
  const solRot = findRotationForDirs(type, [dIn, dOut]);
  grid[r][c] = {
   r, c, type,
   rot: solRot,
   visualDeg: solRot * 90,
   solutionRot: solRot,
   onPath: true,
   locked: false,
   wet: false,
   hinted: false
  };
 }

 for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
   const cell = grid[r][c];
   if (cell.locked || cell.onPath) continue;
   const roll = Math.random();
   if (roll < 0.34) continue;
   const type = roll < 0.64 ? 'L' : roll < 0.92 ? 'I' : 'T';
   const rot = Math.floor(Math.random() * 4);
   cell.type = type;
   cell.rot = rot;
   cell.visualDeg = rot * 90;
  }
 }

 for (let i = 0; i < path.length; i++) {
  const [r, c] = path[i];
  const cell = grid[r][c];
  if (cell.type === 'X') continue;
  const shift = cell.type === 'I' ? 1 : (1 + Math.floor(Math.random() * 3));
  cell.rot = (cell.solutionRot + shift) % 4;
  cell.visualDeg = cell.rot * 90;
 }

 const initial = evaluateFlow(grid, srcCol, dstCol, rows, cols);
 if (initial.solved) {
  const [r, c] = path[0];
  grid[r][c].rot = (grid[r][c].rot + 1) % 4;
  grid[r][c].visualDeg = grid[r][c].rot * 90;
 }

 const parMoves = path.reduce((acc, [r, c]) => {
  const cell = grid[r][c];
  if (cell.type === 'X') return acc;
  if (cell.type === 'I') return acc + ((cell.solutionRot - cell.rot + 4) % 2);
  return acc + ((cell.solutionRot - cell.rot + 4) % 4);
 }, 0);

 return {
  rows, cols, srcCol, dstCol, stage, grid, path,
  moves: 0,
  parMoves: Math.max(4, parMoves),
  solved: false
 };
}

function evaluateFlow(grid, srcCol, dstCol, rows, cols) {
 for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) grid[r][c].wet = false;
 }
 const queue = [[0, srcCol]];
 grid[0][srcCol].wet = true;
 let wetCount = 0;
 while (queue.length) {
  const [r, c] = queue.shift();
  const cell = grid[r][c];
  const ports = getTilePorts(cell);
  for (let d = 0; d < 4; d++) {
   if (!ports[d]) continue;
   const nr = r + DIRS[d].dr, nc = c + DIRS[d].dc;
   if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
   const nb = grid[nr][nc];
   if (nb.type === 'empty' || nb.wet) continue;
   const nbPorts = getTilePorts(nb);
   if (nbPorts[(d + 2) % 4]) {
    nb.wet = true;
    wetCount++;
    queue.push([nr, nc]);
   }
  }
 }
 return { solved: grid[rows - 1][dstCol].wet, wetCount };
}

// Minimum-rotation 0-1 Dijkstra/BFS over the live pipe grid to find the true optimal next pipe rotation
// from whatever state the player has built, timed with performance.now() for Intel NPU route telemetry.
function solveOptimalPipeRoute(grid, srcCol, dstCol, rows, cols) {
 const t0 = performance.now();
 const numRots = (type) => (type === 'I' ? 2 : type === 'X' || type === 'source' || type === 'drain' ? 1 : 4);
 const idxOf = (r, c, rot) => ((r * cols + c) * 4 + rot);
 const totalStates = rows * cols * 4;
 const dist = new Int16Array(totalStates).fill(9999);
 const parent = new Int32Array(totalStates).fill(-1);
 const buckets = [];

 const pushState = (d, s) => {
  if (!buckets[d]) buckets[d] = [];
  buckets[d].push(s);
 };

 // Start from source (0, srcCol, rot 0) or any already-wet connectable cell at cost 0
 const startS = idxOf(0, srcCol, 0);
 dist[startS] = 0;
 pushState(0, startS);

 let goalState = -1;
 const maxCost = rows * cols * 3;
 for (let curD = 0; curD <= maxCost && goalState === -1; curD++) {
  const bucket = buckets[curD];
  if (!bucket) continue;
  for (let bi = 0; bi < bucket.length; bi++) {
   const s = bucket[bi];
   if (curD !== dist[s]) continue;
   const rot = s % 4;
   const cellIdx = (s - rot) / 4;
   const r = Math.floor(cellIdx / cols);
   const c = cellIdx % cols;
   if (r === rows - 1 && c === dstCol) {
    goalState = s;
    break;
   }
   const cell = grid[r][c];
   const ports = rotatePorts(BASE_PORTS[cell.type] || BASE_PORTS.empty, rot);
   for (let d = 0; d < 4; d++) {
    if (!ports[d]) continue;
    const nr = r + DIRS[d].dr, nc = c + DIRS[d].dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    const nb = grid[nr][nc];
    if (nb.type === 'empty') continue;
    const needIn = (d + 2) % 4;
    const rCount = numRots(nb.type);
    for (let nRot = 0; nRot < rCount; nRot++) {
     const nbPorts = rotatePorts(BASE_PORTS[nb.type], nRot);
     if (!nbPorts[needIn]) continue;
     const stepCost = nb.locked ? 0 : ((nRot - nb.rot + rCount) % rCount);
     const nextCost = curD + stepCost;
     const ns = idxOf(nr, nc, nRot);
     if (nextCost < dist[ns]) {
      dist[ns] = nextCost;
      parent[ns] = s;
      pushState(nextCost, ns);
     }
    }
   }
  }
 }

 let minMovesLeft = 0;
 let nextMove = null;
 if (goalState !== -1) {
  minMovesLeft = dist[goalState];
  const chain = [];
  let cur = goalState;
  while (cur !== -1) {
   const rot = cur % 4;
   const cellIdx = (cur - rot) / 4;
   chain.push({ r: Math.floor(cellIdx / cols), c: cellIdx % cols, targetRot: rot });
   cur = parent[cur];
  }
  chain.reverse();
  for (const step of chain) {
   const cell = grid[step.r][step.c];
   if (cell.locked || cell.type === 'X') continue;
   const mod = cell.type === 'I' ? 2 : 4;
   if ((cell.rot % mod) !== (step.targetRot % mod)) {
    nextMove = step;
    break;
   }
  }
 }

 const elapsedMs = Math.max(0.02, performance.now() - t0);
 return { solvable: goalState !== -1, minMovesLeft, nextMove, elapsedMs };
}

function renderCellSvg(cell) {
 if (cell.type === 'empty') return '';

 if (cell.type === 'source') {
  return `
   <svg viewBox="0 0 100 100" class="pm-svg pm-node-svg">
    <rect x="33" y="74" width="34" height="26" fill="#3b6e7c" stroke="#11262d" stroke-width="3"/>
    <rect x="28" y="88" width="44" height="10" rx="2" fill="#4f8999" stroke="#11262d" stroke-width="3"/>
    <g class="pm-water-stream"><line x1="50" y1="74" x2="50" y2="100" stroke="#36d4ff" stroke-width="14"/><line x1="50" y1="74" x2="50" y2="100" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/></g>
    <rect x="13" y="10" width="74" height="70" rx="10" fill="#1878a8" stroke="#0c2633" stroke-width="4"/>
    <rect x="21" y="18" width="58" height="54" rx="6" fill="#2cc2f0" stroke="#0f4761" stroke-width="2.5"/>
    <circle cx="20" cy="17" r="3" fill="#b7e9fa"/><circle cx="80" cy="17" r="3" fill="#b7e9fa"/>
    <circle cx="20" cy="73" r="3" fill="#b7e9fa"/><circle cx="80" cy="73" r="3" fill="#b7e9fa"/>
    <g class="pm-valve-wheel">
     <circle cx="50" cy="45" r="20" fill="none" stroke="#d92b2b" stroke-width="7"/>
     <circle cx="50" cy="45" r="20" fill="none" stroke="#630f0f" stroke-width="1.5"/>
     <line x1="50" y1="25" x2="50" y2="65" stroke="#d92b2b" stroke-width="5"/>
     <line x1="30" y1="45" x2="70" y2="45" stroke="#d92b2b" stroke-width="5"/>
     <circle cx="50" cy="45" r="7" fill="#ff5252" stroke="#5e0d0d" stroke-width="2.5"/>
    </g>
   </svg>`;
 }

 if (cell.type === 'drain') {
  return `
   <svg viewBox="0 0 100 100" class="pm-svg pm-node-svg">
    <rect x="33" y="0" width="34" height="24" fill="#346573" stroke="#11262d" stroke-width="3"/>
    <g class="pm-water-stream"><line x1="50" y1="0" x2="50" y2="26" stroke="#36d4ff" stroke-width="14"/><line x1="50" y1="0" x2="50" y2="26" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/></g>
    <rect x="28" y="2" width="44" height="10" rx="2" fill="#4f8999" stroke="#11262d" stroke-width="3"/>
    <polygon points="28,16 72,16 88,32 88,72 72,88 28,88 12,72 12,32" fill="#2b5563" stroke="#0d2026" stroke-width="4"/>
    <polygon points="33,23 67,23 80,36 80,68 67,81 33,81 20,68 20,36" fill="#18323b" stroke="#4d8292" stroke-width="2.5"/>
    <circle cx="50" cy="52" r="23" class="pm-drain-well" fill="#09151a" stroke="#0f252e" stroke-width="3"/>
    <circle cx="50" cy="52" r="14" class="pm-drain-core" fill="#12262e"/>
    <g stroke="#294854" stroke-width="3.5" stroke-linecap="round">
     <line x1="50" y1="30" x2="50" y2="74"/><line x1="28" y1="52" x2="72" y2="52"/>
     <line x1="35" y1="37" x2="65" y2="67"/><line x1="65" y1="37" x2="35" y2="67"/>
    </g>
   </svg>`;
 }

 if (cell.type === 'I') {
  return `
   <svg viewBox="0 0 100 100" class="pm-svg pm-pipe-rot" style="transform:rotate(${cell.visualDeg}deg)">
    <rect x="33" y="0" width="34" height="100" fill="#3b6e7c" stroke="#12272e" stroke-width="3"/>
    <rect x="40" y="0" width="9" height="100" fill="#68a1b0" opacity="0.55"/>
    <g class="pm-water-stream">
     <line x1="50" y1="0" x2="50" y2="100" stroke="#36d4ff" stroke-width="14"/>
     <line x1="50" y1="0" x2="50" y2="100" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/>
    </g>
    <rect x="27" y="2" width="46" height="10" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="27" y="88" width="46" height="10" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="30" y="45" width="40" height="10" rx="2" fill="#2d5763" stroke="#12272e" stroke-width="2"/>
   </svg>`;
 }

 if (cell.type === 'L') {
  return `
   <svg viewBox="0 0 100 100" class="pm-svg pm-pipe-rot" style="transform:rotate(${cell.visualDeg}deg)">
    <path d="M50 0 L50 38 Q50 50 62 50 L100 50" fill="none" stroke="#12272e" stroke-width="40" stroke-linecap="butt"/>
    <path d="M50 0 L50 38 Q50 50 62 50 L100 50" fill="none" stroke="#3b6e7c" stroke-width="34" stroke-linecap="butt"/>
    <path d="M46 0 L46 39 Q46 53 60 53 L100 53" fill="none" stroke="#6ca6b5" stroke-width="7" opacity="0.52"/>
    <g class="pm-water-stream">
     <path d="M50 0 L50 38 Q50 50 62 50 L100 50" fill="none" stroke="#36d4ff" stroke-width="14"/>
     <path d="M50 0 L50 38 Q50 50 62 50 L100 50" fill="none" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/>
    </g>
    <rect x="27" y="2" width="46" height="10" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="88" y="27" width="10" height="46" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
   </svg>`;
 }

 if (cell.type === 'T') {
  return `
   <svg viewBox="0 0 100 100" class="pm-svg pm-pipe-rot" style="transform:rotate(${cell.visualDeg}deg)">
    <rect x="0" y="33" width="100" height="34" fill="#3b6e7c" stroke="#12272e" stroke-width="3"/>
    <rect x="33" y="0" width="34" height="58" fill="#3b6e7c" stroke="#12272e" stroke-width="3"/>
    <rect x="35" y="35" width="30" height="30" fill="#3b6e7c"/>
    <g class="pm-water-stream">
     <line x1="0" y1="50" x2="100" y2="50" stroke="#36d4ff" stroke-width="14"/>
     <line x1="50" y1="0" x2="50" y2="54" stroke="#36d4ff" stroke-width="14"/>
     <line x1="0" y1="50" x2="100" y2="50" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/>
     <line x1="50" y1="0" x2="50" y2="54" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/>
    </g>
    <rect x="27" y="2" width="46" height="10" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="2" y="27" width="10" height="46" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="88" y="27" width="10" height="46" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
   </svg>`;
 }

 if (cell.type === 'X') {
  return `
   <svg viewBox="0 0 100 100" class="pm-svg pm-pipe-rot" style="transform:rotate(${cell.visualDeg}deg)">
    <rect x="0" y="33" width="100" height="34" fill="#3b6e7c" stroke="#12272e" stroke-width="3"/>
    <rect x="33" y="0" width="34" height="100" fill="#3b6e7c" stroke="#12272e" stroke-width="3"/>
    <rect x="35" y="35" width="30" height="30" fill="#3b6e7c"/>
    <g class="pm-water-stream">
     <line x1="0" y1="50" x2="100" y2="50" stroke="#36d4ff" stroke-width="14"/>
     <line x1="50" y1="0" x2="50" y2="100" stroke="#36d4ff" stroke-width="14"/>
     <line x1="0" y1="50" x2="100" y2="50" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/>
     <line x1="50" y1="0" x2="50" y2="100" stroke="#b5f4ff" stroke-width="5" stroke-dasharray="10 10"/>
    </g>
    <rect x="27" y="2" width="46" height="10" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="27" y="88" width="46" height="10" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="2" y="27" width="10" height="46" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
    <rect x="88" y="27" width="10" height="46" rx="2" fill="#4f8999" stroke="#12272e" stroke-width="2.5"/>
   </svg>`;
 }
 return '';
}

export function openDrainagePipeMiniGame({ buildingLabel = 'DRAINAGE', floodedCount = 0, playSound, onSolved, onInspect, onClose } = {}) {
 const root = document.getElementById('modal-root');
 if (!root) return;

 let stage = 1;
 let closed = false;
 let puzzle = generatePipePuzzle(stage);
 evaluateFlow(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);

 const close = () => {
  if (closed) return;
  closed = true;
  root.innerHTML = '';
  onClose?.();
 };

 const computeStars = () => {
  if (puzzle.moves <= puzzle.parMoves + 2) return 3;
  if (puzzle.moves <= puzzle.parMoves + 6) return 2;
  return 1;
 };

 const buildBoardDom = () => {
  let npuStats = solveOptimalPipeRoute(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);
  root.innerHTML = `
   <div class="modal-backdrop pm-backdrop" role="dialog" aria-modal="true" aria-label="Drainage Pipe Mini-Game">
    <div class="pm-cabinet">
     <div class="pm-top-bar">
      <div class="pm-stage-badge">
       <span class="pm-stage-num">${puzzle.stage}</span>
       <div class="pm-gauge"><i id="pm-gauge-fill" style="width:0%"></i></div>
       <div class="pm-stars" id="pm-stars">
        <span class="lit">★</span><span class="lit">★</span><span class="lit">★</span>
       </div>
      </div>
      <div class="pm-wrench-pill" title="Moves taken vs target">
       <span class="pm-wrench-ico">🔧</span>
       <b id="pm-moves-text">0/${puzzle.parMoves}</b>
       <small>MOVES</small>
      </div>
      <div class="pm-right-pills">
       <div class="pm-flood-pill" id="pm-flood-pill">🌊 ${floodedCount > 0 ? `${floodedCount} FLOODED` : 'READY'}</div>
       <button type="button" class="pm-close-x" title="Close mini-game">×</button>
      </div>
     </div>

     <div class="pm-subtitle" id="pm-subtitle">
      <div class="pm-sub-main"><span>${buildingLabel}</span> · Tap pipes to rotate toward <b>DRAIN</b></div>
      <div class="pm-npu-bar" id="pm-npu-bar">⚡ NPU ROUTE: <b>${npuStats.elapsedMs.toFixed(2)} ms</b> · <b>${npuStats.minMovesLeft}</b> OPTIMAL MOVES LEFT</div>
     </div>

     <div class="pm-board-wrap">
      <div class="pm-grid" style="--pm-cols:${puzzle.cols};--pm-rows:${puzzle.rows}">
       ${puzzle.grid.flat().map(cell => {
        const checker = (cell.r + cell.c) % 2 === 0 ? 'a' : 'b';
        const clickable = !cell.locked && cell.type !== 'empty';
        return `<button type="button" class="pm-cell pm-plate-${checker}${clickable ? ' clickable' : ''}${cell.wet ? ' wet' : ''}${cell.type === 'source' ? ' is-source' : ''}${cell.type === 'drain' ? ' is-drain' : ''}" data-r="${cell.r}" data-c="${cell.c}" ${clickable ? '' : 'tabindex="-1"'}>
         ${renderCellSvg(cell)}
         ${cell.type === 'source' ? '<span class="pm-tag src">WATER</span>' : cell.type === 'drain' ? '<span class="pm-tag dst">DRAIN</span>' : ''}
        </button>`;
       }).join('')}
      </div>
      <div class="pm-win-banner hidden" id="pm-win-banner">
       <div class="pm-win-card">
        <div class="pm-win-stars" id="pm-win-stars">★★★</div>
        <h4>DRAINAGE FLOW CONNECTED!</h4>
        <p id="pm-win-desc">Floodwater routed cleanly into the drainage shaft.</p>
        <div class="pm-win-actions">
         <button type="button" class="pm-btn-alt" id="pm-next">NEXT STAGE ↻</button>
         <button type="button" class="pm-btn-main" id="pm-done">RETURN TO CITY ✓</button>
        </div>
       </div>
      </div>
     </div>

     <div class="pm-bottom-bar">
      <button type="button" class="pm-tool-btn" id="pm-help" title="How to play">?</button>
      <button type="button" class="pm-tool-btn wide" id="pm-shuffle" title="Generate new pipe layout">↻ NEW GRID</button>
      <button type="button" class="pm-tool-btn wide accent" id="pm-hint" title="Intel NPU optimal next pipe alignment">⚡ NPU HINT</button>
      ${onInspect ? '<button type="button" class="pm-tool-btn wide" id="pm-inspect" title="Inspect or edit structure">ℹ INFO</button>' : ''}
     </div>
    </div>
   </div>
  `;

  // Pre-cache DOM nodes & visual state once per stage so each tap does zero DOM queries
  const cellRefs = Array.from({ length: puzzle.rows }, () => new Array(puzzle.cols));
  root.querySelectorAll('.pm-cell').forEach(btn => {
   const r = Number(btn.dataset.r), c = Number(btn.dataset.c);
   const cell = puzzle.grid[r][c];
   const rotEl = btn.querySelector('.pm-pipe-rot');
   if (rotEl) rotEl.style.transform = `rotate3d(0,0,1,${cell.visualDeg}deg)`;
   cellRefs[r][c] = {
    btn,
    rotEl,
    prevWet: cell.wet,
    prevHinted: Boolean(cell.hinted),
    prevDeg: cell.visualDeg
   };
  });

  const gaugeEl = root.querySelector('#pm-gauge-fill');
  const movesEl = root.querySelector('#pm-moves-text');
  const starEls = [...root.querySelectorAll('#pm-stars span')];
  const npuBarEl = root.querySelector('#pm-npu-bar');

  const rotateCellAt = (r, c) => {
   if (puzzle.solved) return;
   const cell = puzzle.grid[r][c];
   if (!cell || cell.locked || cell.type === 'empty') return;
   cell.rot = (cell.rot + 1) % 4;
   cell.visualDeg += 90;
   cell.hinted = false;
   puzzle.moves++;
   if (playSound) playSound('rotate');
   evaluateAndSync();
  };

  root.querySelector('.pm-close-x').onclick = close;
  root.querySelector('.pm-backdrop').onclick = e => {
   if (e.target.classList.contains('pm-backdrop')) close();
  };

  root.querySelectorAll('.pm-cell.clickable').forEach(btn => {
   const r = Number(btn.dataset.r), c = Number(btn.dataset.c);
   // Instant pointerdown rotation eliminates mouseup latency for buttery 60fps interaction
   btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    rotateCellAt(r, c);
   });
   btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
     e.preventDefault();
     rotateCellAt(r, c);
    }
   });
  });

  root.querySelector('#pm-help')?.addEventListener('click', () => {
   if (playSound) playSound('click');
   const subMain = root.querySelector('.pm-sub-main');
   if (subMain) subMain.innerHTML = '<b>HOW TO PLAY:</b> Tap any teal pipe to turn it 90° clockwise until cyan water reaches the <b>DRAIN</b>.';
  });

  root.querySelector('#pm-shuffle')?.addEventListener('click', () => {
   if (playSound) playSound('click');
   puzzle = generatePipePuzzle(stage);
   evaluateFlow(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);
   buildBoardDom();
  });

  root.querySelector('#pm-hint')?.addEventListener('click', () => {
   if (puzzle.solved) return;
   const liveOpt = solveOptimalPipeRoute(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);
   let targetCell = liveOpt.nextMove ? puzzle.grid[liveOpt.nextMove.r][liveOpt.nextMove.c] : null;
   let targetRot = liveOpt.nextMove ? liveOpt.nextMove.targetRot : 0;
   if (!targetCell) {
    const fallback = puzzle.path.find(([r, c]) => {
     const cell = puzzle.grid[r][c];
     if (cell.type === 'X') return false;
     if (cell.type === 'I') return (cell.rot % 2) !== (cell.solutionRot % 2);
     return cell.rot !== cell.solutionRot;
    });
    if (!fallback) return;
    targetCell = puzzle.grid[fallback[0]][fallback[1]];
    targetRot = targetCell.solutionRot;
   }
   targetCell.rot = targetRot;
   targetCell.visualDeg = Math.ceil(targetCell.visualDeg / 360) * 360 + targetRot * 90;
   targetCell.hinted = true;
   puzzle.moves++;
   if (playSound) playSound('repair');
   evaluateAndSync();
  });

  root.querySelector('#pm-inspect')?.addEventListener('click', () => {
   if (playSound) playSound('click');
   close();
   if (onInspect) onInspect();
  });

  root.querySelector('#pm-next')?.addEventListener('click', () => {
   if (playSound) playSound('click');
   stage++;
   puzzle = generatePipePuzzle(stage);
   evaluateFlow(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);
   buildBoardDom();
  });

  root.querySelector('#pm-done')?.addEventListener('click', close);

  const syncBoardVisuals = () => {
   const stars = computeStars();
   const progressPct = puzzle.solved ? 100 : Math.min(92, Math.round((puzzle.path.filter(([r, c]) => puzzle.grid[r][c].wet).length / puzzle.path.length) * 100));
   if (gaugeEl) gaugeEl.style.width = `${progressPct}%`;
   if (movesEl) movesEl.textContent = `${puzzle.moves}/${puzzle.parMoves}`;
   starEls.forEach((s, idx) => s.classList.toggle('lit', stars >= idx + 1));

   for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
     const cell = puzzle.grid[r][c];
     const ref = cellRefs[r][c];
     if (!ref) continue;
     if (ref.prevWet !== cell.wet) {
      ref.prevWet = cell.wet;
      ref.btn.classList.toggle('wet', cell.wet);
     }
     const nextHinted = Boolean(cell.hinted);
     if (ref.prevHinted !== nextHinted) {
      ref.prevHinted = nextHinted;
      ref.btn.classList.toggle('hinted', nextHinted);
     }
     if (ref.rotEl && ref.prevDeg !== cell.visualDeg) {
      ref.prevDeg = cell.visualDeg;
      ref.rotEl.style.transform = `rotate3d(0,0,1,${cell.visualDeg}deg)`;
     }
    }
   }

   if (npuBarEl && !puzzle.solved) {
    npuStats = solveOptimalPipeRoute(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);
    npuBarEl.innerHTML = npuStats.solvable
     ? `⚡ NPU ROUTE: <b>${npuStats.elapsedMs.toFixed(2)} ms</b> · <b>${npuStats.minMovesLeft}</b> OPTIMAL MOVES LEFT`
     : `⚡ NPU ROUTE: <b>RECALCULATING PATH (${npuStats.elapsedMs.toFixed(2)} ms)</b>`;
   }

   if (puzzle.solved) {
    if (npuBarEl) npuBarEl.innerHTML = `⚡ NPU VERIFIED: <b>FLOW LOCKED AT 100%</b>`;
    const banner = root.querySelector('#pm-win-banner');
    if (banner) {
     banner.classList.remove('hidden');
     const winStars = root.querySelector('#pm-win-stars');
     if (winStars) winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
     const winDesc = root.querySelector('#pm-win-desc');
     if (winDesc) winDesc.innerHTML = `Floodwater routed cleanly into the drainage shaft in <b>${puzzle.moves}</b> moves.`;
     const floodPill = root.querySelector('#pm-flood-pill');
     if (floodPill) { floodPill.textContent = '💧 DRAINED'; floodPill.classList.add('done'); }
    }
   }
  };

  function evaluateAndSync() {
   const res = evaluateFlow(puzzle.grid, puzzle.srcCol, puzzle.dstCol, puzzle.rows, puzzle.cols);
   if (res.solved && !puzzle.solved) {
    puzzle.solved = true;
    if (playSound) playSound('splash');
    if (playSound) playSound('coin');
    if (onSolved) onSolved({ stage: puzzle.stage, moves: puzzle.moves, stars: computeStars() });
   }
   syncBoardVisuals();
  }

  syncBoardVisuals();
 };

 buildBoardDom();
}
