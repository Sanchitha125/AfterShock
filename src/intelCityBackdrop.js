const BUILDING_PALETTES = [
  ['#6a8898', '#466173', '#9dbbc6'],
  ['#7b949c', '#506773', '#acc2c7'],
  ['#5d7d8e', '#3a576a', '#8fb1bd'],
  ['#8ea4a8', '#5e7680', '#bed0cf'],
  ['#628f9b', '#386274', '#9ec7cb'],
  ['#788d92', '#4c626b', '#a8b9bc']
];

function hash(column, row) {
  const value = Math.sin(column * 127.1 + row * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function polygon(context, points, fill, stroke = null, lineWidth = 1) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) context.lineTo(points[i][0], points[i][1]);
  context.closePath();
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth;
    context.stroke();
  }
}

function drawIsoPad(context, cx, cy, tileWidth, tileDepth, scale = 1.35, color = '#42e8ff', alpha = 0.85) {
  const hw = tileWidth * 0.5 * scale;
  const hd = tileDepth * 0.5 * scale;
  context.save();
  context.globalAlpha = alpha;
  polygon(
    context,
    [
      [cx, cy - hd],
      [cx + hw, cy],
      [cx, cy + hd],
      [cx - hw, cy]
    ],
    'rgba(28, 178, 214, 0.16)',
    color,
    1.8
  );

  context.strokeStyle = color;
  context.lineWidth = 0.85;
  context.globalAlpha = alpha * 0.42;
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    context.beginPath();
    context.moveTo(cx - hw * (1 - t), cy - hd * t);
    context.lineTo(cx + hw * t, cy + hd * (1 - t));
    context.moveTo(cx + hw * (1 - t), cy - hd * t);
    context.lineTo(cx - hw * t, cy + hd * (1 - t));
    context.stroke();
  }
  context.restore();
}

function drawWarningTriangle(context, x, y, size = 11) {
  context.save();
  context.beginPath();
  context.moveTo(x, y - size);
  context.lineTo(x + size * 0.9, y + size * 0.65);
  context.lineTo(x - size * 0.9, y + size * 0.65);
  context.closePath();
  context.fillStyle = 'rgba(22, 32, 42, 0.88)';
  context.fill();
  context.strokeStyle = '#ff7b54';
  context.lineWidth = 1.6;
  context.stroke();

  context.fillStyle = '#ffd07b';
  context.font = `700 ${Math.round(size * 0.9)}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('!', x, y + size * 0.14);
  context.restore();
}

function drawStreetGrid(context, width, height, tileWidth, tileDepth) {
  const originX = width * 0.5;
  const originY = height * 0.5;
  context.save();

  for (let lane = -14; lane <= 14; lane++) {
    for (const axis of [-1, 1]) {
      const startX = originX + lane * tileWidth * 0.5;
      const startY = originY + lane * tileDepth * 0.5;
      const major = lane % 3 === 0;
      context.beginPath();
      context.moveTo(startX - axis * 11 * tileWidth * 0.5, startY + 11 * tileDepth * 0.5);
      context.lineTo(startX + axis * 11 * tileWidth * 0.5, startY - 11 * tileDepth * 0.5);
      context.lineWidth = tileDepth * (major ? 0.28 : 0.15);
      context.strokeStyle = major ? '#2d3b43' : '#404e56';
      context.stroke();

      if (major) {
        context.beginPath();
        context.setLineDash([7, 9]);
        context.moveTo(startX - axis * 11 * tileWidth * 0.5, startY + 11 * tileDepth * 0.5);
        context.lineTo(startX + axis * 11 * tileWidth * 0.5, startY - 11 * tileDepth * 0.5);
        context.lineWidth = 1.1;
        context.strokeStyle = 'rgba(218, 224, 200, 0.55)';
        context.stroke();
        context.setLineDash([]);
      }
    }
  }
  context.restore();
}

function drawRiver(context, width, height) {
  context.save();
  context.beginPath();
  context.moveTo(width * 0.26, -height * 0.08);
  context.bezierCurveTo(width * 0.36, height * 0.16, width * 0.52, height * 0.2, width * 0.58, height * 0.38);
  context.bezierCurveTo(width * 0.66, height * 0.58, width * 0.5, height * 0.72, width * 0.61, height * 1.08);
  context.lineTo(width * 0.76, height * 1.08);
  context.bezierCurveTo(width * 0.64, height * 0.7, width * 0.8, height * 0.54, width * 0.69, height * 0.33);
  context.bezierCurveTo(width * 0.61, height * 0.14, width * 0.46, height * 0.12, width * 0.38, -height * 0.08);
  context.closePath();

  const water = context.createLinearGradient(width * 0.3, 0, width * 0.72, height);
  water.addColorStop(0, '#318499');
  water.addColorStop(0.5, '#286f83');
  water.addColorStop(1, '#1e5b6f');
  context.fillStyle = water;
  context.fill();

  context.strokeStyle = '#9ac6cb';
  context.lineWidth = 4;
  context.globalAlpha = 0.6;
  context.stroke();
  context.restore();

  // Secondary canal on far right
  context.save();
  context.beginPath();
  context.moveTo(width * 0.94, -height * 0.08);
  context.bezierCurveTo(width * 0.85, height * 0.16, width * 0.94, height * 0.35, width * 0.88, height * 0.54);
  context.bezierCurveTo(width * 0.83, height * 0.7, width * 0.95, height * 0.84, width * 0.89, height * 1.08);
  context.lineTo(width * 1.04, height * 1.08);
  context.bezierCurveTo(width * 1.09, height * 0.8, width * 0.96, height * 0.66, width * 1.02, height * 0.45);
  context.bezierCurveTo(width * 1.06, height * 0.25, width * 0.98, height * 0.12, width * 1.04, -height * 0.08);
  context.closePath();

  const canal = context.createLinearGradient(width * 0.85, 0, width, height);
  canal.addColorStop(0, '#368d9e');
  canal.addColorStop(0.5, '#297082');
  canal.addColorStop(1, '#1e5a6d');
  context.fillStyle = canal;
  context.fill();
  context.strokeStyle = '#a4cdd0';
  context.lineWidth = 3;
  context.globalAlpha = 0.55;
  context.stroke();
  context.restore();

  // Isometric road bridges across the main river
  const drawBridge = (bx, by, bw, bd) => {
    context.save();
    polygon(
      context,
      [
        [bx - bw, by - bd * 0.25],
        [bx + bw, by + bd * 0.25],
        [bx + bw * 0.92, by + bd * 0.78],
        [bx - bw * 1.08, by + bd * 0.28]
      ],
      '#394750',
      '#a8c4ca',
      1.6
    );
    context.beginPath();
    context.setLineDash([5, 6]);
    context.moveTo(bx - bw * 0.96, by);
    context.lineTo(bx + bw * 0.9, by + bd * 0.52);
    context.strokeStyle = '#dce2c8';
    context.lineWidth = 1.2;
    context.stroke();
    context.setLineDash([]);
    context.restore();
  };
  drawBridge(width * 0.59, height * 0.27, width * 0.09, height * 0.07);
  drawBridge(width * 0.65, height * 0.86, width * 0.09, height * 0.07);
}

function drawBuilding(context, building, tileWidth, tileDepth) {
  const { x, y, height, width, depth, palette, style, seed } = building;
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const topA = [x, y - height - halfDepth];
  const topB = [x + halfWidth, y - height];
  const topC = [x, y - height + halfDepth];
  const topD = [x - halfWidth, y - height];
  const baseB = [x + halfWidth, y];
  const baseC = [x, y + halfDepth];
  const baseD = [x - halfWidth, y];

  context.save();
  context.shadowColor = 'rgba(4, 15, 24, 0.36)';
  context.shadowBlur = Math.max(4, tileWidth * 0.12);
  context.shadowOffsetX = tileWidth * 0.06;
  context.shadowOffsetY = tileDepth * 0.16;
  polygon(context, [baseD, baseC, topC, topD], palette[1]);
  polygon(context, [baseC, baseB, topB, topC], palette[0]);
  context.restore();

  const leftFace = context.createLinearGradient(baseD[0], topD[1], baseC[0], y);
  leftFace.addColorStop(0, 'rgba(210, 244, 250, 0.16)');
  leftFace.addColorStop(0.55, 'rgba(98, 165, 185, 0.1)');
  leftFace.addColorStop(1, 'rgba(5, 22, 34, 0.38)');
  polygon(context, [baseD, baseC, topC, topD], leftFace);

  const rightFace = context.createLinearGradient(baseC[0], topC[1], baseB[0], y);
  rightFace.addColorStop(0, 'rgba(218, 250, 255, 0.24)');
  rightFace.addColorStop(0.42, 'rgba(128, 194, 206, 0.14)');
  rightFace.addColorStop(1, 'rgba(10, 34, 48, 0.36)');
  polygon(context, [baseC, baseB, topB, topC], rightFace);

  // Windows
  const floorCount = Math.max(2, Math.floor(height / 14));
  const windowRows = style === 'tower' || style === 'intel-campus' ? floorCount : Math.min(floorCount, 6);
  for (let floor = 0; floor < windowRows; floor++) {
    const vertical = (floor + 0.5) / windowRows;
    for (let column = 0; column < 3; column++) {
      const horizontal = (column + 0.5) / 3;
      const leftX = baseD[0] + (baseC[0] - baseD[0]) * horizontal;
      const leftTopY = topD[1] + (topC[1] - topD[1]) * horizontal;
      const leftGroundY = baseD[1] + (baseC[1] - baseD[1]) * horizontal;
      const windowHeight = Math.min(5.5, height / (windowRows * 2.2));
      const leftY = leftTopY + (leftGroundY - leftTopY) * vertical;
      const warm = (floor + column + Math.floor(seed * 9)) % 6 === 0;
      context.fillStyle = style === 'intel-campus'
        ? (warm ? '#9efaff' : '#57cce6')
        : (warm ? '#ffe199' : '#b7dce4');
      context.globalAlpha = 0.52 + hash(column, floor) * 0.34;
      context.fillRect(leftX - 2, leftY - windowHeight / 2, Math.max(2.4, width / 16), windowHeight);

      const rightX = baseC[0] + (baseB[0] - baseC[0]) * horizontal;
      const rightTopY = topC[1] + (topB[1] - topC[1]) * horizontal;
      const rightGroundY = baseC[1] + (baseB[1] - baseC[1]) * horizontal;
      const rightY = rightTopY + (rightGroundY - rightTopY) * vertical;
      context.fillRect(rightX - 2, rightY - windowHeight / 2, Math.max(2.4, width / 16), windowHeight);
    }
  }
  context.globalAlpha = 1;

  // Roof
  polygon(context, [topA, topB, topC, topD], palette[2], 'rgba(218, 240, 242, 0.45)', 1);

  if (style === 'intel-campus') {
    // Glowing cyan architectural edges on Intel tower
    context.save();
    context.strokeStyle = '#65ecff';
    context.lineWidth = 2;
    context.shadowColor = '#3ce0ff';
    context.shadowBlur = 10;
    context.beginPath();
    context.moveTo(baseD[0], baseD[1]);
    context.lineTo(topD[0], topD[1]);
    context.moveTo(baseC[0], baseC[1]);
    context.lineTo(topC[0], topC[1]);
    context.moveTo(baseB[0], baseB[1]);
    context.lineTo(topB[0], topB[1]);
    context.stroke();
    context.restore();

    // Rooftop crown & antenna mast
    polygon(
      context,
      [
        [x - 7, y - height - 11],
        [x + 7, y - height - 11],
        [x + 7, y - height - 1],
        [x - 7, y - height - 1]
      ],
      '#84bcc9',
      '#9af6ff',
      1
    );
    context.beginPath();
    context.moveTo(x, y - height - 11);
    context.lineTo(x, y - height - 34);
    context.strokeStyle = '#9cf6ff';
    context.lineWidth = 2.4;
    context.stroke();

    // Glowing "intel" header band
    context.save();
    polygon(
      context,
      [
        [x - halfWidth * 0.68, y - height * 0.92],
        [x + halfWidth * 0.68, y - height * 0.92],
        [x + halfWidth * 0.68, y - height * 0.77],
        [x - halfWidth * 0.68, y - height * 0.77]
      ],
      'rgba(14, 42, 62, 0.85)',
      '#58e3ff',
      1.2
    );
    context.shadowColor = '#4de4ff';
    context.shadowBlur = 12;
    context.fillStyle = '#d6fcff';
    context.font = `700 ${Math.max(10, Math.round(tileWidth * 0.16))}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('intel', x, y - height * 0.845);
    context.restore();
  } else if (style === 'tower') {
    polygon(
      context,
      [
        [x - 4, y - height - 9],
        [x + 4, y - height - 9],
        [x + 4, y - height - 1],
        [x - 4, y - height - 1]
      ],
      '#7ca4ae'
    );
    context.beginPath();
    context.moveTo(x, y - height - 9);
    context.lineTo(x, y - height - 20);
    context.strokeStyle = '#9ecbd2';
    context.lineWidth = 1.6;
    context.stroke();
  } else if (seed > 0.7) {
    polygon(
      context,
      [
        [x - halfWidth * 0.24, y - height - halfDepth * 0.3],
        [x + halfWidth * 0.24, y - height - halfDepth * 0.3],
        [x + halfWidth * 0.24, y - height - halfDepth * 0.05],
        [x - halfWidth * 0.24, y - height - halfDepth * 0.05]
      ],
      '#cba680'
    );
  }
}

function drawTrees(context, width, height, tileWidth, tileDepth) {
  for (let row = -9; row <= 9; row++) {
    for (let column = -10; column <= 10; column++) {
      if ((column * 3 + row * 5) % 4 !== 0) continue;
      const x = width * 0.5 + (column - row) * tileWidth * 0.5 + tileWidth * 0.42;
      const y = height * 0.5 + (column + row) * tileDepth * 0.5 + tileDepth * 0.18;
      if (x < -14 || x > width + 14 || y < -14 || y > height + 14) continue;
      const radius = 4 + hash(column, row) * 4;
      context.fillStyle = '#315246';
      context.fillRect(x - 1, y - radius * 0.2, 2, radius * 0.9);
      context.beginPath();
      context.arc(x, y - radius, radius, 0, Math.PI * 2);
      context.fillStyle = ['#4e7b63', '#5c8c6c', '#426e5c'][Math.floor(hash(row, column) * 3)];
      context.fill();
      context.beginPath();
      context.arc(x - radius * 0.25, y - radius * 1.12, radius * 0.45, 0, Math.PI * 2);
      context.fillStyle = '#8cb47d';
      context.globalAlpha = 0.65;
      context.fill();
      context.globalAlpha = 1;
    }
  }
}

function drawDrone(context, x, y) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = '#9be8ff';
  context.lineWidth = 1.6;
  context.beginPath();
  context.moveTo(-11, -4);
  context.lineTo(11, 4);
  context.moveTo(11, -4);
  context.lineTo(-11, 4);
  context.stroke();

  for (const [rx, ry] of [[-11, -4], [11, -4], [-11, 4], [11, 4]]) {
    context.beginPath();
    context.ellipse(rx, ry, 5.5, 2.2, 0, 0, Math.PI * 2);
    context.fillStyle = 'rgba(130, 240, 255, 0.35)';
    context.fill();
    context.strokeStyle = '#bdf6ff';
    context.lineWidth = 1;
    context.stroke();
  }

  context.fillStyle = '#d7fbff';
  context.fillRect(-4, -2.5, 8, 5);
  context.fillStyle = '#4be9ff';
  context.beginPath();
  context.arc(0, 2, 1.8, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

export function renderIntelCityBackdrop(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return () => {};

  const staticBuffer = document.createElement('canvas');
  const staticCtx = staticBuffer.getContext('2d', { alpha: false });
  let width = 1;
  let height = 1;
  let tileWidth = 80;
  let tileDepth = 42;
  let intelTowerPos = { x: 120, y: 300, topY: 130 };
  let targetPadPos = { x: 700, y: 340 };
  let frameId = 0;
  let observer;

  const rebuildStaticLayer = () => {
    const bounds = canvas.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    staticBuffer.width = canvas.width;
    staticBuffer.height = canvas.height;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sky = staticCtx.createLinearGradient(0, 0, width, height);
    sky.addColorStop(0, '#3a5561');
    sky.addColorStop(0.5, '#547070');
    sky.addColorStop(1, '#3b545a');
    staticCtx.fillStyle = sky;
    staticCtx.fillRect(0, 0, width, height);

    tileWidth = Math.max(60, Math.min(104, width / 7.5));
    tileDepth = tileWidth * 0.52;
    drawStreetGrid(staticCtx, width, height, tileWidth, tileDepth);

    const buildings = [];
    for (let row = -8; row <= 8; row++) {
      for (let column = -9; column <= 9; column++) {
        const x = width * 0.5 + (column - row) * tileWidth * 0.5;
        const y = height * 0.5 + (column + row) * tileDepth * 0.5;
        if (x < -tileWidth || x > width + tileWidth || y < -tileDepth * 2 || y > height + tileDepth * 2) continue;
        // Leave clear breathing space for the left Intel tower pad and right target pad
        if (Math.hypot(x - width * 0.14, y - height * 0.58) < tileWidth * 1.15) continue;
        if (Math.hypot(x - width * 0.85, y - height * 0.62) < tileWidth * 0.95) continue;

        const seed = hash(column, row);
        const style = seed > 0.84 ? 'tower' : seed > 0.56 ? 'office' : 'lowrise';
        const palette = BUILDING_PALETTES[Math.floor(hash(row + 11, column - 7) * BUILDING_PALETTES.length)];
        const heightScale = style === 'tower' ? 0.95 + seed * 0.78 : style === 'office' ? 0.52 + seed * 0.35 : 0.24 + seed * 0.24;
        buildings.push({
          x,
          y,
          height: tileWidth * heightScale,
          width: tileWidth * (0.56 + hash(column + 2, row + 4) * 0.2),
          depth: tileDepth * (0.56 + hash(row - 3, column + 6) * 0.22),
          palette,
          style,
          seed
        });
      }
    }

    const intelTower = {
      x: width * 0.14,
      y: height * 0.58,
      height: tileWidth * 2.55,
      width: tileWidth * 0.84,
      depth: tileDepth * 0.9,
      palette: ['#2e6a87', '#1c4660', '#7ec0cf'],
      style: 'intel-campus',
      seed: 0.92
    };
    intelTowerPos = {
      x: intelTower.x,
      y: intelTower.y,
      topY: intelTower.y - intelTower.height - 34
    };
    targetPadPos = {
      x: width * 0.855,
      y: height * 0.62
    };

    buildings.sort((a, b) => a.y - b.y);
    for (const b of buildings) drawBuilding(staticCtx, b, tileWidth, tileDepth);
    drawRiver(staticCtx, width, height);

    // Left Intel Tower glowing foundation pad + tower
    drawIsoPad(staticCtx, intelTower.x, intelTower.y + tileDepth * 0.22, tileWidth, tileDepth, 1.55, '#4eeaff', 0.95);
    drawBuilding(staticCtx, intelTower, tileWidth, tileDepth);

    // Right target placement grid pad
    drawIsoPad(staticCtx, targetPadPos.x, targetPadPos.y, tileWidth, tileDepth, 1.32, '#4eeaff', 0.85);
    drawTrees(staticCtx, width, height, tileWidth, tileDepth);

    // Hazard alert markers matching city resilience theme
    drawWarningTriangle(staticCtx, width * 0.17, height * 0.73, 10);
    drawWarningTriangle(staticCtx, width * 0.21, height * 0.71, 10);
    drawWarningTriangle(staticCtx, width * 0.80, height * 0.58, 10);

    const vignette = staticCtx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      height * 0.18,
      width * 0.5,
      height * 0.48,
      Math.max(width, height) * 0.72
    );
    vignette.addColorStop(0, 'rgba(4, 18, 28, 0.05)');
    vignette.addColorStop(1, 'rgba(4, 18, 28, 0.42)');
    staticCtx.fillStyle = vignette;
    staticCtx.fillRect(0, 0, width, height);
  };

  const drawFrame = (now) => {
    const t = now * 0.001;
    const dpr = canvas.width / Math.max(1, width);
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(staticBuffer, 0, 0);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Animated water shimmer lines
    context.save();
    for (let i = 0; i < 24; i++) {
      const progress = i / 23;
      const y = progress * height;
      const sway = Math.sin(t * 1.4 + i * 0.7) * 5;
      const x = width * (0.48 + Math.sin(progress * 7.8) * 0.075) + sway;
      const len = 9 + (i % 4) * 5;
      context.beginPath();
      context.moveTo(x - len, y);
      context.quadraticCurveTo(x, y - 2, x + len, y + 1);
      context.strokeStyle = i % 2 ? 'rgba(176, 240, 244, 0.36)' : 'rgba(220, 248, 238, 0.24)';
      context.lineWidth = 1.4;
      context.stroke();
    }
    context.restore();

    // Animated cyan radio arcs from Intel Tower antenna
    context.save();
    for (let wave = 0; wave < 3; wave++) {
      const phase = (t * 0.8 + wave * 0.33) % 1;
      const radius = 8 + phase * 26;
      context.beginPath();
      context.arc(intelTowerPos.x, intelTowerPos.topY, radius, -Math.PI * 0.85, -Math.PI * 0.15);
      context.strokeStyle = `rgba(98, 244, 255, ${(1 - phase) * 0.85})`;
      context.lineWidth = 2;
      context.stroke();
    }
    context.restore();

    // Pulsing hologram border on right target placement pad
    const padPulse = 0.55 + Math.sin(t * 2.6) * 0.3;
    drawIsoPad(context, targetPadPos.x, targetPadPos.y, tileWidth, tileDepth, 1.38 + Math.sin(t * 2.6) * 0.04, '#6cf2ff', padPulse);

    // Hovering drone on the right skyline
    drawDrone(context, width * 0.825 + Math.sin(t * 1.1) * 8, height * 0.31 + Math.cos(t * 2.2) * 4);

    context.restore();
    frameId = requestAnimationFrame(drawFrame);
  };

  rebuildStaticLayer();
  frameId = requestAnimationFrame(drawFrame);

  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(rebuildStaticLayer);
    observer.observe(canvas);
  } else {
    window.addEventListener('resize', rebuildStaticLayer);
  }

  return () => {
    cancelAnimationFrame(frameId);
    observer?.disconnect();
    window.removeEventListener('resize', rebuildStaticLayer);
  };
}
