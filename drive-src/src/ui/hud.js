// HUD laid out like the clip: waypoint marker + distance at the top centre, GPS card
// ("Turn Left · 100 m" with a pink arrow box) over a small mini-map at the bottom left,
// and a GPS subtitle ("Here, left") at the bottom centre.

import { Vector3 } from 'three';
import { nodePos, forward, right } from '../city/layout.js';

const LABEL = { left: 'Turn Left', right: 'Turn Right', uturn: 'Make a U-turn', straight: 'Continue', arrive: 'Destination' };
const ARROW = {
  left: '<path d="M16 21V11H8" /><path d="M11 7 7 11l4 4" />',
  right: '<path d="M8 21V11h8" /><path d="M13 7l4 4-4 4" />',
  uturn: '<path d="M8 21V10a4 4 0 0 1 8 0v4" /><path d="M13 11l3 3 3-3" />',
  straight: '<path d="M12 21V5" /><path d="M8 9l4-4 4 4" />',
  arrive: '<circle cx="12" cy="10" r="4" /><path d="M12 14v7" />',
};

export const roundDistance = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <button class="pause-btn" data-act="pause" aria-label="Pause"><i></i><i></i></button>
      <div class="waypoint"><svg viewBox="0 0 20 20"><rect x="4" y="4" width="12" height="12" rx="2" /><circle cx="10" cy="10" r="2" /></svg><b>0 m</b></div>
      <div class="score"><svg viewBox="0 0 20 20"><path d="M10 2l2.4 5 5.4.6-4 3.7 1.1 5.4L10 14l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/></svg><b>0</b></div>
      <div class="gps">
        <div class="nav"><div class="nav-text"><b>Turn Left</b><span>100 m</span></div><div class="nav-icon"><svg viewBox="0 0 24 24"></svg></div></div>
        <canvas class="minimap"></canvas>
      </div>
      <div class="subtitle"></div>
      <div class="toast"></div>`;
    this.el = {
      waypoint: root.querySelector('.waypoint'),
      wpText: root.querySelector('.waypoint b'),
      score: root.querySelector('.score b'),
      navTitle: root.querySelector('.nav-text b'),
      navDist: root.querySelector('.nav-text span'),
      navIcon: root.querySelector('.nav-icon svg'),
      map: root.querySelector('.minimap'),
      subtitle: root.querySelector('.subtitle'),
      toast: root.querySelector('.toast'),
    };
    this.ctx = this.el.map.getContext('2d');
    this.lastInstr = '';
    this.subtitleUntil = 0;
    this.toastUntil = 0;
    this.mapTimer = 0;
  }

  update(world, camera, now, dt) {
    const { nav, car } = world;
    if (!nav) return;
    // Waypoint marker: horizontal position from the bearing to the destination.
    const [px, pz] = nav.point;
    const camH = Math.atan2(px - camera.position.x, pz - camera.position.z);
    const dir = camera.getWorldDirection(this._v ?? (this._v = new Vector3()));
    const camYaw = Math.atan2(dir.x, dir.z);
    let rel = camH - camYaw;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const hfov = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    // Positive rel = destination towards +heading = to the left on screen.
    const x = 50 - (rel / (hfov / 2)) * 50;
    this.el.waypoint.style.left = `${Math.max(6, Math.min(94, x))}%`;
    this.el.wpText.textContent = roundDistance(nav.toDest);
    this.el.score.textContent = String(world.delivered);

    const instr = nav.instruction;
    if (instr !== this.lastInstr) {
      this.el.navIcon.innerHTML = ARROW[instr] ?? ARROW.straight;
      this.el.navTitle.textContent = LABEL[instr] ?? '';
      this.lastInstr = instr;
    }
    this.el.navDist.textContent = roundDistance(nav.distance);

    if (now > this.subtitleUntil) this.el.subtitle.classList.remove('show');
    if (now > this.toastUntil) this.el.toast.classList.remove('show');

    this.mapTimer -= dt;
    if (this.mapTimer <= 0) {
      this.mapTimer = 1 / 30;
      this.drawMap(world);
    }
  }

  subtitle(text, now, secs = 2.2) {
    this.el.subtitle.textContent = text;
    this.el.subtitle.classList.add('show');
    this.subtitleUntil = now + secs;
  }

  toast(html, now, secs = 2.6) {
    this.el.toast.innerHTML = html;
    this.el.toast.classList.add('show');
    this.toastUntil = now + secs;
  }

  drawMap(world) {
    const cv = this.el.map;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = this.ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(30, 22, 54, 0.82)';
    g.fillRect(0, 0, w, h);
    const { car, layout, nav } = world;
    const scale = 0.32;
    const cx = w / 2;
    const cy = h * 0.62;
    const [fx, fz] = forward(car.heading);
    const [rx, rz] = right(car.heading);
    const P = (x, z) => {
      const dx = x - car.x;
      const dz = z - car.z;
      return [cx + (dx * rx + dz * rz) * scale, cy - (dx * fx + dz * fz) * scale];
    };
    // Blocks drawn as darker squares, roads are what is left.
    g.fillStyle = 'rgba(12, 8, 26, 0.85)';
    for (const b of layout.blocks) {
      const pts = [P(b.x0, b.z0), P(b.x1, b.z0), P(b.x1, b.z1), P(b.x0, b.z1)];
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < 4; k++) g.lineTo(pts[k][0], pts[k][1]);
      g.closePath();
      g.fill();
    }
    // Route.
    if (nav.route && nav.loc) {
      g.strokeStyle = '#c86bff';
      g.lineWidth = 3.5;
      g.lineJoin = 'round';
      g.beginPath();
      let p = P(car.x, car.z);
      g.moveTo(p[0], p[1]);
      for (const step of nav.route) {
        const [x, z] = nodePos(layout, step.i, step.j);
        p = P(x, z);
        g.lineTo(p[0], p[1]);
      }
      p = P(nav.point[0], nav.point[1]);
      g.lineTo(p[0], p[1]);
      g.stroke();
    }
    // Destination (clamped to the edge when off the map).
    let [dx, dy] = P(nav.point[0], nav.point[1]);
    dx = Math.max(6, Math.min(w - 6, dx));
    dy = Math.max(6, Math.min(h - 6, dy));
    g.fillStyle = '#ff4fb8';
    g.beginPath();
    g.arc(dx, dy, 4.5, 0, Math.PI * 2);
    g.fill();
    // Player arrow.
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(cx, cy - 7);
    g.lineTo(cx + 5, cy + 5);
    g.lineTo(cx, cy + 2.5);
    g.lineTo(cx - 5, cy + 5);
    g.closePath();
    g.fill();
  }
}
