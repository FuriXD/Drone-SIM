// ============================================================
// drone.js — State machine + physics (auto & manual modes)
// ============================================================

class Drone {
  constructor(start) {
    this.startPos       = { ...start };
    this.position       = { ...start };
    this.battery        = 100;
    this.status         = STATUS.IDLE;
    this.mode           = 'AUTO';              // 'AUTO' | 'MANUAL'
    this.altitude       = CONFIG.DRONE_FLY_HEIGHT; // real-time altitude (manual mode)
    this.path           = [];
    this.fullPath       = [];
    this.trail          = [];
    this.stepsCompleted = 0;
    this.inThreatZone   = false;
    this.threatWarning  = false;
    this.missionTime    = 0;
    this._missionTimer  = null;
  }

  // ── Specs ────────────────────────────────────────────────────

  static computeSpecs(specs) {
    const { battery_mah, voltage, motor_power, speed_ms, cell_size_m, payload_kg } = specs;
    const effectivePower = motor_power * (1 + payload_kg * 0.15);
    const energyWh       = (battery_mah * voltage) / 1000;
    const flightTimeMin  = (energyWh / effectivePower) * 60;
    const flightTimeSec  = flightTimeMin * 60;
    const maxRangeM      = speed_ms * flightTimeSec;
    const maxSteps       = Math.max(1, Math.floor(maxRangeM / cell_size_m));
    const drainPerStep   = 100 / maxSteps;
    const stepDurMs      = Math.max(60, Math.round((cell_size_m / speed_ms) * 1000));
    return { effectivePower, energyWh, flightTimeMin, flightTimeSec, maxRangeM, maxSteps, drainPerStep, stepDurMs };
  }

  static applySpecs(specs) {
    const result = Drone.computeSpecs(specs);
    CONFIG.BATTERY_DRAIN_NORMAL = result.drainPerStep;
    CONFIG.BATTERY_DRAIN_THREAT = result.drainPerStep * 3;
    CONFIG.MOVE_INTERVAL_MS     = result.stepDurMs;
    return result;
  }

  // ── Auto-pilot ───────────────────────────────────────────────

  loadPath(path) {
    this.path     = path.slice(1).map(p => ({ ...p }));
    this.fullPath = path.map(p => ({ ...p }));
    this.status   = STATUS.NAVIGATING;
    this._startTimer();
  }

  step() {
    if (this.status !== STATUS.NAVIGATING) return false;
    if (this.path.length === 0)            return false;
    this._advancePosition(this.path.shift());
    return true;
  }

  // ── Manual control ───────────────────────────────────────────
  // Returns: true (moved) | 'blocked' (obstacle collision) | false (can't move)

  manualStep(dx, dy) {
    if (this.status === STATUS.REACHED || this.status === STATUS.FAILED) return false;

    const nx = this.position.x + dx;
    const ny = this.position.y + dy;

    // Map boundary — always impassable
    if (nx < 0 || ny < 0 || nx >= CONFIG.GRID_COLS || ny >= CONFIG.GRID_ROWS) return false;

    // ── Obstacle collision (solid in manual mode) ──────────────
    // The drone must have raised its altitude above the obstacle height +
    // clearance. Otherwise the obstacle is a solid wall.
    if (window._grid) {
      const cellType = window._grid.get(nx, ny);
      if (cellType === CONFIG.CELL.OBSTACLE) {
        const obsH         = window._grid.getObstacleHeight(nx, ny);
        const minAltNeeded = obsH + CONFIG.OBSTACLE_FLY_CLEARANCE;
        if (this.altitude < minAltNeeded) {
          return 'blocked';   // solid wall — user must press Q to ascend
        }
      }
    }

    if (this.status === STATUS.IDLE) this._startTimer();
    this._advancePosition({ x: nx, y: ny });
    return true;
  }

  // Adjust altitude (manual mode only) — clamped to [MIN_ALT, MAX_ALT]
  adjustAltitude(delta) {
    this.altitude = Math.max(
      CONFIG.DRONE_MIN_ALT,
      Math.min(CONFIG.DRONE_MAX_ALT, this.altitude + delta)
    );
  }

  // ── Shared movement core ─────────────────────────────────────

  _advancePosition(newPos) {
    this.trail.push({ ...this.position });
    if (this.trail.length > CONFIG.TRAIL_LENGTH) this.trail.shift();

    this.position = { ...newPos };
    this.stepsCompleted++;

    const cellType = window._grid ? window._grid.get(newPos.x, newPos.y) : CONFIG.CELL.EMPTY;
    const inThreat = cellType === CONFIG.CELL.THREAT;
    this.inThreatZone = inThreat;
    if (inThreat) { this.threatWarning = true; setTimeout(() => { this.threatWarning = false; }, 600); }

    this.battery = Math.max(0,
      this.battery - (inThreat ? CONFIG.BATTERY_DRAIN_THREAT : CONFIG.BATTERY_DRAIN_NORMAL)
    );

    if (this.battery <= 0) { this.status = STATUS.FAILED; this._stopTimer(); return; }

    const tgt = window._grid ? window._grid.target : null;
    if (tgt && newPos.x === tgt.x && newPos.y === tgt.y) {
      this.status = STATUS.REACHED; this._stopTimer(); return;
    }

    if (this.mode === 'AUTO' && this.path.length === 0) {
      this.status = STATUS.REACHED; this._stopTimer();
    } else {
      this.status = STATUS.NAVIGATING;
    }
  }

  // ── Reset ────────────────────────────────────────────────────

  reset() {
    this._stopTimer();
    this.position       = { ...this.startPos };
    this.battery        = 100;
    this.status         = STATUS.IDLE;
    this.mode           = 'AUTO';
    this.altitude       = CONFIG.DRONE_FLY_HEIGHT;
    this.path           = [];
    this.fullPath       = [];
    this.trail          = [];
    this.stepsCompleted = 0;
    this.inThreatZone   = false;
    this.threatWarning  = false;
    this.missionTime    = 0;
  }

  updateStart(pos) { this.startPos = { ...pos }; this.position = { ...pos }; }

  _startTimer() { this._stopTimer(); this._missionTimer = setInterval(() => { this.missionTime++; }, 1000); }
  _stopTimer()  { if (this._missionTimer) { clearInterval(this._missionTimer); this._missionTimer = null; } }

  get isNavigating() { return this.status === STATUS.NAVIGATING; }
  get isIdle()       { return this.status === STATUS.IDLE; }
  get isDone()       { return this.status === STATUS.REACHED || this.status === STATUS.FAILED; }
  get batteryClass() { return this.battery > 60 ? 'high' : this.battery > 30 ? 'mid' : 'low'; }
  get formattedTime() {
    const m = String(Math.floor(this.missionTime / 60)).padStart(2, '0');
    const s = String(this.missionTime % 60).padStart(2, '0');
    return `${m}:${s}`;
  }
}
