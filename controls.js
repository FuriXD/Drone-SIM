// ============================================================
// controls.js — UI wiring; auto + manual control modes
// ============================================================

const MANUAL_STEP_MS = 150;  // ms between steps while holding a key

class Controls {
  constructor(grid, drone, renderer, onRegen) {
    this.grid     = grid;
    this.drone    = drone;
    this.renderer = renderer;
    this.onRegen  = onRegen;

    // Auto-pilot state
    this._stepping        = false;
    this._lastStepTime    = 0;
    this._selectingTarget = false;

    // Manual control state
    this._manualMode    = false;
    this._keysHeld      = {};
    this._lastManualStep = 0;

    this._bindButtons();
    this._bindCanvas();
    this._bindKeyboard();
    this._bindSpecsPanel();
    this._updateSpecDisplay();
    this.updateDashboard();
  }

  // ── Auto-pilot step driver (called every rAF from main.js) ───

  driveStep() {
    if (this._manualMode) return;
    if (!this._stepping || !this.drone.isNavigating) {
      this._stepping = false;
      return;
    }
    const elapsed = performance.now() - this._lastStepTime;
    if (elapsed >= CONFIG.MOVE_INTERVAL_MS) {
      this._lastStepTime += CONFIG.MOVE_INTERVAL_MS;
      this.drone.step();
      this.renderer.onDroneStep();
      this.updateDashboard();
      if (this.drone.isDone) {
        this._stepping = false;
        this._log(this.drone.status === STATUS.REACHED
          ? 'Target reached. Mission complete.'
          : 'Battery depleted. Mission failed.');
      }
      if (this.drone.inThreatZone) this._log('Threat zone entered.');
    }
  }

  // ── Manual step driver (called every rAF from main.js) ───────

  driveManual() {
    if (!this._manualMode) return;
    if (this.drone.isDone) return;

    // Update HUD key highlights every frame
    this._updateKeyHUD();

    const now = performance.now();
    if (now - this._lastManualStep < MANUAL_STEP_MS) return;

    let dx = 0, dy = 0;
    if (this._keysHeld['ArrowUp']    || this._keysHeld['KeyW']) dy = -1;
    if (this._keysHeld['ArrowDown']  || this._keysHeld['KeyS']) dy =  1;
    if (this._keysHeld['ArrowLeft']  || this._keysHeld['KeyA']) dx = -1;
    if (this._keysHeld['ArrowRight'] || this._keysHeld['KeyD']) dx =  1;

    if (dx === 0 && dy === 0) return;

    const moved = this.drone.manualStep(dx, dy);
    if (moved) {
      this._lastManualStep = now;
      this.renderer.onDroneStep();
      this.updateDashboard();

      if (this.drone.inThreatZone) this._log('Threat zone entered.');
      if (this.drone.isDone) {
        this._log(this.drone.status === STATUS.REACHED
          ? 'Target reached.'
          : 'Battery depleted. Mission failed.');
      }
    }
  }

  // ── Keyboard bindings ────────────────────────────────────────

  _bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      this._keysHeld[e.code] = true;
      // Prevent page scrolling on arrow keys when in manual mode
      if (this._manualMode &&
          ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      // Escape exits manual mode
      if (e.code === 'Escape' && this._manualMode) {
        this.toggleManualMode();
      }
    });
    document.addEventListener('keyup', (e) => {
      this._keysHeld[e.code] = false;
      this._updateKeyHUD();
    });
  }

  // ── Button bindings ──────────────────────────────────────────

  _bindButtons() {
    document.getElementById('btn-start').addEventListener('click',  () => this.startMission());
    document.getElementById('btn-reset').addEventListener('click',  () => this.reset());
    document.getElementById('btn-regen').addEventListener('click',  () => this.onRegen());
    document.getElementById('btn-path').addEventListener('click',   () => this.togglePath());
    document.getElementById('btn-target').addEventListener('click', () => this.enterTargetSelect());
    document.getElementById('btn-manual').addEventListener('click', () => this.toggleManualMode());
    document.getElementById('btn-apply-specs').addEventListener('click', () => this._applySpecs());
  }

  _bindCanvas() {
    this.renderer.container.addEventListener('click', (e) => {
      if (!this._selectingTarget) return;
      const cell = this.renderer.cellFromPixel(e.clientX, e.clientY);
      if (!cell) return;
      const ok = this.grid.setTarget(cell.x, cell.y);
      if (ok) {
        this._selectingTarget = false;
        this.renderer.controls.enabled = true;
        this.renderer.container.classList.remove('crosshair');
        this._setBtn('btn-target', false, 'SET TARGET');
        this.renderer.rebuildScene();
        this.drone.reset();
        this.drone.updateStart(this.grid.start);
        this._log(`Target set: (${cell.x}, ${cell.y})`);
        this.updateDashboard();
      }
    });
  }

  // ── Manual mode toggle ───────────────────────────────────────

  toggleManualMode() {
    this._manualMode = !this._manualMode;
    this._stepping   = false;  // always stop auto-pilot when toggling

    const btn  = document.getElementById('btn-manual');
    const hud  = document.getElementById('manual-hud');
    const vp   = document.querySelector('.viewport-col');

    if (this._manualMode) {
      // Enter manual mode
      this.drone.mode   = 'MANUAL';
      this.drone.status = STATUS.IDLE;
      this.drone.path   = [];
      this.drone.fullPath = [];
      if (btn) { btn.textContent = 'AUTO MODE'; btn.classList.add('active'); }
      if (hud) hud.classList.add('active');
      if (vp)  vp.classList.add('manual-active');
      this._log('Manual control activated. Use WASD or arrow keys.');
    } else {
      // Return to auto mode
      this.drone.mode   = 'AUTO';
      this.drone.status = STATUS.IDLE;
      if (btn) { btn.textContent = 'MANUAL CONTROL'; btn.classList.remove('active'); }
      if (hud) hud.classList.remove('active');
      if (vp)  vp.classList.remove('manual-active');
      this._keysHeld = {};
      this._updateKeyHUD();
      this._log('Autonomous mode restored.');
    }
    this.updateDashboard();
  }

  _updateKeyHUD() {
    const map = {
      'key-w': ['KeyW', 'ArrowUp'],
      'key-a': ['KeyA', 'ArrowLeft'],
      'key-s': ['KeyS', 'ArrowDown'],
      'key-d': ['KeyD', 'ArrowRight'],
    };
    Object.entries(map).forEach(([id, codes]) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('pressed', codes.some(c => this._keysHeld[c]));
    });
  }

  // ── Specs panel ──────────────────────────────────────────────

  _bindSpecsPanel() {
    [['spec-mah','val-mah'],['spec-power','val-power'],
     ['spec-speed','val-speed'],['spec-payload','val-payload']]
      .forEach(([id, vid]) => {
        document.getElementById(id).addEventListener('input', () => {
          document.getElementById(vid).textContent = document.getElementById(id).value;
          this._updateSpecDisplay();
        });
      });
    document.getElementById('spec-voltage').addEventListener('change', () => this._updateSpecDisplay());
    document.getElementById('spec-cellsize').addEventListener('input',  () => this._updateSpecDisplay());
  }

  _readSpecs() {
    return {
      battery_mah: parseFloat(document.getElementById('spec-mah').value),
      voltage:     parseFloat(document.getElementById('spec-voltage').value),
      motor_power: parseFloat(document.getElementById('spec-power').value),
      speed_ms:    parseFloat(document.getElementById('spec-speed').value),
      cell_size_m: parseFloat(document.getElementById('spec-cellsize').value) || 10,
      payload_kg:  parseFloat(document.getElementById('spec-payload').value),
    };
  }

  _updateSpecDisplay() {
    const specs  = this._readSpecs();
    const result = Drone.computeSpecs(specs);
    document.getElementById('val-mah').textContent     = specs.battery_mah;
    document.getElementById('val-power').textContent   = specs.motor_power;
    document.getElementById('val-speed').textContent   = specs.speed_ms;
    document.getElementById('val-payload').textContent = specs.payload_kg;
    this._setText('comp-energy',    result.energyWh.toFixed(1) + ' Wh');
    this._setText('comp-eff-power', result.effectivePower.toFixed(0) + ' W');
    this._setText('comp-flight',    result.flightTimeMin.toFixed(1) + ' min');
    this._setText('comp-range',
      result.maxRangeM >= 1000 ? (result.maxRangeM/1000).toFixed(2)+' km' : result.maxRangeM.toFixed(0)+' m');
    this._setText('comp-maxsteps', result.maxSteps);
    this._setText('comp-step-dur', result.stepDurMs + ' ms');
    this._setText('comp-drain',    result.drainPerStep.toFixed(3) + '%');
  }

  _applySpecs() {
    const specs  = this._readSpecs();
    Drone.applySpecs(specs);
    if (this._stepping) this._lastStepTime = performance.now();
    this._log(`Config applied — ${specs.battery_mah}mAh ${specs.voltage}V`);
    const btn = document.getElementById('btn-apply-specs');
    btn.textContent = 'CONFIGURATION APPLIED';
    setTimeout(() => { btn.textContent = 'APPLY CONFIGURATION'; }, 1400);
  }

  // ── Mission ──────────────────────────────────────────────────

  startMission() {
    if (this.drone.isNavigating && !this._manualMode) return;
    if (!this.grid.target) { this._log('Set a target first.'); return; }

    // Auto-mission always exits manual mode
    if (this._manualMode) this.toggleManualMode();

    this.drone.reset();
    this.drone.updateStart(this.grid.start);
    this._updateStatus(STATUS.CALCULATING);
    this._log('Computing A* path...');

    setTimeout(() => {
      const path = AStar.findPath(this.grid, this.grid.start, this.grid.target);
      if (!path) {
        this.drone.status = STATUS.NO_PATH;
        this._log('No viable path found. Regen the map.');
        this.updateDashboard();
        return;
      }
      this._log(`Path: ${path.length - 1} steps`);
      this.drone.loadPath(path);
      this.renderer.onDroneStep();
      this.updateDashboard();
      this._lastStepTime = performance.now();
      this._stepping     = true;
    }, 80);
  }

  reset() {
    this._stepping = false;
    // Exit manual mode on reset
    if (this._manualMode) {
      this._manualMode = false;
      this._keysHeld   = {};
      this._updateKeyHUD();
      const btn = document.getElementById('btn-manual');
      if (btn) { btn.textContent = 'MANUAL CONTROL'; btn.classList.remove('active'); }
      const hud = document.getElementById('manual-hud');
      if (hud) hud.classList.remove('active');
      const vp = document.querySelector('.viewport-col');
      if (vp) vp.classList.remove('manual-active');
    }
    this.drone.reset();
    this.drone.updateStart(this.grid.start);
    this.renderer.rebuildScene();
    this._log('Simulation reset.');
    this.updateDashboard();
  }

  togglePath() {
    this.renderer.showPath = !this.renderer.showPath;
    const on = this.renderer.showPath;
    document.getElementById('btn-path').textContent = on ? 'HIDE PATH' : 'SHOW PATH';
    document.getElementById('btn-path').classList.toggle('active', on);
    if (!on && this.renderer.pathLine) { this.renderer.scene.remove(this.renderer.pathLine); this.renderer.pathLine = null; }
    if (on) this.renderer._refreshPath();
  }

  enterTargetSelect() {
    this._selectingTarget = true;
    this.renderer.controls.enabled = false;
    this.renderer.container.classList.add('crosshair');
    this._setBtn('btn-target', true, 'CLICK MAP...');
    this._log('Click on the 3D map to place target.');
  }

  // ── Dashboard ────────────────────────────────────────────────

  updateDashboard() {
    const d        = this.drone;
    const cellSize = parseFloat(document.getElementById('spec-cellsize').value) || 10;

    this._setText('stat-pos',    `(${d.position.x}, ${d.position.y})`);
    this._setText('stat-target',
      this.grid.target ? `(${this.grid.target.x}, ${this.grid.target.y})` : '— not set —');
    this._setText('stat-steps', d.stepsCompleted);
    this._setText('stat-time',  d.formattedTime);

    const distM = d.stepsCompleted * cellSize;
    this._setText('stat-dist',
      distM >= 1000 ? (distM/1000).toFixed(2)+' km' : distM.toFixed(0)+' m');

    const remM = d.path.length * cellSize;
    this._setText('stat-remaining',
      d.path.length > 0
        ? (remM >= 1000 ? (remM/1000).toFixed(2)+' km' : remM.toFixed(0)+' m')
        : '—');

    const totalM = (d.fullPath.length > 1 ? d.fullPath.length - 1 : 0) * cellSize;
    this._setText('stat-total-path',
      totalM > 0
        ? (totalM >= 1000 ? (totalM/1000).toFixed(2)+' km' : totalM.toFixed(0)+' m')
        : '—');

    // Control mode badge
    const modeBadge = document.getElementById('mode-badge');
    if (modeBadge) {
      modeBadge.textContent = this._manualMode ? 'MANUAL' : 'AUTO';
      modeBadge.className   = 'mode-badge ' + (this._manualMode ? 'manual' : 'auto');
    }

    // Battery
    const pct = Math.round(d.battery);
    const bar = document.getElementById('battery-fill');
    if (bar) { bar.style.width = `${pct}%`; bar.className = `battery-fill ${d.batteryClass}`; }
    this._setText('battery-label', `${pct}%`);

    this._updateStatus(d.status);

    const t = document.getElementById('threat-indicator');
    if (t) {
      t.classList.toggle('threat-active', d.inThreatZone);
      t.textContent = d.inThreatZone ? 'THREAT DETECTED' : 'SECTOR CLEAR';
    }

    const startBtn = document.getElementById('btn-start');
    if (startBtn) {
      startBtn.disabled    = d.isNavigating && !this._manualMode;
      startBtn.textContent = (d.isNavigating && !this._manualMode) ? 'NAVIGATING...' : 'START MISSION';
    }
  }

  _updateStatus(status) {
    const el = document.getElementById('status-badge');
    if (!el) return;
    el.textContent = this._manualMode ? 'MANUAL' : status;
    el.className   = 'status-badge';
    if (this._manualMode) { el.classList.add('manual-mode'); return; }
    const cls = {
      [STATUS.NAVIGATING]:  'navigating',
      [STATUS.REACHED]:     'success',
      [STATUS.FAILED]:      'failed',
      [STATUS.NO_PATH]:     'failed',
      [STATUS.CALCULATING]: 'calculating',
    };
    el.classList.add(cls[status] || 'idle');
  }

  // ── Utilities ────────────────────────────────────────────────

  _setText(id, val)   { const el = document.getElementById(id); if (el) el.textContent = val; }

  _setBtn(id, active, label) {
    const b = document.getElementById(id); if (!b) return;
    b.textContent = label;
    b.classList.toggle('active', active);
  }

  _log(msg) {
    const log = document.getElementById('event-log'); if (!log) return;
    const ts   = new Date().toLocaleTimeString('en-GB', { hour12: false });
    const line = document.createElement('div');
    line.className   = 'log-entry';
    line.textContent = `[${ts}] ${msg}`;
    log.prepend(line);
    while (log.children.length > 14) log.removeChild(log.lastChild);
  }
}
