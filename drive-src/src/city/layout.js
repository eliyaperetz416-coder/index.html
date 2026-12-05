// City layout: a grid of roads (pure data + geometry queries, no three.js, unit tested).
//
// Directions: 0 = +z, 1 = +x, 2 = -z, 3 = -x. A heading angle h points along (sin h, cos h),
// so direction d has heading d * PI/2. Seen from the driver, a left turn is d -> d+1 and a
// right turn is d -> d+3 (mod 4). Traffic drives on the right.

import { CITY } from '../config.js';

export const DIRS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

export const forward = (h) => [Math.sin(h), Math.cos(h)];
export const right = (h) => [-Math.cos(h), Math.sin(h)];

/** Small deterministic PRNG so the city is the same on every visit. */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function createLayout(cfg = CITY) {
  const n = cfg.roads;
  const coords = [];
  for (let i = 0; i < n; i++) coords.push((i - (n - 1) / 2) * cfg.spacing);
  const halfRoad = cfg.lanes * cfg.laneWidth + cfg.median;
  const curb = halfRoad; // cars collide at the curb
  const outer = coords[n - 1] + halfRoad; // ring road outer curb
  const blocks = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      blocks.push({
        i,
        j,
        x0: coords[i] + curb,
        x1: coords[i + 1] - curb,
        z0: coords[j] + curb,
        z1: coords[j + 1] - curb,
      });
    }
  }
  // Everything outside the ring road is solid (city edge, filled with buildings).
  const big = 4000;
  const walls = [
    { x0: -big, x1: big, z0: outer, z1: big, wall: true },
    { x0: -big, x1: big, z0: -big, z1: -outer, wall: true },
    { x0: outer, x1: big, z0: -outer, z1: outer, wall: true },
    { x0: -big, x1: -outer, z0: -outer, z1: outer, wall: true },
  ];
  return { cfg, n, coords, halfRoad, curb, outer, blocks, solids: [...blocks, ...walls] };
}

export const nodePos = (L, i, j) => [L.coords[i], L.coords[j]];

/** Neighbour of node (i, j) in direction d, or null at the edge of the grid. */
export function neighbour(L, i, j, d) {
  const ni = i + DIRS[d][0];
  const nj = j + DIRS[d][1];
  if (ni < 0 || nj < 0 || ni >= L.n || nj >= L.n) return null;
  return [ni, nj];
}

/** Lateral offset of lane k (0 = next to the centre line) from the road centre, to the right. */
export const laneOffset = (L, k) => L.cfg.median + L.cfg.laneWidth * (k + 0.5);

/** 'left' | 'right' | 'straight' | 'uturn' for going from direction a to b. */
export function turnType(a, b) {
  const t = (b - a + 4) % 4;
  return ['straight', 'left', 'uturn', 'right'][t];
}

const nearestIndex = (coords, v) => {
  let best = 0;
  for (let i = 1; i < coords.length; i++) if (Math.abs(coords[i] - v) < Math.abs(coords[best] - v)) best = i;
  return best;
};

/**
 * Where a car is in the road network: which road it is on, the direction it travels and the
 * next intersection ahead. Returns null if the point is not on a road.
 */
export function locate(L, x, z, heading) {
  const i = nearestIndex(L.coords, x);
  const j = nearestIndex(L.coords, z);
  const onV = Math.abs(x - L.coords[i]) <= L.curb + 0.5 && z >= L.coords[0] - L.curb && z <= L.coords[L.n - 1] + L.curb;
  const onH = Math.abs(z - L.coords[j]) <= L.curb + 0.5 && x >= L.coords[0] - L.curb && x <= L.coords[L.n - 1] + L.curb;
  if (!onV && !onH) return null;
  const [fx, fz] = forward(heading);
  let alongZ = onV;
  if (onV && onH) alongZ = Math.abs(fz) >= Math.abs(fx);
  let dir;
  let next;
  if (alongZ) {
    dir = fz >= 0 ? 0 : 2;
    // Next node strictly ahead along the road (the one at our own crossing counts until we pass its centre).
    let nj = null;
    if (dir === 0) {
      for (let k = 0; k < L.n; k++) if (L.coords[k] > z) { nj = k; break; }
    } else {
      for (let k = L.n - 1; k >= 0; k--) if (L.coords[k] < z) { nj = k; break; }
    }
    if (nj === null) nj = dir === 0 ? L.n - 1 : 0;
    next = [i, nj];
  } else {
    dir = fx >= 0 ? 1 : 3;
    let ni = null;
    if (dir === 1) {
      for (let k = 0; k < L.n; k++) if (L.coords[k] > x) { ni = k; break; }
    } else {
      for (let k = L.n - 1; k >= 0; k--) if (L.coords[k] < x) { ni = k; break; }
    }
    if (ni === null) ni = dir === 1 ? L.n - 1 : 0;
    next = [ni, j];
  }
  const [nx, nz] = nodePos(L, next[0], next[1]);
  const dist = Math.abs(alongZ ? nz - z : nx - x);
  return { dir, next, dist, road: alongZ ? { axis: 'z', index: i } : { axis: 'x', index: j } };
}

/**
 * Pushes a circle out of every solid (blocks and the city edge).
 * Returns { x, z, nx, nz, depth } of the deepest contact, or null when clear.
 */
export function collideCircle(L, x, z, r) {
  let hit = null;
  for (const b of L.solids) {
    if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue;
    const cx = Math.min(Math.max(x, b.x0), b.x1);
    const cz = Math.min(Math.max(z, b.z0), b.z1);
    let dx = x - cx;
    let dz = z - cz;
    let d = Math.hypot(dx, dz);
    let depth;
    if (d === 0) {
      // Centre inside the rectangle: push out through the nearest side.
      const opts = [
        [x - b.x0, -1, 0],
        [b.x1 - x, 1, 0],
        [z - b.z0, 0, -1],
        [b.z1 - z, 0, 1],
      ].sort((a, c) => a[0] - c[0]);
      dx = opts[0][1];
      dz = opts[0][2];
      depth = opts[0][0] + r;
      d = 1;
    } else {
      if (d >= r) continue;
      depth = r - d;
      dx /= d;
      dz /= d;
    }
    if (!hit || depth > hit.depth) hit = { nx: dx, nz: dz, depth };
  }
  if (!hit) return null;
  return { x: x + hit.nx * hit.depth, z: z + hit.nz * hit.depth, nx: hit.nx, nz: hit.nz, depth: hit.depth };
}

/** True when the point is on the drivable road surface. */
export function onRoad(L, x, z) {
  for (const b of L.solids) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false;
  return true;
}
