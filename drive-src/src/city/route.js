// GPS: shortest route through the road grid (turns cost a little, U-turns a lot) and the
// next instruction to show ("Turn Left · 100 m", "Here, left").

import { DIRS, neighbour, nodePos, turnType, locate, laneOffset, right } from './layout.js';

const TURN_COST = 25;
const UTURN_COST = 600;

/**
 * Route from node `start` (entered while travelling in direction `dir`) to the destination edge.
 * dest = { a: [i, j], b: [i, j], t } (point t metres from a towards b, on the right-hand lane
 * of a car driving a -> b). Returns a list of nodes [{ i, j, dirIn, dirOut, turn }] ending with the
 * node from which the car enters the destination edge, plus the direction it must leave in.
 */
export function findRoute(L, start, dir, dest) {
  const key = (i, j, d) => (i * L.n + j) * 4 + d;
  const dist = new Map();
  const prev = new Map();
  const open = [{ i: start[0], j: start[1], d: dir, c: 0 }];
  dist.set(key(start[0], start[1], dir), 0);
  const destDir = DIRS.findIndex(([dx, dz]) => dx === dest.b[0] - dest.a[0] && dz === dest.b[1] - dest.a[1]);
  const spacing = L.cfg.spacing;
  let goal = null;
  while (open.length) {
    open.sort((p, q) => p.c - q.c);
    const cur = open.shift();
    if (cur.c > (dist.get(key(cur.i, cur.j, cur.d)) ?? Infinity)) continue;
    // Can we enter the destination edge from here?
    if (cur.i === dest.a[0] && cur.j === dest.a[1]) {
      const t = turnType(cur.d, destDir);
      const c = cur.c + (t === 'straight' ? 0 : t === 'uturn' ? UTURN_COST : TURN_COST) + dest.t;
      if (!goal || c < goal.c) goal = { c, state: cur, out: destDir };
    }
    if (goal && cur.c > goal.c) break;
    for (let d = 0; d < 4; d++) {
      const nb = neighbour(L, cur.i, cur.j, d);
      if (!nb) continue;
      const t = turnType(cur.d, d);
      const c = cur.c + spacing + (t === 'straight' ? 0 : t === 'uturn' ? UTURN_COST : TURN_COST);
      const k = key(nb[0], nb[1], d);
      if (c < (dist.get(k) ?? Infinity)) {
        dist.set(k, c);
        prev.set(k, { i: cur.i, j: cur.j, d: cur.d });
        open.push({ i: nb[0], j: nb[1], d, c });
      }
    }
  }
  if (!goal) return null;
  const states = [];
  let s = goal.state;
  while (s) {
    states.unshift(s);
    s = prev.get(key(s.i, s.j, s.d));
  }
  return states.map((st, idx) => {
    const dirOut = idx + 1 < states.length ? states[idx + 1].d : goal.out;
    return { i: st.i, j: st.j, dirIn: st.d, dirOut, turn: turnType(st.d, dirOut) };
  });
}

/** World position of the destination marker (on the right-hand lane, near the curb). */
export function destPoint(L, dest) {
  const [ax, az] = nodePos(L, dest.a[0], dest.a[1]);
  const d = DIRS.findIndex(([dx, dz]) => dx === dest.b[0] - dest.a[0] && dz === dest.b[1] - dest.a[1]);
  const [fx, fz] = DIRS[d];
  const [rx, rz] = right((d * Math.PI) / 2);
  const off = laneOffset(L, L.cfg.lanes - 1);
  return [ax + fx * dest.t + rx * off, az + fz * dest.t + rz * off];
}

/** Picks a random destination edge at least `minDist` (straight line) from (x, z). */
export function pickDestination(L, x, z, minDist, rand = Math.random) {
  for (let tries = 0; tries < 200; tries++) {
    const i = Math.floor(rand() * L.n);
    const j = Math.floor(rand() * L.n);
    const d = Math.floor(rand() * 4);
    const b = neighbour(L, i, j, d);
    if (!b) continue;
    const dest = { a: [i, j], b, t: L.cfg.spacing * (0.35 + rand() * 0.3) };
    const [px, pz] = destPoint(L, dest);
    if (Math.hypot(px - x, pz - z) >= minDist) return dest;
  }
  return { a: [0, 0], b: [1, 0], t: L.cfg.spacing / 2 };
}

/**
 * Navigation state for the HUD. Returns { route, instruction, distance, toDest, here } where
 * instruction is 'left' | 'right' | 'uturn' | 'straight' | 'arrive'.
 */
export function navigate(L, car, dest, cached) {
  const loc = locate(L, car.x, car.z, car.heading);
  const [px, pz] = destPoint(L, dest);
  const straight = Math.hypot(px - car.x, pz - car.z);
  if (!loc) return { route: cached?.route ?? null, instruction: 'straight', distance: straight, toDest: straight, point: [px, pz] };
  // Already on the destination edge, driving the right way, before the marker?
  const destDir = DIRS.findIndex(([dx, dz]) => dx === dest.b[0] - dest.a[0] && dz === dest.b[1] - dest.a[1]);
  if (loc.next[0] === dest.b[0] && loc.next[1] === dest.b[1] && loc.dir === destDir) {
    const [ax, az] = nodePos(L, dest.a[0], dest.a[1]);
    const along = (car.x - ax) * DIRS[destDir][0] + (car.z - az) * DIRS[destDir][1];
    if (along <= dest.t + 4) {
      return { route: [], instruction: 'arrive', distance: Math.max(0, dest.t - along), toDest: straight, point: [px, pz], loc };
    }
  }
  const sameStart = cached && cached.start === `${loc.next}|${loc.dir}` && cached.destKey === destKey(dest);
  const route = sameStart ? cached.route : findRoute(L, loc.next, loc.dir, dest);
  if (!route) return { route: null, instruction: 'straight', distance: straight, toDest: straight, point: [px, pz], loc };
  let distance = loc.dist;
  let instruction = 'arrive';
  for (let k = 0; k < route.length; k++) {
    if (k > 0) distance += L.cfg.spacing;
    if (route[k].turn !== 'straight') {
      instruction = route[k].turn;
      break;
    }
    if (k === route.length - 1) distance += dest.t;
  }
  return {
    route,
    start: `${loc.next}|${loc.dir}`,
    destKey: destKey(dest),
    instruction,
    distance,
    toDest: straight,
    point: [px, pz],
    loc,
  };
}

export const destKey = (dest) => `${dest.a}|${dest.b}|${Math.round(dest.t)}`;
