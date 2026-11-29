// The whole simulation in one place: player car, traffic, GPS destination, collisions.
// No rendering here, so it can be stepped in unit tests.

import { CAR, GPS } from '../config.js';
import { createLayout, nodePos, laneOffset, right } from '../city/layout.js';
import { createCar, stepCar, bodyCircles } from './car.js';
import { createTraffic, stepTraffic, respawnNear } from './traffic.js';
import { pickDestination, navigate, destPoint } from '../city/route.js';

const STEP = 1 / 120;

export function createWorld({ rand = Math.random } = {}) {
  const layout = createLayout();
  // Start on the main north-south boulevard, right-hand lane, heading north (+z).
  const mid = Math.floor(layout.n / 2);
  const [sx, sz] = nodePos(layout, mid, 1);
  const [rx] = right(0);
  const car = createCar(sx + rx * laneOffset(layout, 1), sz + 30, 0);
  const world = {
    layout,
    car,
    traffic: createTraffic(layout, undefined, rand),
    time: 0,
    acc: 0,
    rand,
    dest: null,
    nav: null,
    delivered: 0,
    tripTime: 0,
    events: [],
  };
  // Start with most traffic around the player.
  world.traffic.forEach((t, k) => k % 3 && respawnNear(layout, t, car.x, car.z, car.heading, 40, 260));
  newDestination(world);
  return world;
}

export function newDestination(world) {
  const { car, layout } = world;
  world.dest = pickDestination(layout, car.x, car.z, GPS.minTrip, world.rand);
  world.destPoint = destPoint(layout, world.dest);
  world.nav = null;
  world.tripTime = 0;
}

function collideTraffic(world) {
  const { car, traffic } = world;
  const mine = bodyCircles(car.x, car.z, car.heading);
  const r2 = CAR.radius * 2;
  for (const t of traffic) {
    if (Math.abs(t.x - car.x) > 7 || Math.abs(t.z - car.z) > 7) continue;
    const theirs = bodyCircles(t.x, t.z, t.heading);
    let best = null;
    for (const a of mine) {
      for (const b of theirs) {
        const dx = a[0] - b[0];
        const dz = a[1] - b[1];
        const d = Math.hypot(dx, dz);
        if (d < r2 && (!best || r2 - d > best.depth)) best = { nx: d ? dx / d : 1, nz: d ? dz / d : 0, depth: r2 - d };
      }
    }
    if (!best) continue;
    // Split the push: the player moves 60 %, the traffic car 40 %.
    car.x += best.nx * best.depth * 0.6;
    car.z += best.nz * best.depth * 0.6;
    t.ox -= best.nx * best.depth * 0.4;
    t.oz -= best.nz * best.depth * 0.4;
    // Their velocity along their heading.
    const tvx = Math.sin(t.heading) * t.speed;
    const tvz = Math.cos(t.heading) * t.speed;
    const rel = (car.vx - tvx) * best.nx + (car.vz - tvz) * best.nz;
    if (rel < 0) {
      const j = -rel;
      car.vx += best.nx * j * 0.75;
      car.vz += best.nz * j * 0.75;
      t.bvx -= best.nx * j * 0.6;
      t.bvz -= best.nz * j * 0.6;
      t.byaw += (world.rand() - 0.5) * j * 0.15;
      t.speed *= 0.4;
      t.stunned = Math.max(t.stunned, Math.min(2.5, j * 0.15));
      world.events.push({ type: 'crash', strength: j });
    }
  }
}

/** Advances the world by dt seconds (fixed substeps). */
export function stepWorld(world, input, dt) {
  world.acc += Math.min(dt, 0.1);
  while (world.acc >= STEP) {
    world.acc -= STEP;
    world.time += STEP;
    world.tripTime += STEP;
    stepCar(world.car, input, STEP, world.layout);
    if (world.car.impact > 4) world.events.push({ type: 'wall', strength: world.car.impact });
    stepTraffic(world.layout, world.traffic, STEP, world.time, world.car);
    collideTraffic(world);
  }
  // Keep traffic around the player.
  const { car } = world;
  for (const t of world.traffic) {
    if (Math.hypot(t.x - car.x, t.z - car.z) > 300) respawnNear(world.layout, t, car.x, car.z, car.heading, 70, 260);
  }
  world.nav = navigate(world.layout, car, world.dest, world.nav);
  const [px, pz] = world.destPoint;
  if (Math.hypot(px - car.x, pz - car.z) < GPS.arriveRadius) {
    world.delivered += 1;
    world.events.push({ type: 'arrive', time: world.tripTime, count: world.delivered });
    newDestination(world);
    world.nav = navigate(world.layout, car, world.dest, null);
  }
}
