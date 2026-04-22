// ============================================================
// grid.js — Grid state, procedural generation, obstacle heights
// ============================================================

class Grid {
  constructor() {
    this.cols           = CONFIG.GRID_COLS;
    this.rows           = CONFIG.GRID_ROWS;
    this.cells          = [];
    this.obstacleHeights= [];   // pre-computed so renderer + pathfinder share same heights
    this.start          = { x: 1, y: 1 };
    this.target         = null;
  }

  generate() {
    const { CELL, OBSTACLE_COUNT, THREAT_ZONE_COUNT, THREAT_ZONE_RADIUS, SAFE_ZONE_COUNT } = CONFIG;

    this.cells           = Array.from({ length: this.rows }, () => new Array(this.cols).fill(CELL.EMPTY));
    this.obstacleHeights = Array.from({ length: this.rows }, () => new Array(this.cols).fill(0));

    this.start  = { x: 1, y: 1 };
    this.target = { x: this.cols - 2, y: this.rows - 2 };

    this.cells[this.start.y][this.start.x]   = CELL.START;
    this.cells[this.target.y][this.target.x] = CELL.TARGET;

    // Random obstacles with pre-computed heights
    let placed = 0, attempts = 0;
    while (placed < OBSTACLE_COUNT && attempts < 10000) {
      attempts++;
      const x = Math.floor(Math.random() * (this.cols - 2)) + 1;
      const y = Math.floor(Math.random() * (this.rows - 2)) + 1;
      if (this._isSafeToPlace(x, y)) {
        const h = 1.4 + Math.random() * 1.2;  // varied heights 1.4–2.6
        this.cells[y][x]           = CELL.OBSTACLE;
        this.obstacleHeights[y][x] = h;
        placed++;
      }
    }

    // Threat zone blobs
    for (let t = 0; t < THREAT_ZONE_COUNT; t++) {
      const cx = Math.floor(Math.random() * (this.cols - 6)) + 3;
      const cy = Math.floor(Math.random() * (this.rows - 6)) + 3;
      for (let dy = -THREAT_ZONE_RADIUS; dy <= THREAT_ZONE_RADIUS; dy++) {
        for (let dx = -THREAT_ZONE_RADIUS; dx <= THREAT_ZONE_RADIUS; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (this._inBounds(nx, ny) && this._isSafeToPlace(nx, ny)) {
            this.cells[ny][nx] = CELL.THREAT;
          }
        }
      }
    }

    // Safe zone blobs
    for (let s = 0; s < SAFE_ZONE_COUNT; s++) {
      const cx = Math.floor(Math.random() * (this.cols - 6)) + 3;
      const cy = Math.floor(Math.random() * (this.rows - 6)) + 3;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (this._inBounds(nx, ny) && this.cells[ny][nx] === CELL.EMPTY) {
            this.cells[ny][nx] = CELL.SAFE;
          }
        }
      }
    }

    // Restore start + target (may have been overwritten during blob gen)
    this.cells[this.start.y][this.start.x]   = CELL.START;
    this.cells[this.target.y][this.target.x] = CELL.TARGET;

    return this;
  }

  // ── Cell access ─────────────────────────────────────────────

  get(x, y) {
    if (!this._inBounds(x, y)) return CONFIG.CELL.OBSTACLE;
    return this.cells[y][x];
  }

  set(x, y, type) {
    if (this._inBounds(x, y)) this.cells[y][x] = type;
  }

  /** Height of obstacle at (x,y) — 0 if not an obstacle */
  getObstacleHeight(x, y) {
    if (!this._inBounds(x, y) || !this.obstacleHeights[y]) return 0;
    return this.obstacleHeights[y][x] || 0;
  }

  // All cells are technically walkable now (drone can fly over obstacles)
  // The A* cost function penalises obstacle cells rather than banning them.
  isWalkable(x, y) {
    return this._inBounds(x, y);  // only map boundary is impassable
  }

  setTarget(x, y) {
    const { CELL } = CONFIG;
    const type = this.get(x, y);
    if (type === CELL.START) return false;
    if (this.target) {
      const old = this.get(this.target.x, this.target.y);
      if (old === CELL.TARGET) this.set(this.target.x, this.target.y, CELL.EMPTY);
    }
    this.target = { x, y };
    this.set(x, y, CELL.TARGET);
    return true;
  }

  // ── Private helpers ──────────────────────────────────────────

  _inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }

  _isSafeToPlace(x, y) {
    const { CELL } = CONFIG;
    if (this.cells[y][x] !== CELL.EMPTY) return false;
    const tsStart  = Math.abs(x - this.start.x)  < 3 && Math.abs(y - this.start.y)  < 3;
    const tsTarget = Math.abs(x - this.target.x) < 3 && Math.abs(y - this.target.y) < 3;
    return !tsStart && !tsTarget;
  }
}
