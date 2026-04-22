// ============================================================
// config.js — All simulation constants
// ============================================================

const CONFIG = {
  GRID_COLS: 30,
  GRID_ROWS: 25,

  CELL: {
    EMPTY:    0,
    OBSTACLE: 1,
    THREAT:   2,
    TARGET:   3,
    SAFE:     4,
    START:    5,
  },

  OBSTACLE_COUNT:     85,
  THREAT_ZONE_COUNT:  5,
  THREAT_ZONE_RADIUS: 2,
  SAFE_ZONE_COUNT:    3,

  // A* costs — obstacles are now FLYABLE (not impassable)
  COST_EMPTY:    1,
  COST_SAFE:     0.5,
  COST_THREAT:   9,
  COST_TARGET:   1,
  COST_FLY_OVER: 3.5,   // obstacle fly-over cost (drone ascends over them)

  // Drone defaults — recalculated when specs are applied
  BATTERY_DRAIN_NORMAL: 0.4,
  BATTERY_DRAIN_THREAT: 1.2,
  MOVE_INTERVAL_MS:     800,  // ms per grid step (default, overridden by specs)

  // Drone flight altitudes (Three.js world units; multiply by cell_size_m for real metres)
  DRONE_FLY_HEIGHT:      2.6,   // normal cruise altitude
  DRONE_MIN_ALT:         1.5,   // lowest the drone can fly manually
  DRONE_MAX_ALT:         8.0,   // highest the drone can fly manually
  DRONE_ALT_STEP:        0.4,   // altitude change per Q / E keypress
  OBSTACLE_FLY_CLEARANCE: 0.7, // clearance above obstacle top

  // Default drone specs
  DRONE_SPECS: {
    battery_mah:  5000,
    voltage:      14.8,
    motor_power:  200,
    speed_ms:     10,
    cell_size_m:  10,
    payload_kg:   0.5,
  },

  TRAIL_LENGTH: 18,
  ROTOR_SPEED:  0.32,

  COLOR: {
    BG:            0x080d08,
    EMPTY_GROUND:  0x0a140a,
    OBSTACLE:      0x5a0000,
    OBSTACLE_TOP:  0x8b0000,
    THREAT:        0xff1111,
    TARGET:        0xffd700,
    SAFE:          0x003311,
    START:         0x0a0a3a,
    DRONE_BODY:    0x111111,
    DRONE_ARM:     0x00cc66,
    DRONE_ROTOR:   0x00ff88,
    PATH:          0x00ccff,
    AMBIENT:       0x112211,
    DIR_LIGHT:     0x66ffaa,
    DRONE_LIGHT:   0x00ff88,
    TARGET_LIGHT:  0xffd700,
    FOG:           0x080d08,
  },
};

const STATUS = {
  IDLE:        'IDLE',
  NAVIGATING:  'NAVIGATING',
  REACHED:     'MISSION COMPLETE',
  FAILED:      'MISSION FAILED',
  NO_PATH:     'NO PATH FOUND',
  CALCULATING: 'CALCULATING',
};
