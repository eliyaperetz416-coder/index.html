// Entry point: builds the city, cars and HUD, runs the menu and the drive loop.

import './styles.css';
import { Mesh, CylinderGeometry, MeshBasicMaterial, AdditiveBlending, RingGeometry, DoubleSide, PlaneGeometry, Color } from 'three';
import { GAME_NAME, SAVE_KEY, CAR } from './config.js';
import { Renderer, resolveQuality } from './render/renderer.js';
import { buildCity } from './render/city.js';
import { buildPlayerCar, buildTrafficCar, carGlows } from './render/cars.js';
import { lightPoolTexture, glowTexture } from './render/textures.js';
import { createWorld, stepWorld, newDestination } from './sim/world.js';
import { Input } from './ui/input.js';
import { Hud, roundDistance } from './ui/hud.js';
import { Sound } from './audio/sound.js';

// ---------- settings (saved per device) ----------
const defaults = { sound: true, voice: true, quality: 'auto', best: 0 };
let settings = { ...defaults };
try {
  settings = { ...defaults, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') };
} catch {
  /* private mode: defaults */
}
const save = () => {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
};

const params = new URLSearchParams(location.search);
const quality = resolveQuality(params.get('quality') || settings.quality);

// ---------- scene ----------
const stage = document.getElementById('stage');
const R = new Renderer(stage, quality);
const world = createWorld();
const city = buildCity(world.layout, quality);
R.scene.add(city.root);

const player = buildPlayerCar(R.envMap);
R.scene.add(player.group);
const trafficViews = world.traffic.map((t) => {
  const v = buildTrafficCar(t, R.envMap);
  R.scene.add(v.group);
  return v;
});
const glows = carGlows(8 + world.traffic.length * 4);
R.scene.add(glows.object);

// Headlight pool on the road in front of the player.
const headPool = new Mesh(new PlaneGeometry(9, 16), new MeshBasicMaterial({ map: lightPoolTexture(), color: 0x9a86c8, transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false }));
headPool.rotation.x = -Math.PI / 2;
R.scene.add(headPool);

// Destination marker: a soft pink beam and a ring on the road.
const beam = new Mesh(new CylinderGeometry(2.2, 2.2, 60, 20, 1, true), new MeshBasicMaterial({ color: new Color(1.4, 0.3, 0.9), transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, map: glowTexture(false) }));
const ring = new Mesh(new RingGeometry(3.2, 4, 40), new MeshBasicMaterial({ color: new Color(2, 0.5, 1.4), transparent: true, opacity: 0.85, side: DoubleSide, toneMapped: false }));
ring.rotation.x = -Math.PI / 2;
R.scene.add(beam, ring);

// ---------- UI ----------
const input = new Input(document.getElementById('controls'));
const hud = new Hud(document.getElementById('hud'));
const sound = new Sound();
sound.setEnabled(settings.sound);
sound.voice = settings.voice;
const screens = document.getElementById('screens');

let mode = 'menu'; // 'menu' | 'drive' | 'paused'
let camHeading = world.car.heading;
let shake = 0;
let menuAngle = 0;
let announced = '';

function showMenu() {
  mode = 'menu';
  document.getElementById('hud').hidden = true;
  document.getElementById('controls').hidden = true;
  screens.hidden = false;
  screens.innerHTML = `
    <div class="menu">
      <h1>${GAME_NAME.replace(' ', '<br>')}</h1>
      <p class="tag">Follow the GPS through the neon city at night.</p>
      <button class="big" data-act="drive">DRIVE</button>
      <div class="row">
        <button data-act="sound">${settings.sound ? 'Sound: on' : 'Sound: off'}</button>
        <button data-act="voice">${settings.voice ? 'GPS voice: on' : 'GPS voice: off'}</button>
        <button data-act="quality">Graphics: ${settings.quality}</button>
      </div>
      <p class="help">Phone: slide on the left to steer · GAS / BRAKE on the right · DRIFT for slides<br>Keyboard: W A S D or arrows · Space = drift · Esc = pause</p>
      ${settings.best ? `<p class="best">Destinations reached in one drive: ${settings.best}</p>` : ''}
    </div>`;
}

function showPause() {
  mode = 'paused';
  input.reset();
  screens.hidden = false;
  screens.innerHTML = `
    <div class="menu small">
      <h2>Paused</h2>
      <button class="big" data-act="resume">RESUME</button>
      <div class="row">
        <button data-act="sound">${settings.sound ? 'Sound: on' : 'Sound: off'}</button>
        <button data-act="voice">${settings.voice ? 'GPS voice: on' : 'GPS voice: off'}</button>
        <button data-act="newdest">New destination</button>
        <button data-act="menu">Main menu</button>
      </div>
    </div>`;
}

function startDrive() {
  sound.unlock();
  mode = 'drive';
  screens.hidden = true;
  document.getElementById('hud').hidden = false;
  document.getElementById('controls').hidden = !matchMedia('(pointer: coarse)').matches && !params.has('touch');
  input.reset();
}

const qualities = ['auto', 'low', 'medium', 'high'];
document.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  sound.unlock();
  if (act === 'drive' || act === 'resume') startDrive();
  else if (act === 'pause') showPause();
  else if (act === 'menu') {
    world.delivered = 0;
    showMenu();
  } else if (act === 'newdest') {
    newDestination(world);
    announced = '';
    startDrive();
  } else if (act === 'sound') {
    settings.sound = !settings.sound;
    sound.setEnabled(settings.sound);
    save();
    mode === 'menu' ? showMenu() : showPause();
  } else if (act === 'voice') {
    settings.voice = !settings.voice;
    sound.voice = settings.voice;
    save();
    mode === 'menu' ? showMenu() : showPause();
  } else if (act === 'quality') {
    settings.quality = qualities[(qualities.indexOf(settings.quality) + 1) % qualities.length];
    save();
    R.setQuality(resolveQuality(settings.quality));
    showMenu();
  }
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'drive') showPause();
    else if (mode === 'paused') startDrive();
  }
  if ((e.code === 'Enter' || e.code === 'Space') && mode === 'menu') startDrive();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'drive') showPause();
});

// ---------- per-frame visuals ----------
function placePlayer(dt) {
  const c = world.car;
  const g = player.group;
  g.position.set(c.x, 0, c.z);
  g.rotation.y = c.heading;
  // A little body roll and squat.
  const roll = Math.max(-0.06, Math.min(0.06, -c.yawRate * c.speed * 0.004));
  g.rotation.z += (roll - g.rotation.z) * Math.min(1, dt * 8);
  const fx = Math.sin(c.heading);
  const fz = Math.cos(c.heading);
  headPool.position.set(c.x + fx * 11, 0.035, c.z + fz * 11);
  headPool.rotation.z = c.heading;
}

function updateCamera(dt) {
  const c = world.car;
  const cam = R.camera;
  if (mode === 'menu') {
    menuAngle += dt * 0.18;
    const a = c.heading + Math.PI + Math.sin(menuAngle) * 0.9;
    cam.position.set(c.x + Math.sin(a) * 8.5, 2.2, c.z + Math.cos(a) * 8.5);
    cam.lookAt(c.x, 0.9, c.z);
    cam.fov = 55;
    cam.updateProjectionMatrix();
    camHeading = c.heading;
    return;
  }
  // Chase camera: low behind the car, lags a little in turns (like the clip).
  let d = c.heading - camHeading;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  camHeading += d * Math.min(1, dt * 4.2);
  const s01 = Math.min(1, Math.abs(c.speed) / CAR.topSpeed);
  const back = 6.8 + s01 * 1.0;
  const fx = Math.sin(camHeading);
  const fz = Math.cos(camHeading);
  const sx = (Math.random() - 0.5) * shake;
  const sy = (Math.random() - 0.5) * shake;
  const portrait = window.innerHeight > window.innerWidth;
  cam.position.set(c.x - fx * back + sx, 1.9 + s01 * 0.1 + sy + (portrait ? 0.6 : 0), c.z - fz * back);
  cam.lookAt(c.x + fx * 8, 0.95, c.z + fz * 8);
  const fov = (portrait ? 78 : 60) + s01 * 12;
  if (Math.abs(cam.fov - fov) > 0.05) {
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
    cam.updateProjectionMatrix();
  }
  shake = Math.max(0, shake - dt * 2.5);
}

function updateTrafficViews() {
  const c = world.car;
  glows.begin();
  const cs = Math.cos(c.heading);
  const sn = Math.sin(c.heading);
  const braking = lastInput.brake > 0 && c.speed > 0.5;
  for (const [x, y, z] of player.taillights) {
    // Local (x, z) -> world, the group is rotated by heading around Y.
    glows.add(c.x + x * cs + z * sn, y, c.z - x * sn + z * cs, braking ? 1.4 : 0.9, braking ? 0.2 : 0.22, 0.05);
  }
  const far = R.quality.drawDistance;
  world.traffic.forEach((t, k) => {
    const v = trafficViews[k];
    const dist = Math.hypot(t.x - c.x, t.z - c.z);
    v.group.visible = dist < far;
    if (!v.group.visible) return;
    v.group.position.set(t.x, 0, t.z);
    v.group.rotation.y = t.heading;
    if (dist > 260) return;
    const tc = Math.cos(t.heading);
    const ts = Math.sin(t.heading);
    for (const [x, y, z] of v.tail) glows.add(t.x + x * tc + z * ts, y, t.z - x * ts + z * tc, 0.9, 0.08, 0.04);
    for (const [x, y, z] of v.head) glows.add(t.x + x * tc + z * ts, y, t.z - x * ts + z * tc, 0.75, 0.7, 0.6);
  });
  glows.end();
}

function handleEvents(now) {
  for (const ev of world.events) {
    if (ev.type === 'crash' || ev.type === 'wall') {
      if (ev.strength > 3) {
        sound.crash(ev.strength);
        shake = Math.min(0.6, 0.1 + ev.strength * 0.02);
        if (ev.strength > 8) navigator.vibrate?.(40);
      }
    } else if (ev.type === 'arrive') {
      sound.chime();
      sound.say('You have arrived.');
      hud.toast(`<b>Destination reached</b><span>${Math.round(ev.time)} s · ${ev.count} total</span>`, now);
      if (ev.count > settings.best) {
        settings.best = ev.count;
        save();
      }
      announced = '';
    }
  }
  world.events.length = 0;
}

function gpsVoice(now) {
  const nav = world.nav;
  if (!nav) return;
  const key = `${nav.loc?.next}|${nav.instruction}`;
  const word = nav.instruction === 'left' ? 'left' : nav.instruction === 'right' ? 'right' : null;
  if (word && nav.distance < 125 && nav.distance > 60 && announced !== `${key}|far`) {
    announced = `${key}|far`;
    hud.subtitle(`In ${roundDistance(nav.distance)}, turn ${word}`, now);
    sound.say(`In ${Math.round(nav.distance / 10) * 10} meters, turn ${word}.`);
  } else if (word && nav.distance <= 30 && announced !== `${key}|here`) {
    announced = `${key}|here`;
    hud.subtitle(`Here, ${word}`, now);
    sound.say(`Here, ${word}.`);
  } else if (nav.instruction === 'uturn' && announced !== `${key}|u`) {
    announced = `${key}|u`;
    hud.subtitle('Make a U-turn when possible', now);
    sound.say('Make a U-turn when possible.');
  }
}

// ---------- loop ----------
let last = performance.now();
let lastInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const secs = now / 1000;
  if (mode === 'drive') {
    lastInput = input.read(dt);
    stepWorld(world, lastInput, dt);
    handleEvents(secs);
    gpsVoice(secs);
  } else if (mode === 'menu') {
    // Traffic keeps moving behind the menu.
    lastInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    stepWorld(world, lastInput, dt);
    world.events.length = 0;
  }
  const c = world.car;
  player.setBrake(lastInput.brake > 0 && c.speed > 0.5);
  placePlayer(dt);
  updateCamera(dt);
  updateTrafficViews();
  const [px, pz] = world.destPoint;
  beam.position.set(px, 30, pz);
  ring.position.set(px, 0.06, pz);
  ring.scale.setScalar(1 + Math.sin(secs * 3) * 0.08);
  city.update(world.time, R.camera);
  if (mode !== 'menu') hud.update(world, R.camera, secs, dt);
  sound.engine(c.speed, lastInput.throttle, c.drifting, mode === 'drive');
  const s01 = mode === 'drive' ? Math.max(0, (Math.abs(c.speed) - 18) / (CAR.topSpeed - 18)) : 0;
  R.render(s01);
  R.adapt(dt);
}

showMenu();
document.getElementById('loading').remove();
requestAnimationFrame(frame);

// Test hook (used by the browser smoke test only).
window.__game = { world, get mode() { return mode; }, startDrive };

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
