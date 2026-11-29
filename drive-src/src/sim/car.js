// Arcade car physics on a flat city (pure, unit tested).
// The car keeps a world velocity; each step the heading turns (bicycle model), the velocity is
// split into forward and sideways parts, the sideways part is killed by tyre grip (less grip at
// speed with the handbrake = drift), and the car is pushed out of buildings.

import { CAR } from '../config.js';
import { forward, right, collideCircle } from '../city/layout.js';

export function createCar(x, z, heading) {
  return { x, z, heading, vx: 0, vz: 0, speed: 0, side: 0, steer: 0, yawRate: 0, impact: 0, drifting: false };
}

/**
 * input: { throttle 0..1, brake 0..1, steer -1..1 (positive = right), handbrake bool }
 * Returns the car (mutated).
 */
export function stepCar(car, input, dt, layout, cfg = CAR) {
  const [fx0, fz0] = forward(car.heading);
  const v0 = car.vx * fx0 + car.vz * fz0;
  const speedAbs = Math.abs(v0);

  // Steering: the wheel follows the input at steerRate, max angle shrinks with speed.
  const t = Math.min(1, speedAbs / cfg.topSpeed);
  const maxSteer = cfg.steerMax + (cfg.steerAtTop - cfg.steerMax) * Math.sqrt(t);
  const target = (input.steer || 0) * maxSteer;
  const ds = target - car.steer;
  const rate = cfg.steerRate * dt;
  car.steer += Math.max(-rate, Math.min(rate, ds));

  // Yaw from the bicycle model. Positive steer (right) turns towards lower heading.
  let yaw = (v0 / cfg.wheelBase) * Math.tan(-car.steer);
  if (input.handbrake && speedAbs > 8) yaw *= 1.35;
  car.yawRate = yaw;
  car.heading += yaw * dt;

  const [fx, fz] = forward(car.heading);
  const [rx, rz] = right(car.heading);
  let v = car.vx * fx + car.vz * fz;
  let side = car.vx * rx + car.vz * rz;

  // Engine and brakes.
  const throttle = input.throttle || 0;
  const brake = input.brake || 0;
  if (throttle > 0 && v >= -0.5) {
    const room = Math.max(0, 1 - v / cfg.topSpeed);
    v += cfg.accel * throttle * (0.35 + 0.65 * room) * dt;
  } else if (brake > 0) {
    if (v > 0.5) v = Math.max(0, v - cfg.brake * brake * dt);
    else v = Math.max(-cfg.reverseSpeed, v - cfg.accel * 0.6 * brake * dt);
  } else if (throttle > 0 && v < -0.5) {
    v = Math.min(0, v + cfg.brake * throttle * dt);
  }
  if (throttle === 0 && brake === 0) {
    const s = Math.sign(v);
    v -= s * Math.min(Math.abs(v), (cfg.rollDrag + Math.abs(v) * cfg.drag) * dt);
  }
  if (input.handbrake) v -= Math.sign(v) * Math.min(Math.abs(v), 6 * dt);
  if (v > cfg.topSpeed) v -= (v - cfg.topSpeed) * Math.min(1, 2 * dt);

  // Tyre grip: sideways speed decays. Handbrake (or very hard steering at speed) lets it slide.
  const hard = Math.abs(input.steer || 0) > 0.85 && speedAbs > cfg.topSpeed * 0.6;
  const grip = input.handbrake ? cfg.driftGrip : hard ? cfg.grip * 0.55 : cfg.grip;
  side *= Math.exp(-grip * dt);
  car.drifting = Math.abs(side) > 3.5;

  car.vx = fx * v + rx * side;
  car.vz = fz * v + rz * side;
  car.speed = v;
  car.side = side;
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Buildings / city edge: two circles (front and back axle).
  car.impact = 0;
  if (layout) {
    const off = cfg.halfLength - cfg.radius;
    for (const s of [off, -off]) {
      const cx = car.x + fx * s;
      const cz = car.z + fz * s;
      const hit = collideCircle(layout, cx, cz, cfg.radius);
      if (!hit) continue;
      car.x += hit.x - cx;
      car.z += hit.z - cz;
      const vn = car.vx * hit.nx + car.vz * hit.nz;
      if (vn < 0) {
        car.impact = Math.max(car.impact, -vn);
        // Remove the speed into the wall (small bounce) and scrub some along it.
        car.vx -= hit.nx * vn * 1.25;
        car.vz -= hit.nz * vn * 1.25;
        const keep = 1 - Math.min(0.5, -vn * 0.02);
        car.vx *= keep;
        car.vz *= keep;
      }
    }
    car.speed = car.vx * fx + car.vz * fz;
  }
  return car;
}

/** Circle-vs-circle push between the player and a traffic car (both 2-circle bodies). */
export function bodyCircles(x, z, heading, cfg = CAR) {
  const [fx, fz] = forward(heading);
  const off = cfg.halfLength - cfg.radius;
  return [
    [x + fx * off, z + fz * off],
    [x - fx * off, z - fz * off],
  ];
}
