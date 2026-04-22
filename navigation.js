// ============================================================
// navigation.js — A* with threat-cost weighting + obstacle flyover
// ============================================================

class AStar {
  /**
   * Find optimal path from start to goal.
   *
   * Cell costs:
   *   EMPTY    → 1        (normal ground travel)
   *   SAFE     → 0.5      (preferred corridor)
   *   THREAT   → 9        (strongly avoided, drone re-routes around)
   *   OBSTACLE → 3.5      (flyable at altitude — drone ascends over them)
   *   TARGET   → 1
   *
   * No cell is completely impassable; the drone can fly over anything.
   * The algorithm finds the lowest-cost route, which may include crossing
   * obstacle clusters at altitude if it results in a shorter total path.
   *
   * Returns ordered [{x, y}] array, or null if goal is unreachable.
   */
  static findPath(grid, start, goal) {
    const { GRID_COLS, GRID_ROWS, CELL } = CONFIG;
    const key = (x, y) => `${x},${y}`;

    const cellCost = (x, y) => {
      switch (grid.get(x, y)) {
        case CELL.OBSTACLE: return CONFIG.COST_FLY_OVER;  // ascend over
        case CELL.SAFE:     return CONFIG.COST_SAFE;
        case CELL.THREAT:   return CONFIG.COST_THREAT;
        case CELL.TARGET:   return CONFIG.COST_TARGET;
        case CELL.START:    return CONFIG.COST_EMPTY;
        default:            return CONFIG.COST_EMPTY;
      }
    };

    const heuristic = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);

    const openList  = [];
    const openSet   = new Set();
    const closedSet = new Set();
    const gScore    = {};
    const fScore    = {};
    const cameFrom  = {};

    const startKey = key(start.x, start.y);
    gScore[startKey] = 0;
    fScore[startKey] = heuristic(start.x, start.y);
    openList.push({ x: start.x, y: start.y, f: fScore[startKey] });
    openSet.add(startKey);

    const DIRS = [
      { dx: 0,  dy: -1 },
      { dx: 0,  dy:  1 },
      { dx: -1, dy:  0 },
      { dx:  1, dy:  0 },
    ];

    while (openList.length > 0) {
      openList.sort((a, b) => a.f - b.f);
      const current    = openList.shift();
      const currentKey = key(current.x, current.y);
      openSet.delete(currentKey);

      if (current.x === goal.x && current.y === goal.y) {
        return AStar._reconstruct(cameFrom, current, key);
      }

      closedSet.add(currentKey);

      for (const { dx, dy } of DIRS) {
        const nx = current.x + dx;
        const ny = current.y + dy;

        // Only map boundaries are impassable
        if (nx < 0 || ny < 0 || nx >= GRID_COLS || ny >= GRID_ROWS) continue;

        const neighborKey = key(nx, ny);
        if (closedSet.has(neighborKey)) continue;

        const tentativeG = (gScore[currentKey] ?? Infinity) + cellCost(nx, ny);

        if (tentativeG < (gScore[neighborKey] ?? Infinity)) {
          cameFrom[neighborKey]  = { x: current.x, y: current.y };
          gScore[neighborKey]    = tentativeG;
          fScore[neighborKey]    = tentativeG + heuristic(nx, ny);

          if (!openSet.has(neighborKey)) {
            openList.push({ x: nx, y: ny, f: fScore[neighborKey] });
            openSet.add(neighborKey);
          }
        }
      }
    }

    return null;
  }

  static _reconstruct(cameFrom, current, keyFn) {
    const path = [];
    let node = current;
    while (node) {
      path.unshift({ x: node.x, y: node.y });
      node = cameFrom[keyFn(node.x, node.y)] || null;
    }
    return path.length > 1 ? path : null;
  }
}
