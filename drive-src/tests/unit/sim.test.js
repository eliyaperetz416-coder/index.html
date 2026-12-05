import { describe, it, expect } from 'vitest';
import { createLayout, locate, collideCircle, onRoad, turnType, nodePos, forward, right } from '../../src/city/layout.js';
import { findRoute, navigate, pickDestination, destPoint } from '../../src/city/route.js';
import { createCar, stepCar } from '../../src/sim/car.js';
import { createTraffic, stepTraffic, lightFor } from '../../src/sim/traffic.js';
import { createWorld, stepWorld } from '../../src/sim/world.js';
import { rng } from '../../src/city/layout.js';

const L = createLayout();

describe('layout', () => {
  it('turn types: left is +1, right is +3', () => {
    expect(turnType(0, 1)).toBe('left');
    expect(turnType(0, 3)).toBe('right');
    expect(turnType(1, 1)).toBe('straight');
    expect(turnType(2, 0)).toBe('uturn');
  });

  it('right vector points to the driver\'s right (screen right when looking along +z is -x)', () => {
    const [rx, rz] = right(0);
    expect(rx).toBeCloseTo(-1);
    expect(rz).toBeCloseTo(0);
    const [fx, fz] = forward(Math.PI / 2);
    expect(fx).toBeCloseTo(1);
    expect(fz).toBeCloseTo(0);
  });

  it('roads are drivable, blocks are not', () => {
    const [x, z] = nodePos(L, 3, 3);
    expect(onRoad(L, x, z)).toBe(true);
    expect(onRoad(L, x + 3, z + 60)).toBe(true);
    expect(onRoad(L, x + 60, z + 60)).toBe(false);
  });

  it('locate finds the next intersection ahead', () => {
    const [x, z] = nodePos(L, 3, 2);
    const loc = locate(L, x - 5, z + 20, 0);
    expect(loc.dir).toBe(0);
    expect(loc.next).toEqual([3, 3]);
    expect(loc.dist).toBeCloseTo(L.cfg.spacing - 20);
  });

  it('collideCircle pushes out of a block', () => {
    const b = L.blocks[0];
    const hit = collideCircle(L, b.x0 + 0.3, (b.z0 + b.z1) / 2, 1);
    expect(hit).not.toBeNull();
    expect(hit.x).toBeCloseTo(b.x0 - 1);
  });
});

describe('route', () => {
  it('goes straight when the destination is ahead on the same road', () => {
    const dest = { a: [3, 4], b: [3, 5], t: 40 };
    const r = findRoute(L, [3, 3], 0, dest);
    expect(r.map((n) => n.turn)).toEqual(['straight', 'straight']);
  });

  it('turns left towards +x when heading +z', () => {
    const dest = { a: [4, 3], b: [5, 3], t: 40 };
    const r = findRoute(L, [3, 3], 0, dest);
    expect(r[0].turn).toBe('left');
  });

  it('navigate gives an instruction and a distance', () => {
    const [x, z] = nodePos(L, 3, 2);
    const car = { x: x - 5, z: z + 30, heading: 0 };
    const nav = navigate(L, car, { a: [2, 3], b: [1, 3], t: 50 }, null);
    expect(nav.instruction).toBe('right');
    expect(nav.distance).toBeCloseTo(L.cfg.spacing - 30, 0);
  });

  it('destinations are far enough away', () => {
    const rand = rng(3);
    for (let k = 0; k < 20; k++) {
      const d = pickDestination(L, 0, 0, 300, rand);
      const [x, z] = destPoint(L, d);
      expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(300);
    }
  });
});

describe('car', () => {
  it('accelerates, steers right to lower heading, and stops at walls', () => {
    const [x, z] = nodePos(L, 3, 2);
    const car = createCar(x - 5, z + 20, 0);
    for (let k = 0; k < 120 * 3; k++) stepCar(car, { throttle: 1 }, 1 / 120, L);
    expect(car.speed).toBeGreaterThan(20);
    const h = car.heading;
    for (let k = 0; k < 30; k++) stepCar(car, { throttle: 1, steer: 1 }, 1 / 120, L);
    expect(car.heading).toBeLessThan(h);
    // Drive straight into a block side: never ends up inside it.
    const c2 = createCar(x - 5, z + 60, -Math.PI / 2);
    for (let k = 0; k < 120 * 6; k++) stepCar(c2, { throttle: 1 }, 1 / 120, L);
    expect(onRoad(L, c2.x, c2.z)).toBe(true);
  });

  it('brakes and reverses', () => {
    const car = createCar(0, 0, 0);
    for (let k = 0; k < 240; k++) stepCar(car, { brake: 1 }, 1 / 120, null);
    expect(car.speed).toBeLessThan(0);
  });
});

describe('traffic', () => {
  it('lights alternate between the two axes', () => {
    let both = 0;
    for (let t = 0; t < 60; t += 0.5) {
      if (lightFor(L, 2, 2, 0, t) === 'green' && lightFor(L, 2, 2, 1, t) === 'green') both++;
    }
    expect(both).toBe(0);
    expect(lightFor(L, 2, 2, 0, 0)).toBe(lightFor(L, 2, 2, 2, 0));
  });

  it('cars move, stay on roads and do not pile into each other', () => {
    const cars = createTraffic(L, 30, rng(5));
    expect(cars.length).toBe(30);
    for (let k = 0; k < 120 * 40; k++) stepTraffic(L, cars, 1 / 120, k / 120, null);
    let moved = 0;
    for (const c of cars) {
      expect(onRoad(L, c.x, c.z)).toBe(true);
      if (c.speed > 1) moved++;
    }
    expect(moved).toBeGreaterThan(5);
    let overlaps = 0;
    for (const a of cars) for (const b of cars) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 1.5) overlaps++;
    expect(overlaps).toBeLessThan(4);
  });
});

describe('world', () => {
  it('runs a minute of driving with GPS and no NaNs', () => {
    const w = createWorld({ rand: rng(9) });
    for (let k = 0; k < 60 * 30; k++) stepWorld(w, { throttle: 1, steer: Math.sin(k / 50) * 0.4 }, 1 / 30);
    expect(Number.isFinite(w.car.x)).toBe(true);
    expect(w.nav).toBeTruthy();
    expect(['left', 'right', 'straight', 'uturn', 'arrive']).toContain(w.nav.instruction);
  });

  it('an autopilot that follows the GPS reaches destinations', () => {
    const w = createWorld({ rand: rng(11) });
    for (let k = 0; k < 30 * 240 && w.delivered < 2; k++) {
      stepWorld(w, autopilot(w), 1 / 30);
    }
    expect(w.delivered).toBeGreaterThanOrEqual(2);
  });
});

/** Steers towards the lane centre of the GPS route (also used by the e2e test). */
function autopilot(w) {
  const { car, nav, layout } = w;
  let tx;
  let tz;
  const loc = nav?.loc;
  if (nav?.instruction === 'arrive' || !loc || !nav.route?.length) {
    [tx, tz] = nav?.point ?? w.destPoint;
  } else {
    const step = nav.route[0];
    const [nx, nz] = nodePos(layout, step.i, step.j);
    if (loc.dist > 14) {
      const [rx, rz] = right((loc.dir * Math.PI) / 2);
      const [fx, fz] = forward((loc.dir * Math.PI) / 2);
      tx = nx + rx * 5.5 - fx * Math.max(0, loc.dist - 20);
      tz = nz + rz * 5.5 - fz * Math.max(0, loc.dist - 20);
    } else {
      const h = (step.dirOut * Math.PI) / 2;
      const [fx, fz] = forward(h);
      const [rx, rz] = right(h);
      tx = nx + fx * 20 + rx * 5.5;
      tz = nz + fz * 20 + rz * 5.5;
    }
  }
  const want = Math.atan2(tx - car.x, tz - car.z);
  let diff = want - car.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const speedCap = loc && loc.dist < 50 ? 12 : 22;
  return { throttle: car.speed < speedCap ? 1 : 0, brake: car.speed > speedCap + 3 ? 1 : 0, steer: Math.max(-1, Math.min(1, -diff * 2.5)) };
}
