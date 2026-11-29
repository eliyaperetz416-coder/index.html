// Controls. Keyboard: W/↑ gas, S/↓ brake & reverse, A D / ← → steer, Space handbrake (drift).
// Touch: left half of the screen is a steering pad (put a finger down, slide left/right),
// right side has GAS, BRAKE and DRIFT buttons.

export class Input {
  constructor(root) {
    this.keys = new Set();
    this.touchSteer = 0;
    this.gas = false;
    this.brake = false;
    this.drift = false;
    this.steerSmooth = 0;
    this.root = root;
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.buildTouch();
  }

  buildTouch() {
    const root = this.root;
    root.innerHTML = `
      <div class="steer-pad" data-steer><div class="steer-knob"><i></i></div><span>STEER</span></div>
      <button class="pedal drift" data-btn="drift" aria-label="Drift">DRIFT</button>
      <button class="pedal brake" data-btn="brake" aria-label="Brake">BRAKE</button>
      <button class="pedal gas" data-btn="gas" aria-label="Gas">GAS</button>`;
    const pad = root.querySelector('[data-steer]');
    const knob = pad.querySelector('.steer-knob');
    let steerId = null;
    let x0 = 0;
    const range = 70;
    pad.addEventListener('pointerdown', (e) => {
      steerId = e.pointerId;
      x0 = e.clientX;
      pad.setPointerCapture(e.pointerId);
      pad.classList.add('on');
      knob.style.left = `${e.clientX - pad.getBoundingClientRect().left}px`;
      knob.style.top = `${e.clientY - pad.getBoundingClientRect().top}px`;
      e.preventDefault();
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== steerId) return;
      const dx = e.clientX - x0;
      this.touchSteer = Math.max(-1, Math.min(1, dx / range));
      knob.querySelector('i').style.transform = `translateX(${this.touchSteer * 36}px)`;
    });
    const end = (e) => {
      if (e.pointerId !== steerId) return;
      steerId = null;
      this.touchSteer = 0;
      pad.classList.remove('on');
      knob.querySelector('i').style.transform = '';
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
    for (const b of root.querySelectorAll('[data-btn]')) {
      const name = b.dataset.btn;
      const on = (e) => {
        this[name] = true;
        b.classList.add('on');
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
        e.preventDefault();
      };
      const off = () => {
        this[name] = false;
        b.classList.remove('on');
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  /** Current driving input for the simulation. */
  read(dt) {
    const k = this.keys;
    const left = k.has('KeyA') || k.has('ArrowLeft');
    const right = k.has('KeyD') || k.has('ArrowRight');
    let keySteer = (right ? 1 : 0) - (left ? 1 : 0);
    // Keyboard steering eases in so it is not twitchy.
    const target = keySteer !== 0 ? keySteer : 0;
    const rate = keySteer !== 0 ? 4 : 8;
    this.steerSmooth += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerSmooth));
    const steer = Math.abs(this.touchSteer) > 0.01 ? this.touchSteer : this.steerSmooth;
    return {
      throttle: this.gas || k.has('KeyW') || k.has('ArrowUp') ? 1 : 0,
      brake: this.brake || k.has('KeyS') || k.has('ArrowDown') ? 1 : 0,
      steer,
      handbrake: this.drift || k.has('Space'),
    };
  }

  reset() {
    this.gas = this.brake = this.drift = false;
    this.touchSteer = 0;
    this.steerSmooth = 0;
    for (const b of this.root.querySelectorAll('.on')) b.classList.remove('on');
  }
}
