# AFTERSHOCK — City Resilience Simulator

A playable browser-based 3D city-builder and disaster resilience simulator for Game for Good 2026 (PS01: Rebuild India — Intelligent Cities).

## Run on Intel Windows

**Requirements:** Intel-powered Windows 10/11 PC, Node.js 20+ and Chrome or Edge. A Core Ultra AI PC is preferred for the optional WebNN/NPU inference path; the game also runs on Intel PCs without an NPU.

1. Install Node.js LTS from https://nodejs.org/.
2. Open this folder in VS Code.
3. Open Terminal and run:

   ```bash
   npm install
   npm run dev
   ```
4. Open the local URL Vite prints (normally `http://localhost:5173`).

For a production build:

```bash
npm run build
npm run preview
```

The `dist/` directory can be deployed to GitHub Pages, Netlify, Vercel or another static host. For GitHub Pages, configure the repository's Pages workflow to publish `dist/`.

## Controls & gameplay

- Click **Enter the Simulation**, enter a commander and city name, then found the city.
- Choose a building from CITY / INFRA / DEFENCE, then click an empty land tile.
- Use the pipe puzzle to connect the source to the elevated tank. Rotate each pipe segment by clicking it.
- Trigger Monsoon, Earthquake and Tsunami from Disaster Lab to stress-test the city.
- Use Resilience AI to see local recommendations. Advance 30 days to collect simulated city revenue.
- Save City stores the current build in browser local storage on that device.
- Drag to orbit, scroll or use +/- to zoom, and use the reset-view control to restore the camera.

## What is simulated

The city is procedurally generated with Three.js primitives. Building placement, costs, water puzzle state, service coverage, resilience scoring, disaster mitigation, local save/load and the AI recommendation loop are implemented in JavaScript. Disaster outcomes are a game simulation, not an engineering-grade flood, seismic or tsunami model.

## Intel / on-device AI note

The game runs its simulation and AI advisor locally in the browser; no city data is uploaded. The advisor uses a deterministic local decision engine to rank missing services and infrastructure. It attempts to initialize the WebNN NPU backend when the browser exposes `navigator.ml` and the NPU driver/runtime supports the graph; otherwise it falls back to the local CPU path. The HUD reports the backend actually selected. NPU availability is hardware-, driver-, Windows- and browser-dependent; do not present the NPU path as active unless the HUD says **WEBNN NPU**.

For an Intel AI PC demo, use a supported Windows 11 build, update Intel NPU drivers, and use a Chromium browser build with WebNN NPU support enabled. Verify the active backend and capture the HUD in your demo video. WebNN remains experimental and browser support can vary.

## Project structure

```text
aftershock-game/
├── index.html
├── package.json
├── README.md
└── src/
    ├── main.js       # Three.js world, gameplay, AI, disasters
    └── style.css     # game UI and responsive layout
```

## Customization

- Add or tune buildings in the `tools` object and `makeBuilding()` in `src/main.js`.
- Tune disaster balancing in `disaster()` and `getStats()`.
- Adjust map size with `GRID`, tile spacing with `TILE`, and coastline in `createWorld()`.
- Edit colors and interface styling in `src/style.css`.

## Attribution / dependencies

- Three.js for 3D rendering and OrbitControls.
- Vite for local development and production bundling.
- Google Fonts (Manrope and DM Mono) are optional; system sans-serif fallbacks are provided.
