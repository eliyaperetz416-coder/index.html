// Builds the static city meshes from the layout: roads and markings, sidewalks, buildings with
// lit windows, palm trees, street lamps, traffic lights, overhead signs, billboards, neon and an
// elevated freeway. Geometry is merged per material so the whole city is a few dozen draw calls.

import {
  BoxGeometry, PlaneGeometry, CylinderGeometry, BufferGeometry, Float32BufferAttribute, Mesh, Group,
  MeshLambertMaterial, MeshBasicMaterial, InstancedMesh, Object3D, Color, Points, PointsMaterial,
  AdditiveBlending, DoubleSide, TubeGeometry, CatmullRomCurve3, Vector3, Matrix4, SphereGeometry, BackSide,
  DynamicDrawUsage,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORS } from '../config.js';
import { rng, DIRS, neighbour, nodePos, right, laneOffset } from '../city/layout.js';
import { lightFor, stopDistance } from '../sim/traffic.js';
import {
  windowTextures, WINDOW_CELLS, asphaltTexture, glowTexture, lightPoolTexture, frondTexture, signTexture,
  billboardTexture, skyTexture,
} from './textures.js';

const CELL_W = 3.2;
const CELL_H = 3.2;

/** Box with window UVs on the sides (metres -> cells) and a dark roof. */
function buildingBox(cx, cz, w, h, d, r, y0 = 0) {
  const g = new BoxGeometry(w, h, d);
  g.translate(cx, y0 + h / 2, cz);
  const uv = g.attributes.uv;
  const offU = Math.floor(r() * WINDOW_CELLS) / WINDOW_CELLS;
  const offV = Math.floor(r() * WINDOW_CELLS) / WINDOW_CELLS;
  const sizes = [d, d, w, w, w, w];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      if (f === 2 || f === 3) {
        uv.setXY(idx, 0.001, 0.001);
        continue;
      }
      uv.setXY(idx, offU + (uv.getX(idx) * sizes[f]) / (CELL_W * WINDOW_CELLS), offV + (uv.getY(idx) * h) / (CELL_H * WINDOW_CELLS));
    }
  }
  return g;
}

function roundTower(cx, cz, radius, h, r) {
  const g = new CylinderGeometry(radius, radius, h, 20, 1, false);
  g.translate(cx, h / 2, cz);
  const uv = g.attributes.uv;
  const n = g.attributes.normal;
  const circ = 2 * Math.PI * radius;
  const offV = Math.floor(r() * WINDOW_CELLS) / WINDOW_CELLS;
  for (let k = 0; k < uv.count; k++) {
    if (Math.abs(n.getY(k)) > 0.5) uv.setXY(k, 0.001, 0.001);
    else uv.setXY(k, (uv.getX(k) * circ) / (CELL_W * WINDOW_CELLS), offV + (uv.getY(k) * h) / (CELL_H * WINDOW_CELLS));
  }
  return g;
}

/** Flat quad on the ground, from (x0,z0) to (x1,z1), with a vertex colour. */
function groundQuad(list, x0, z0, x1, z1, y, color) {
  const c = new Color(color);
  list.push({ x0, z0, x1, z1, y, c });
}

function quadsGeometry(list) {
  const pos = [];
  const col = [];
  const uv = [];
  for (const q of list) {
    const { x0, z0, x1, z1, y, c } = q;
    pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
    uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

export function buildCity(layout, quality) {
  const root = new Group();
  const r = rng(layout.cfg.seed);
  const { coords, n, curb, outer } = layout;
  const side = layout.cfg.sidewalk;
  const min = coords[0];
  const max = coords[n - 1];
  const dynamic = { lights: [] };

  // ---------- ground ----------
  const asphalt = asphaltTexture();
  asphalt.repeat.set(220, 220);
  const ground = new Mesh(new PlaneGeometry(3000, 3000), new MeshLambertMaterial({ color: COLORS.asphalt, map: asphalt }));
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);

  // Sidewalk plinths (blocks and city edge).
  const plinths = [];
  for (const b of layout.blocks) {
    const g = new BoxGeometry(b.x1 - b.x0, 0.22, b.z1 - b.z0);
    g.translate((b.x0 + b.x1) / 2, 0.11, (b.z0 + b.z1) / 2);
    plinths.push(g);
  }
  const ow = 700;
  for (const [cx, cz, w, d] of [
    [0, outer + ow / 2, 2 * outer + 2 * ow, ow],
    [0, -outer - ow / 2, 2 * outer + 2 * ow, ow],
    [outer + ow / 2, 0, ow, 2 * outer],
    [-outer - ow / 2, 0, ow, 2 * outer],
  ]) {
    const g = new BoxGeometry(w, 0.22, d);
    g.translate(cx, 0.11, cz);
    plinths.push(g);
  }
  root.add(new Mesh(mergeGeometries(plinths), new MeshLambertMaterial({ color: COLORS.sidewalk })));

  // ---------- road markings ----------
  const marks = [];
  const white = 0xb9b4c8;
  const yellow = 0xd9a520;
  const lanes = layout.cfg.lanes;
  const lw = layout.cfg.laneWidth;
  const med = layout.cfg.median;
  for (let a = 0; a < n; a++) {
    for (let s = 0; s < n - 1; s++) {
      const from = coords[s] + curb + 4;
      const to = coords[s + 1] - curb - 4;
      const c = coords[a];
      const addAlong = (off, w, y, color, dash) => {
        // Along Z (vertical road at x = c) and along X (horizontal road at z = c).
        const step = dash ? 9 : to - from;
        const len = dash ? 3 : to - from;
        for (let t = from; t + len <= to + 0.01; t += step) {
          groundQuad(marks, c + off - w / 2, t, c + off + w / 2, t + len, y, color);
          groundQuad(marks, t, c + off - w / 2, t + len, c + off + w / 2, y, color);
        }
      };
      // Double yellow centre line.
      addAlong(-0.25, 0.15, 0.02, yellow, false);
      addAlong(0.25, 0.15, 0.02, yellow, false);
      // Dashed lane lines and solid edge lines.
      for (let k = 1; k < lanes; k++) {
        addAlong(med + lw * k, 0.15, 0.02, white, true);
        addAlong(-(med + lw * k), 0.15, 0.02, white, true);
      }
      addAlong(curb - 0.4, 0.15, 0.02, white, false);
      addAlong(-(curb - 0.4), 0.15, 0.02, white, false);
    }
  }
  // Crosswalks and stop lines at every intersection approach.
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const [x, z] = nodePos(layout, i, j);
      for (let d = 0; d < 4; d++) {
        if (!neighbour(layout, i, j, d)) continue;
        const [fx, fz] = DIRS[d];
        const along = curb + 1.5;
        for (let k = -curb + 0.8; k < curb - 0.8; k += 1.6) {
          // Zebra stripes (long along the road direction).
          const cx = x + fx * along + (fz !== 0 ? k : 0);
          const cz = z + fz * along + (fx !== 0 ? k : 0);
          const hw = fx !== 0 ? 1.4 : 0.35;
          const hd = fz !== 0 ? 1.4 : 0.35;
          groundQuad(marks, cx - hw, cz - hd, cx + hw, cz + hd, 0.021, white);
        }
        // Stop line on the incoming lanes (right side for cars arriving from direction d, i.e. travelling d+2).
        const tr = (d + 2) % 4;
        const [rx, rz] = right((tr * Math.PI) / 2);
        const sx = x + fx * (curb + 3.4);
        const sz = z + fz * (curb + 3.4);
        const a0 = med;
        const a1 = curb - 0.4;
        const p0x = sx + rx * a0;
        const p0z = sz + rz * a0;
        const p1x = sx + rx * a1;
        const p1z = sz + rz * a1;
        groundQuad(marks, Math.min(p0x, p1x) - (fx ? 0.25 : 0), Math.min(p0z, p1z) - (fz ? 0.25 : 0), Math.max(p0x, p1x) + (fx ? 0.25 : 0), Math.max(p0z, p1z) + (fz ? 0.25 : 0), 0.021, white);
      }
    }
  }
  root.add(new Mesh(quadsGeometry(marks), new MeshBasicMaterial({ vertexColors: true })));

  // ---------- street furniture positions ----------
  const lampSpots = []; // [x, z, armDirX, armDirZ]
  const palmSpots = [];
  for (let a = 0; a < n; a++) {
    for (let s = 0; s < n - 1; s++) {
      const from = coords[s] + curb + side + 6;
      const to = coords[s + 1] - curb - side - 6;
      const c = coords[a];
      for (const sgn of [-1, 1]) {
        let k = 0;
        for (let t = from; t <= to; t += 14, k++) {
          const lampHere = k % 3 === (sgn > 0 ? 0 : 1);
          const off = sgn * (curb + 1.0);
          const offPalm = sgn * (curb + 3.2);
          // vertical road (along z)
          if (lampHere) lampSpots.push([c + off, t, -sgn, 0]);
          else if (r() < 0.8) palmSpots.push([c + offPalm, t + (r() - 0.5) * 3]);
          // horizontal road (along x)
          if (lampHere) lampSpots.push([t, c + off, 0, -sgn]);
          else if (r() < 0.8) palmSpots.push([t + (r() - 0.5) * 3, c + offPalm]);
        }
      }
    }
  }

  // ---------- buildings ----------
  const styles = ['warm', 'cool', 'mixed'];
  const bmats = styles.map((st, k) => {
    const t = windowTextures(100 + k * 17, st);
    return new MeshLambertMaterial({ color: 0x9c90c0, map: t.map, emissive: 0xffffff, emissiveMap: t.emissive, emissiveIntensity: 0.95 });
  });
  const bgeo = [[], [], []];
  const neon = { pink: [], cyan: [] };
  const billboards = [];
  // Freeway centre: east of the main boulevard, i.e. on the driver's left when heading +z (as in the clip).
  const freewayX = coords[Math.floor(n / 2)] + curb + side + 9;
  const addBuilding = (x0, z0, x1, z1, hmin, hmax, tallChance) => {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w < 8 || d < 8) return;
    let h = hmin + r() * (hmax - hmin);
    if (r() < tallChance) h = 60 + r() * 90;
    const style = Math.floor(r() * 3);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    if (h > 70 && r() < 0.3 && Math.min(w, d) > 18) {
      bgeo[style].push(roundTower(cx, cz, Math.min(w, d) / 2 - 2, h, r));
      return;
    }
    bgeo[style].push(buildingBox(cx, cz, w, h, d, r));
    // Stepped top on tall ones.
    if (h > 50 && r() < 0.6) bgeo[style].push(buildingBox(cx, cz, w * 0.6, 8 + r() * 18, d * 0.6, r, h));
    // Neon outline / zigzag on low buildings (pink and cyan, like the clip).
    if (h < 26 && r() < 0.45) {
      const col = r() < 0.6 ? 'pink' : 'cyan';
      const y = h + 0.6;
      const pts = [];
      const zig = r() < 0.6;
      const along = w > d;
      const L = along ? w : d;
      const segs = zig ? 6 : 1;
      for (let k = 0; k <= segs; k++) {
        const t = -L / 2 + (L * k) / segs;
        const up = zig ? (k % 2 ? 3 : 0) : 0;
        pts.push(along ? new Vector3(cx + t * 0.9, y + up, z0 - 0.3) : new Vector3(x0 - 0.3, y + up, cz + t * 0.9));
      }
      neon[col].push(new TubeGeometry(new CatmullRomCurve3(pts, false, 'catmullrom', 0), segs * 4, 0.16, 5, false));
    }
    // Billboard on the roof of some mid-size buildings.
    if (h > 14 && h < 40 && r() < 0.18) billboards.push({ x: cx, z: z0 - 0.5, y: h + 4.5, rot: Math.PI, kind: Math.floor(r() * 4) });
  };
  for (const b of layout.blocks) {
    const x0 = b.x0 + side + 1;
    const x1 = b.x1 - side - 1;
    const z0 = b.z0 + side + 1;
    const z1 = b.z1 - side - 1;
    // Leave a strip for the freeway west of the main boulevard.
    const fx0 = freewayX - 10;
    const fx1 = freewayX + 10;
    let bx0 = x0;
    let bx1 = x1;
    if (x1 > fx0 && x0 < fx1) {
      if (fx0 - x0 > x1 - fx1) bx1 = fx0 - 2;
      else bx0 = fx1 + 2;
    }
    const cols = 2 + Math.floor(r() * 2);
    const rows = 2 + Math.floor(r() * 2);
    for (let a = 0; a < cols; a++) {
      for (let c = 0; c < rows; c++) {
        if (r() < 0.12) continue; // plaza / parking lot
        const lx0 = bx0 + ((bx1 - bx0) * a) / cols + 1.5;
        const lx1 = bx0 + ((bx1 - bx0) * (a + 1)) / cols - 1.5;
        const lz0 = z0 + ((z1 - z0) * c) / rows + 1.5;
        const lz1 = z0 + ((z1 - z0) * (c + 1)) / rows - 1.5;
        addBuilding(lx0, lz0, lx1, lz1, 10, 42, 0.16);
      }
    }
  }
  // City edge: a row of buildings just past the ring road, and a far skyline.
  for (let t = min - 40; t < max + 40; t += 32) {
    const depth = 26;
    const o = outer + side + 2;
    addBuilding(t, o, t + 28, o + depth, 14, 50, 0.12);
    addBuilding(t, -o - depth, t + 28, -o, 14, 50, 0.12);
    addBuilding(o, t, o + depth, t + 28, 14, 50, 0.12);
    addBuilding(-o - depth, t, -o, t + 28, 14, 50, 0.12);
  }
  for (let k = 0; k < 70; k++) {
    // Somewhere in a square ring around the city (never inside it).
    const along = (r() * 2 - 1) * (outer + 260);
    const away = (r() < 0.5 ? -1 : 1) * (outer + 75 + r() * 200);
    const swap = r() < 0.5;
    const x = swap ? away : along;
    const z = swap ? along : away;
    const w = 18 + r() * 22;
    addBuilding(x - w / 2, z - w / 2, x + w / 2, z + w / 2, 40, 110, 0.3);
  }
  bgeo.forEach((list, k) => {
    if (list.length) root.add(new Mesh(mergeGeometries(list), bmats[k]));
  });
  const neonMats = { pink: new MeshBasicMaterial({ color: new Color(COLORS.neonPink).multiplyScalar(1.6) }), cyan: new MeshBasicMaterial({ color: new Color(COLORS.neonCyan).multiplyScalar(1.4) }) };
  for (const k of ['pink', 'cyan']) if (neon[k].length) root.add(new Mesh(mergeGeometries(neon[k]), neonMats[k]));
  for (const bb of billboards) {
    const m = new Mesh(new PlaneGeometry(14, 7), new MeshBasicMaterial({ map: billboardTexture(bb.kind), color: 0xcccccc }));
    m.position.set(bb.x, bb.y, bb.z);
    m.rotation.y = bb.rot;
    root.add(m);
  }

  // Billboards on poles beside some roads (facing traffic).
  const poleBillboards = [];
  for (let k = 0; k < 10; k++) {
    const a = Math.floor(r() * n);
    const s = Math.floor(r() * (n - 1));
    const t = (coords[s] + coords[s + 1]) / 2 + (r() - 0.5) * 40;
    const sgn = r() < 0.5 ? -1 : 1;
    const vertical = r() < 0.5;
    const off = sgn * (curb + side + 3);
    const x = vertical ? coords[a] + off : t;
    const z = vertical ? t : coords[a] + off;
    const pole = new Mesh(new CylinderGeometry(0.3, 0.3, 10, 6), new MeshLambertMaterial({ color: 0x2a2440 }));
    pole.position.set(x, 5, z);
    root.add(pole);
    const m = new Mesh(new PlaneGeometry(12, 6), new MeshBasicMaterial({ map: billboardTexture(Math.floor(r() * 4)), color: 0xbbbbbb, side: DoubleSide }));
    m.position.set(x, 12, z);
    m.rotation.y = vertical ? Math.PI / 2 + (sgn > 0 ? 0.35 : -0.35) : sgn > 0 ? Math.PI - 0.35 : 0.35;
    if (vertical) m.rotation.y = sgn > 0 ? -Math.PI / 2 + 0.6 : Math.PI / 2 - 0.6;
    root.add(m);
    poleBillboards.push(m);
  }

  // ---------- elevated freeway (on the left of the main boulevard, like the overpass in the clip) ----------
  {
    const deckY = 9;
    const parts = [];
    const deck = new BoxGeometry(16, 1.2, 2 * outer + 200);
    deck.translate(freewayX, deckY, 0);
    parts.push(deck);
    for (const sx of [-7.7, 7.7]) {
      const wall = new BoxGeometry(0.5, 1.1, 2 * outer + 200);
      wall.translate(freewayX + sx, deckY + 1.15, 0);
      parts.push(wall);
    }
    for (let z = -outer - 90; z <= outer + 90; z += 26) {
      // Pillars only inside blocks (never on a crossing road).
      const onRoad = coords.some((c) => Math.abs(z - c) < curb + side + 1.5);
      if (onRoad) continue;
      const p = new BoxGeometry(2.4, deckY - 0.6, 3);
      p.translate(freewayX, (deckY - 0.6) / 2, z);
      parts.push(p);
    }
    root.add(new Mesh(mergeGeometries(parts), new MeshLambertMaterial({ color: 0x5a4f78 })));
    // Glowing strip lights along the railing.
    const strip = new BoxGeometry(0.12, 0.12, 2 * outer + 200);
    const s1 = strip.clone().translate(freewayX - 7.4, deckY + 1.6, 0);
    const s2 = strip.clone().translate(freewayX + 7.4, deckY + 1.6, 0);
    root.add(new Mesh(mergeGeometries([s1, s2]), new MeshBasicMaterial({ color: 0xffb070 })));
    for (let z = -outer - 90; z <= outer + 90; z += 40) lampSpots.push([freewayX + 7.4, z, -1, 0, deckY + 1.5]);
  }

  // ---------- palms ----------
  const frondTex = frondTexture();
  const trunkGeo = new CylinderGeometry(0.18, 0.32, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const frondParts = [];
  for (let k = 0; k < 9; k++) {
    const p = new PlaneGeometry(4.2, 1.1);
    p.translate(2.1, 0, 0);
    p.rotateX(-Math.PI / 2);
    p.rotateZ(-0.45 - (k % 2) * 0.25); // droop
    p.rotateY((k / 9) * Math.PI * 2);
    frondParts.push(p);
  }
  const frondGeo = mergeGeometries(frondParts);
  const trunkMat = new MeshLambertMaterial({ color: 0x3a2c3c });
  const frondMat = new MeshLambertMaterial({ color: 0x1d3a2a, map: frondTex, alphaTest: 0.5, side: DoubleSide });
  const trunks = new InstancedMesh(trunkGeo, trunkMat, palmSpots.length);
  const fronds = new InstancedMesh(frondGeo, frondMat, palmSpots.length);
  const o = new Object3D();
  palmSpots.forEach(([x, z], k) => {
    const h = 8 + r() * 5;
    o.position.set(x, 0.2, z);
    o.rotation.set((r() - 0.5) * 0.12, r() * 6, (r() - 0.5) * 0.12);
    o.scale.set(1, h, 1);
    o.updateMatrix();
    trunks.setMatrixAt(k, o.matrix);
    o.position.set(x + Math.sin(o.rotation.z) * -h, 0.2 + h, z + Math.sin(o.rotation.x) * h);
    o.scale.set(1, 1, 1);
    o.updateMatrix();
    fronds.setMatrixAt(k, o.matrix);
  });
  root.add(trunks, fronds);

  // ---------- street lamps ----------
  const lampGeo = (() => {
    const pole = new CylinderGeometry(0.12, 0.16, 9, 6);
    pole.translate(0, 4.5, 0);
    const arm = new BoxGeometry(2.6, 0.14, 0.14);
    arm.translate(1.3, 8.9, 0);
    const head = new BoxGeometry(0.9, 0.22, 0.4);
    head.translate(2.5, 8.75, 0);
    return mergeGeometries([pole, arm, head]);
  })();
  const lamps = new InstancedMesh(lampGeo, new MeshLambertMaterial({ color: 0x2c2640 }), lampSpots.length);
  const glowPos = [];
  const glowCol = [];
  const poolQuads = [];
  const warm = new Color(COLORS.lampGlow);
  lampSpots.forEach(([x, z, ax, az, y0 = 0], k) => {
    o.position.set(x, y0, z);
    o.rotation.set(0, Math.atan2(-az, ax), 0);
    o.scale.set(1, 1, 1);
    o.updateMatrix();
    lamps.setMatrixAt(k, o.matrix);
    const hx = x + ax * 2.5;
    const hz = z + az * 2.5;
    glowPos.push(hx, y0 + 8.6, hz);
    glowCol.push(warm.r, warm.g, warm.b);
    if (!y0) poolQuads.push({ x0: hx - 7, z0: hz - 7, x1: hx + 7, z1: hz + 7, y: 0.03, c: new Color(0xffb27a) });
  });
  root.add(lamps);
  const pools = new Mesh(quadsGeometry(poolQuads), new MeshBasicMaterial({ map: lightPoolTexture(), vertexColors: true, transparent: true, opacity: 0.42, blending: AdditiveBlending, depthWrite: false }));
  root.add(pools);

  // ---------- traffic lights ----------
  const heads = []; // { i, j, d, x, y, z, fx, fz }
  const tlParts = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const [x, z] = nodePos(layout, i, j);
      for (let d = 0; d < 4; d++) {
        // Cars travelling in direction d arrive from the neighbour at d+2.
        if (!neighbour(layout, i, j, (d + 2) % 4)) continue;
        const [fx, fz] = DIRS[d];
        const [rx, rz] = right((d * Math.PI) / 2);
        // Pole on the far-right corner, arm reaching left over the lanes.
        const px = x + fx * (curb + 2) + rx * (curb + 1.2);
        const pz = z + fz * (curb + 2) + rz * (curb + 1.2);
        const pole = new CylinderGeometry(0.18, 0.22, 7.2, 6);
        pole.translate(px, 3.6, pz);
        tlParts.push(pole);
        const armLen = curb;
        const arm = new BoxGeometry(Math.abs(rx) * armLen + 0.2, 0.2, Math.abs(rz) * armLen + 0.2);
        arm.translate(px - rx * armLen * 0.5, 7, pz - rz * armLen * 0.5);
        tlParts.push(arm);
        for (const lane of [0.35, 0.75]) {
          const hx = px - rx * armLen * lane;
          const hz = pz - rz * armLen * lane;
          const box = new BoxGeometry(Math.abs(fz) * 0.55 + Math.abs(fx) * 0.45, 1.5, Math.abs(fx) * 0.55 + Math.abs(fz) * 0.45);
          box.translate(hx, 6.1, hz);
          tlParts.push(box);
          heads.push({ i, j, d, x: hx - fx * 0.3, y: 6.1, z: hz - fz * 0.3 });
        }
      }
    }
  }
  root.add(new Mesh(mergeGeometries(tlParts), new MeshLambertMaterial({ color: 0x1f1b2e })));
  const bulbs = new InstancedMesh(new SphereGeometry(0.2, 8, 6), new MeshBasicMaterial({ color: 0xffffff }), heads.length);
  bulbs.instanceMatrix.setUsage(DynamicDrawUsage);
  root.add(bulbs);
  const tlGlowStart = glowPos.length / 3;
  for (const h of heads) {
    glowPos.push(h.x, h.y, h.z);
    glowCol.push(0, 1, 0.5);
  }

  // ---------- overhead signs (gantries) ----------
  const names = [['Palmera Ave', 'Downtown'], ['Neon Blvd', 'Exit 4'], ['Harbor Dr', 'Marina'], ['Coral Way', 'Beach'], ['Sunset St', 'Airport'], ['Ocean Loop', 'Pier 9'], ['Bay Rd', 'Midtown'], ['Flamingo Ave', 'Arts District']];
  const arrows = ['↑', '↖', '↗', '↑'];
  const gantryParts = [];
  for (let k = 0; k < 16; k++) {
    const i = Math.floor(r() * n);
    const j = Math.floor(r() * n);
    const d = Math.floor(r() * 4);
    const b = neighbour(layout, i, j, d);
    if (!b) continue;
    const [x, z] = nodePos(layout, i, j);
    const [fx, fz] = DIRS[d];
    const [rx, rz] = right((d * Math.PI) / 2);
    const t = layout.cfg.spacing * (0.45 + r() * 0.2);
    const gx = x + fx * t;
    const gz = z + fz * t;
    for (const sgn of [-1, 1]) {
      const p = new BoxGeometry(0.4, 8, 0.4);
      p.translate(gx + rx * sgn * (curb + 0.8), 4, gz + rz * sgn * (curb + 0.8));
      gantryParts.push(p);
    }
    const beam = new BoxGeometry(Math.abs(rx) * (2 * curb + 2) + 0.4, 0.5, Math.abs(rz) * (2 * curb + 2) + 0.4);
    beam.translate(gx, 7.8, gz);
    gantryParts.push(beam);
    for (const lane of [0.3, 0.72]) {
      const nm = names[Math.floor(r() * names.length)];
      const m = new Mesh(new PlaneGeometry(6.2, 3.1), new MeshLambertMaterial({ map: signTexture(nm, arrows[Math.floor(r() * arrows.length)]), emissive: 0xffffff, emissiveIntensity: 0.25, emissiveMap: null }));
      m.position.set(gx + rx * curb * lane - fx * 0.3, 7.9, gz + rz * curb * lane - fz * 0.3);
      m.rotation.y = Math.atan2(-fx, -fz);
      root.add(m);
    }
  }
  if (gantryParts.length) root.add(new Mesh(mergeGeometries(gantryParts), new MeshLambertMaterial({ color: 0x2a2540 })));

  // ---------- glows (lamps + traffic lights) ----------
  const glowGeo = new BufferGeometry();
  glowGeo.setAttribute('position', new Float32BufferAttribute(glowPos, 3));
  glowGeo.setAttribute('color', new Float32BufferAttribute(glowCol, 3));
  const glows = new Points(glowGeo, new PointsMaterial({ size: 5.5, map: glowTexture(true), vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true }));
  glows.frustumCulled = false;
  root.add(glows);

  // ---------- sky ----------
  const sky = new Mesh(new SphereGeometry(1500, 24, 16), new MeshBasicMaterial({ map: skyTexture(), side: BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  root.add(sky);
  // Stars.
  const starPos = [];
  for (let k = 0; k < 260; k++) {
    const a = r() * Math.PI * 2;
    const e = 0.25 + r() * 1.1;
    starPos.push(Math.cos(a) * Math.cos(e) * 1400, Math.sin(e) * 1400, Math.sin(a) * Math.cos(e) * 1400);
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new Float32BufferAttribute(starPos, 3));
  const stars = new Points(starGeo, new PointsMaterial({ size: 2, color: 0xd8d0ff, fog: false, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
  root.add(stars);

  // ---------- per-frame updates (traffic light colours, sky follows the camera) ----------
  const red = new Color(1.0, 0.12, 0.1);
  const amber = new Color(1.0, 0.6, 0.05);
  const green = new Color(0.1, 1.0, 0.55);
  const tmp = new Matrix4();
  const colAttr = glowGeo.attributes.color;
  let lastKey = '';
  function update(time, camera) {
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    const key = Math.floor(time * 4);
    if (key === lastKey) return;
    lastKey = key;
    heads.forEach((h, k) => {
      const st = lightFor(layout, h.i, h.j, h.d, time);
      const y = st === 'red' ? h.y + 0.45 : st === 'yellow' ? h.y : h.y - 0.45;
      tmp.makeTranslation(h.x, y, h.z);
      bulbs.setMatrixAt(k, tmp);
      const c = st === 'red' ? red : st === 'yellow' ? amber : green;
      bulbs.setColorAt(k, c);
      colAttr.setXYZ(tlGlowStart + k, c.r, c.g, c.b);
      glowGeo.attributes.position.setY(tlGlowStart + k, y);
    });
    bulbs.instanceMatrix.needsUpdate = true;
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    colAttr.needsUpdate = true;
    glowGeo.attributes.position.needsUpdate = true;
  }
  update(0, { position: new Vector3() });
  return { root, update, dynamic };
}

export { stopDistance, laneOffset };
