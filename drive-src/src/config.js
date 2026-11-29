// Global game constants. Keep this file free of imports: vite.config.js reads it too.
// Look and feel follow the reference clip Elia sent: a neon-purple night city, a silver
// supercar seen from behind, traffic, palm trees, street lamps, overhead road signs,
// a GPS card with a mini-map at the bottom left and a waypoint marker at the top.

export const GAME_NAME = 'Neon Boulevard';
export const GAME_TAGLINE = 'Night drive through a neon city.';

export const THEME_COLOR = '#140a2e';
export const BACKGROUND_COLOR = '#140a2e';
export const SAVE_KEY = 'neon-boulevard-save';
export const CACHE_PREFIX = 'neon-boulevard-';

// City grid (metres). Roads run along X and Z; each road has LANES lanes per direction,
// right-hand traffic, a double yellow centre line and a sidewalk on both sides.
export const CITY = {
  roads: 7, // roads per axis (outer ones form a ring, so there are no dead ends)
  spacing: 130, // centre to centre between parallel roads
  lanes: 3, // per direction
  laneWidth: 3.6,
  median: 0.6, // half width of the yellow double line strip
  sidewalk: 5,
  seed: 7,
};

export const CAR = {
  topSpeed: 52, // m/s (about 187 km/h)
  reverseSpeed: 10,
  accel: 13,
  brake: 30,
  drag: 0.12, // per second, fraction of speed when coasting
  rollDrag: 1.2, // m/s^2 when coasting
  steerMax: 0.62, // rad of front wheel angle at low speed
  steerAtTop: 0.14, // rad at top speed
  steerRate: 3.2, // how fast the wheel turns (per second)
  wheelBase: 2.7,
  grip: 7.5, // lateral grip (higher = less slide)
  driftGrip: 2.2,
  halfWidth: 1.0,
  halfLength: 2.25,
  radius: 1.15, // collision circle radius (two circles, front and back)
};

export const TRAFFIC = {
  count: 48,
  speed: 13, // cruising m/s (≈ 47 km/h)
  speedJitter: 4,
  accel: 6,
  brake: 14,
  gap: 9, // metres kept to the car ahead
};

export const LIGHTS = {
  green: 9, // seconds per phase
  yellow: 2.2,
  allRed: 1,
};

export const GPS = {
  minTrip: 380, // metres (straight line) to the next destination
  arriveRadius: 14,
  announceAt: 120, // metres before a turn: "Turn Left / 100 m"
  hereAt: 28, // "Here, left"
};

// Graphics presets. Bloom makes the neon glow like the clip; it costs fill rate.
export const QUALITY = {
  low: { pixelRatio: 1, bloom: false, grade: false, shadows: false, drawDistance: 420, antialias: false },
  medium: { pixelRatio: 1.5, bloom: true, grade: true, shadows: false, drawDistance: 560, antialias: false },
  high: { pixelRatio: 2, bloom: true, grade: true, shadows: false, drawDistance: 700, antialias: true },
};

export const COLORS = {
  fog: 0x45267a,
  skyTop: 0x090836,
  skyHorizon: 0x7b3fb0,
  asphalt: 0x2a2140,
  sidewalk: 0x4a3d66,
  lampGlow: 0xffe6c4,
  neonPink: 0xff3fb4,
  neonCyan: 0x3ff6ff,
  taillight: 0xff3a12,
};
