// Car models built from simple shapes (OUR DESIGN: no real car brands or models).
// Player: a low silver supercar with full-width orange-red LED tail strips, as in the clip.
// Traffic: sedans, SUVs, a red sports car, taxis and coupes.

import {
  Shape, ExtrudeGeometry, BoxGeometry, CylinderGeometry, PlaneGeometry, Mesh, Group, MeshStandardMaterial,
  MeshBasicMaterial, Color, Float32BufferAttribute, BufferGeometry, Points, PointsMaterial, AdditiveBlending,
  DynamicDrawUsage,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ledTexture, glowTexture, lightPoolTexture } from './textures.js';

/** Side profile [length, height] points (front = +length) extruded to `width`, centred. */
function profile(pts, width, bevel = 0.06) {
  const s = new Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) s.lineTo(pts[k][0], pts[k][1]);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2 - bevel, 0, 0);
  return g.index ? g.toNonIndexed() : g;
}

function paint(g, color) {
  const c = new Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

const ni = (g) => (g.index ? g.toNonIndexed() : g);

function wheels(list, halfTrack, front, rear, radius, width) {
  for (const [x, z] of [[-halfTrack, front], [halfTrack, front], [-halfTrack, rear], [halfTrack, rear]]) {
    const w = ni(new CylinderGeometry(radius, radius, width, 14));
    w.rotateZ(Math.PI / 2);
    w.translate(x, radius, z);
    list.push(paint(w, 0x0c0b12));
    const rim = ni(new CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 10));
    rim.rotateZ(Math.PI / 2);
    rim.translate(x, radius, z);
    list.push(paint(rim, 0x55525e));
  }
}

let shared;
function sharedMaterials(envMap) {
  if (shared) return shared;
  shared = {
    glow: glowTexture(false),
    blob: lightPoolTexture(),
    lights: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  return shared;
}

function blobShadow(len, width) {
  const s = sharedMaterials();
  const m = new Mesh(new PlaneGeometry(width * 1.5, len * 1.35), new MeshBasicMaterial({ color: 0x000000, alphaMap: s.blob, transparent: true, opacity: 0.75, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}

/** The player's car. Returns { group, setBrake(on), taillightPoints: [[x,y,z]...] }. */
export function buildPlayerCar(envMap) {
  const s = sharedMaterials();
  const group = new Group();
  const body = profile(
    [
      [-2.3, 0.3],
      [2.1, 0.3],
      [2.32, 0.42],
      [2.3, 0.56],
      [1.25, 0.8],
      [0.4, 1.1],
      [-0.55, 1.12],
      [-1.5, 0.96],
      [-2.2, 0.82],
      [-2.32, 0.76],
      [-2.34, 0.42],
    ],
    2.05,
    0.08,
  );
  const silver = new MeshStandardMaterial({ color: 0xf2f3fa, metalness: 0.8, roughness: 0.22, envMap, envMapIntensity: 2.2 });
  group.add(new Mesh(body, silver));
  const glass = profile(
    [
      [1.05, 0.84],
      [0.38, 1.13],
      [-0.55, 1.15],
      [-1.3, 1.02],
      [-1.35, 0.9],
    ],
    1.32,
    0.05,
  );
  const glassMat = new MeshStandardMaterial({ color: 0x14121f, metalness: 0.9, roughness: 0.08, envMap, envMapIntensity: 1.6 });
  group.add(new Mesh(glass, glassMat));
  // Engine cover louvres (dark X on the rear deck, as seen from behind in the clip).
  const darkParts = [];
  for (const sgn of [-1, 1]) {
    const bar = ni(new BoxGeometry(0.12, 0.04, 1.2));
    bar.rotateY(sgn * 0.5);
    bar.translate(0, 0.94, -1.8);
    darkParts.push(paint(bar, 0x1a1824));
  }
  // Rear wing + struts, diffuser, side intakes.
  const wing = ni(new BoxGeometry(1.9, 0.06, 0.38));
  wing.translate(0, 1.02, -2.12);
  darkParts.push(paint(wing, 0x1f1d2a));
  for (const x of [-0.55, 0.55]) {
    const st = ni(new BoxGeometry(0.06, 0.2, 0.12));
    st.translate(x, 0.9, -2.08);
    darkParts.push(paint(st, 0x1f1d2a));
  }
  const diff = ni(new BoxGeometry(1.7, 0.2, 0.3));
  diff.translate(0, 0.32, -2.2);
  darkParts.push(paint(diff, 0x111018));
  for (const x of [-1.0, 1.0]) {
    const intake = ni(new BoxGeometry(0.04, 0.22, 0.8));
    intake.translate(x, 0.65, -0.7);
    darkParts.push(paint(intake, 0x0e0d14));
  }
  wheels(darkParts, 0.88, 1.42, -1.48, 0.37, 0.32);
  group.add(new Mesh(mergeGeometries(darkParts), new MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.5, envMap })));

  // LED tail strip (texture with dots) + plate light + headlights.
  const ledMat = new MeshBasicMaterial({ map: ledTexture(), color: new Color(1.6, 1.4, 1.3), toneMapped: false });
  const led = new Mesh(new PlaneGeometry(1.9, 0.12), ledMat);
  led.position.set(0, 0.66, -2.43);
  led.rotation.y = Math.PI;
  group.add(led);
  const plate = new Mesh(new PlaneGeometry(0.5, 0.12), new MeshBasicMaterial({ color: new Color(1.1, 1.1, 1.1), toneMapped: false }));
  plate.position.set(0, 0.47, -2.43);
  plate.rotation.y = Math.PI;
  group.add(plate);
  const front = [];
  for (const x of [-0.72, 0.72]) {
    const h = ni(new BoxGeometry(0.42, 0.05, 0.05));
    h.translate(x, 0.6, 2.3);
    front.push(paint(h, new Color(1.6, 1.6, 1.8)));
  }
  group.add(new Mesh(mergeGeometries(front), s.lights));
  group.add(blobShadow(4.6, 2.0));
  return {
    group,
    setBrake(on) {
      const k = on ? 2.6 : 1.3;
      ledMat.color.setRGB(k, k * 0.85, k * 0.8);
    },
    taillights: [[-0.8, 0.66, -2.5], [-0.45, 0.66, -2.5], [0.45, 0.66, -2.5], [0.8, 0.66, -2.5]],
    headlights: [[-0.72, 0.6, 2.3], [0.72, 0.6, 2.3]],
  };
}

const KIND = {
  sedan: { L: 4.6, W: 1.85, h: 0.78, cab: [0.9, -1.2, 0.58], ride: 0.22 },
  taxi: { L: 4.6, W: 1.85, h: 0.78, cab: [0.9, -1.2, 0.58], ride: 0.22 },
  suv: { L: 4.8, W: 1.95, h: 1.0, cab: [1.2, -2.0, 0.72], ride: 0.32 },
  sports: { L: 4.4, W: 1.9, h: 0.62, cab: [0.6, -1.0, 0.5], ride: 0.18 },
  coupe: { L: 4.3, W: 1.8, h: 0.7, cab: [0.7, -1.1, 0.52], ride: 0.2 },
};

const geoCache = new Map();
function trafficGeometry(kind) {
  if (geoCache.has(kind)) return geoCache.get(kind);
  const k = KIND[kind];
  const hl = k.L / 2;
  const y0 = k.ride;
  const y1 = y0 + k.h;
  const bodyPts = [
    [-hl, y0],
    [hl, y0],
    [hl + 0.05, y0 + k.h * 0.55],
    [hl - 0.5, y1],
    [-hl + 0.4, y1],
    [-hl, y1 - 0.12],
  ];
  const parts = [paint(profile(bodyPts, k.W, 0.07), 0xffffff)];
  const [cf, cr, ch] = k.cab;
  const cab = profile(
    [
      [cf + 0.5, y1],
      [cf - 0.15, y1 + ch],
      [cr + 0.3, y1 + ch],
      [cr - 0.25, y1],
    ],
    k.W - 0.18,
    0.05,
  );
  parts.push(paint(cab, 0x15131d));
  if (kind === 'taxi') {
    const sign = ni(new BoxGeometry(0.7, 0.2, 0.3));
    sign.translate(0, y1 + ch + 0.1, (cf + cr) / 2);
    parts.push(paint(sign, 0xffffff));
  }
  wheels(parts, k.W / 2 - 0.12, hl - 0.85, -hl + 0.85, 0.34, 0.26);
  const body = mergeGeometries(parts);
  const lights = [];
  for (const x of [-k.W / 2 + 0.3, k.W / 2 - 0.3]) {
    const t = ni(new BoxGeometry(0.42, 0.12, 0.05));
    t.translate(x, y0 + k.h * 0.7, -hl - 0.01);
    lights.push(paint(t, new Color(2.2, 0.15, 0.08)));
    const h = ni(new BoxGeometry(0.38, 0.12, 0.05));
    h.translate(x, y0 + k.h * 0.55, hl + 0.06);
    lights.push(paint(h, new Color(2.2, 2.1, 1.8)));
  }
  const res = {
    body,
    lights: mergeGeometries(lights),
    tail: [[-k.W / 2 + 0.3, y0 + k.h * 0.7, -hl - 0.1], [k.W / 2 - 0.3, y0 + k.h * 0.7, -hl - 0.1]],
    head: [[-k.W / 2 + 0.3, y0 + k.h * 0.55, hl + 0.15], [k.W / 2 - 0.3, y0 + k.h * 0.55, hl + 0.15]],
    L: k.L,
    W: k.W,
  };
  geoCache.set(kind, res);
  return res;
}

/** A traffic car mesh group for a traffic sim car. */
export function buildTrafficCar(car, envMap) {
  const s = sharedMaterials();
  const g = trafficGeometry(car.kind);
  const group = new Group();
  const mat = new MeshStandardMaterial({ color: car.color, vertexColors: true, metalness: 0.6, roughness: 0.35, envMap, envMapIntensity: 1.1 });
  group.add(new Mesh(g.body, mat));
  group.add(new Mesh(g.lights, s.lights));
  group.add(blobShadow(g.L, g.W));
  return { group, tail: g.tail, head: g.head };
}

/** One Points object for all car light glows, refreshed every frame. */
export function carGlows(max) {
  const s = sharedMaterials();
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(max * 3), 3).setUsage(DynamicDrawUsage));
  geo.setAttribute('color', new Float32BufferAttribute(new Float32Array(max * 3), 3).setUsage(DynamicDrawUsage));
  const pts = new Points(geo, new PointsMaterial({ size: 2.2, map: s.glow, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  pts.frustumCulled = false;
  let n = 0;
  return {
    object: pts,
    begin() {
      n = 0;
    },
    add(x, y, z, r, gr, b) {
      if (n >= max) return;
      geo.attributes.position.setXYZ(n, x, y, z);
      geo.attributes.color.setXYZ(n, r, gr, b);
      n++;
    },
    end() {
      geo.setDrawRange(0, n);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
