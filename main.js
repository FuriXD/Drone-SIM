// ============================================================
// main.js — Entry point
// ============================================================

window._grid = null;

(function () {
  'use strict';

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  let grid, drone, renderer, controls;

  function init() {
    const container = document.getElementById('viewport');

    if (!window.THREE) { showError('THREE.js failed to load.'); return; }

    const testCanvas = document.createElement('canvas');
    if (!testCanvas.getContext('webgl') && !testCanvas.getContext('experimental-webgl')) {
      showError('WebGL is not supported in this browser.'); return;
    }

    try {
      grid         = new Grid().generate();
      window._grid = grid;
      drone        = new Drone(grid.start);
      renderer     = new Renderer(container, grid, drone);
      controls     = new Controls(grid, drone, renderer, regenMap);
    } catch (e) {
      showError('Init error: ' + e.message + '\n' + e.stack);
      console.error(e);
      return;
    }

    Drone.applySpecs(CONFIG.DRONE_SPECS);
    window.addEventListener('resize', () => renderer.resize());
    requestAnimationFrame(loop);
    controls.updateDashboard();
  }

  function showError(msg) {
    const el = document.getElementById('viewport');
    if (el) el.innerHTML = `<div style="color:#ff4444;font-family:monospace;padding:30px;font-size:13px;white-space:pre-wrap;">[ERROR]\n${msg}</div>`;
  }

  function loop(timestamp) {
    if (controls) {
      controls.driveStep();    // auto-pilot stepping
      controls.driveManual();  // manual keyboard stepping
    }
    renderer.draw(timestamp);
    requestAnimationFrame(loop);
  }

  function regenMap() {
    if (controls) controls.reset();
    grid.generate();
    window._grid = grid;
    drone.updateStart(grid.start);
    drone.reset();
    renderer.grid = grid;
    renderer.rebuildScene();
    if (controls) controls.updateDashboard();
  }

})();
