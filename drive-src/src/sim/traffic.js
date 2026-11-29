// Traffic: cars that follow lanes, stop at red lights, keep their distance and turn at
// intersections (pure, unit tested). Cars far from the player are moved to a road near them,
// so the streets around you always have traffic.

import { TRAFFIC, LIGHTS } from '../config.js';
import { DIRS, neighbour, nodePos, laneOffset, right, forward, turnType } from '../city/layout.js';

const KINDS = ['sedan', 'sedan', 'suv', 'sports', 'sedan', 'taxi', 'suv', 'coupe'];
const COLORS = [0xd9dde6, 0x9aa3b5, 0xc4232b, 0x1b1d26, 0xe8e2d4, 0x2a4f8f, 0xb51f5a, 0x5b6270, 0xf2c230];

/** Traffic light at node (i, j) for cars travelling in direction d: 'green' | 'yellow' | 'red'. */
export function lightFor(L, i, j, d, time) {
  const g = LIGHTS.green;
  const y = LIGHTS.yellow;
  const r = LIGHTS.allRed;
  const cycle = 2 * (g + y + r);
  const offset = ((i * 7 + j * 13) % 11) * 1.7;
  const t = (((time + offset) % cycle) + cycle) % cycle;
  const half = g + y + r;
  const local = d % 2 === 0 ? t : (t - half + cycle) % cycle;
  if (local < g) return 'green';
  if (local < g + y) return 'yellow';
  return 'red';
}

/** Distance from a node centre to the stop line. */
export const stopDistance = (L) => L.halfRoad + 3;

function lanePoint(L, i, j, d, k, along) {
  const [nx, nz] = nodePos(L, i, j);
  const [fx, fz] = DIRS[d];
  const [rx, rz] = right((d * Math.PI) / 2);
  const o = laneOffset(L, k);
  return [nx + fx * along + rx * o, nz + fz * along + rz * o];
}

function makeRoadPiece(L, car, i, j, d) {
  const E = stopDistance(L);
  const b = neighbour(L, i, j, d);
  const p0 = lanePoint(L, i, j, d, car.lane, E);
  const p1 = lanePoint(L, b[0], b[1], d, car.lane, -E);
  car.piece = { type: 'road', p0, p1, len: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), node: b, dir: d };
  car.nextDir = chooseNext(L, b[0], b[1], d, car.rand);
}

function makeTurnPiece(L, car, i, j, din, dout) {
  const E = stopDistance(L);
  const p0 = lanePoint(L, i, j, din, car.lane, -E);
  const p1 = lanePoint(L, i, j, dout, car.lane, E);
  const t = turnType(din, dout);
  if (t === 'straight') {
    car.piece = { type: 'turn', p0, p1, len: Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), node: [i, j], dir: dout };
    return;
  }
  const [nx, nz] = nodePos(L, i, j);
  const o = laneOffset(L, car.lane);
  const [ax, az] = right((din * Math.PI) / 2);
  const [bx, bz] = right((dout * Math.PI) / 2);
  const c = [nx + o * (ax + bx), nz + o * (az + bz)];
  // Approximate bezier length.
  let len = 0;
  let prev = p0;
  for (let s = 1; s <= 8; s++) {
    const p = bez(p0, c, p1, s / 8);
    len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
  }
  car.piece = { type: 'turn', p0, p1, c, len, node: [i, j], dir: dout };
}

const bez = (a, c, b, t) => {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
};

function chooseNext(L, i, j, d, rand) {
  const opts = [];
  for (let nd = 0; nd < 4; nd++) {
    if (turnType(d, nd) === 'uturn' || !neighbour(L, i, j, nd)) continue;
    const w = turnType(d, nd) === 'straight' ? 3 : 1;
    for (let k = 0; k < w; k++) opts.push(nd);
  }
  return opts.length ? opts[Math.floor(rand() * opts.length)] : (d + 2) % 4;
}

/** Position + heading from the car's current piece. */
export function placeOnPiece(car) {
  const p = car.piece;
  const t = Math.min(1, Math.max(0, car.s / p.len));
  let x;
  let z;
  let tx;
  let tz;
  if (p.c) {
    [x, z] = bez(p.p0, p.c, p.p1, t);
    const u = 1 - t;
    tx = 2 * u * (p.c[0] - p.p0[0]) + 2 * t * (p.p1[0] - p.c[0]);
    tz = 2 * u * (p.c[1] - p.p0[1]) + 2 * t * (p.p1[1] - p.c[1]);
  } else {
    x = p.p0[0] + (p.p1[0] - p.p0[0]) * t;
    z = p.p0[1] + (p.p1[1] - p.p0[1]) * t;
    tx = p.p1[0] - p.p0[0];
    tz = p.p1[1] - p.p0[1];
  }
  car.px = x;
  car.pz = z;
  car.pheading = Math.atan2(tx, tz);
  car.x = x + car.ox;
  car.z = z + car.oz;
  car.heading = car.pheading + car.oyaw;
}

export function spawnCar(L, car, i, j, d, lane, s) {
  car.lane = lane;
  car.ox = 0;
  car.oz = 0;
  car.oyaw = 0;
  car.bvx = 0;
  car.bvz = 0;
  car.byaw = 0;
  car.stunned = 0;
  makeRoadPiece(L, car, i, j, d);
  car.s = Math.min(car.piece.len - 1, s);
  car.speed = car.cruise * 0.8;
  placeOnPiece(car);
}

export function createTraffic(L, count = TRAFFIC.count, rand = Math.random) {
  const cars = [];
  for (let n = 0; n < count; n++) {
    const car = {
      id: n,
      kind: KINDS[n % KINDS.length],
      color: COLORS[Math.floor(rand() * COLORS.length)],
      cruise: TRAFFIC.speed + (rand() * 2 - 1) * TRAFFIC.speedJitter,
      rand,
    };
    if (car.kind === 'taxi') car.color = 0xf2c230;
    if (car.kind === 'sports') car.color = 0xd0202a;
    // Spread over the whole grid at first; respawning keeps them near the player later.
    for (let tries = 0; tries < 30; tries++) {
      const i = Math.floor(rand() * L.n);
      const j = Math.floor(rand() * L.n);
      const d = Math.floor(rand() * 4);
      if (!neighbour(L, i, j, d)) continue;
      const lane = Math.floor(rand() * L.cfg.lanes);
      const s = 5 + rand() * (L.cfg.spacing - 2 * stopDistance(L) - 10);
      if (cars.some((c) => c.piece && c.lane === lane && c.piece.dir === d && c.piece.node[0] === neighbour(L, i, j, d)[0] && c.piece.node[1] === neighbour(L, i, j, d)[1] && Math.abs(c.s - s) < 14)) continue;
      spawnCar(L, car, i, j, d, lane, s);
      break;
    }
    if (car.piece) cars.push(car);
  }
  return cars;
}

/** Respawns a car on a road segment between minR and maxR metres from (px, pz), out of the way. */
export function respawnNear(L, car, px, pz, ph, minR, maxR) {
  const rand = car.rand;
  const [fx, fz] = forward(ph);
  // Half of the time, pick the road the player is on (so there is traffic ahead to overtake).
  const ci = L.coords.reduce((b, c, k) => (Math.abs(c - px) < Math.abs(L.coords[b] - px) ? k : b), 0);
  const cj = L.coords.reduce((b, c, k) => (Math.abs(c - pz) < Math.abs(L.coords[b] - pz) ? k : b), 0);
  const along = Math.abs(fz) > Math.abs(fx);
  for (let tries = 0; tries < 40; tries++) {
    let i = Math.floor(rand() * L.n);
    let j = Math.floor(rand() * L.n);
    let d = Math.floor(rand() * 4);
    if (tries < 20 && rand() < 0.5) {
      if (along) {
        i = ci;
        d = rand() < 0.7 ? (fz > 0 ? 0 : 2) : fz > 0 ? 2 : 0;
      } else {
        j = cj;
        d = rand() < 0.7 ? (fx > 0 ? 1 : 3) : fx > 0 ? 3 : 1;
      }
    }
    const b = neighbour(L, i, j, d);
    if (!b) continue;
    const lane = Math.floor(rand() * L.cfg.lanes);
    const s = 5 + rand() * (L.cfg.spacing - 2 * stopDistance(L) - 10);
    const [x, z] = lanePoint(L, i, j, d, lane, stopDistance(L) + s);
    const dist = Math.hypot(x - px, z - pz);
    if (dist < minR || dist > maxR) continue;
    // Do not pop in right in front of the player.
    const ahead = (x - px) * fx + (z - pz) * fz;
    if (ahead > 0 && dist < minR * 1.6) continue;
    spawnCar(L, car, i, j, d, lane, s);
    return true;
  }
  return false;
}

/**
 * Advances all traffic. player = { x, z, heading, speed } (cars brake for the player too).
 */
export function stepTraffic(L, cars, dt, time, player) {
  for (const car of cars) {
    let target = car.cruise;
    const p = car.piece;
    // Red / yellow light at the end of a road piece.
    if (p.type === 'road') {
      const light = lightFor(L, p.node[0], p.node[1], p.dir, time);
      const toLine = p.len - car.s;
      if (light === 'red' || (light === 'yellow' && toLine > car.speed * 1.2 + 4)) {
        const allowed = Math.sqrt(2 * TRAFFIC.brake * 0.45 * Math.max(0, toLine - 1));
        target = Math.min(target, toLine < 0.8 ? 0 : allowed);
      }
    }
    // Slow down for corners.
    if (p.type === 'turn' && p.c) target = Math.min(target, 8);
    // Keep distance to anything ahead (other cars and the player).
    const [fx, fz] = forward(car.heading);
    const [rx, rz] = right(car.heading);
    const check = (ox, oz, ospeed) => {
      const dx = ox - car.x;
      const dz = oz - car.z;
      const along = dx * fx + dz * fz;
      if (along <= 0 || along > 45) return;
      const lat = Math.abs(dx * rx + dz * rz);
      if (lat > 2.4) return;
      const gap = along - 5;
      const allowed = Math.max(0, Math.max(0, ospeed) + (gap - TRAFFIC.gap) * 0.9);
      target = Math.min(target, gap < 2 ? 0 : allowed);
    };
    for (const o of cars) if (o !== car && Math.abs(o.x - car.x) < 45 && Math.abs(o.z - car.z) < 45) check(o.x, o.z, o.speed);
    if (player) check(player.x, player.z, player.speed);
    if (car.stunned > 0) {
      car.stunned -= dt;
      target = 0;
    }

    if (car.speed < target) car.speed = Math.min(target, car.speed + TRAFFIC.accel * dt);
    else car.speed = Math.max(target, car.speed - TRAFFIC.brake * 1.6 * dt);

    car.s += car.speed * dt;
    while (car.s >= car.piece.len) {
      const over = car.s - car.piece.len;
      const cp = car.piece;
      if (cp.type === 'road') makeTurnPiece(L, car, cp.node[0], cp.node[1], cp.dir, car.nextDir);
      else makeRoadPiece(L, car, cp.node[0], cp.node[1], cp.dir);
      car.s = over;
    }

    // Knock from a collision: offset away from the lane, then drift back into it.
    car.ox += car.bvx * dt;
    car.oz += car.bvz * dt;
    car.oyaw += car.byaw * dt;
    const damp = Math.exp(-3 * dt);
    car.bvx *= damp;
    car.bvz *= damp;
    car.byaw *= damp;
    const back = Math.exp(-(car.stunned > 0 ? 0.2 : 0.9) * dt);
    car.ox *= back;
    car.oz *= back;
    car.oyaw *= back;
    placeOnPiece(car);
  }
}
