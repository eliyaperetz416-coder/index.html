// WebGL renderer, scene, camera and the post effects that give the clip its look:
// bloom on every light, a purple colour grade with lifted blacks, a vignette and a radial
// speed blur that grows with speed.

import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, SRGBColorSpace, Mesh, BoxGeometry, MeshBasicMaterial,
  BackSide, Color, Fog, ACESFilmicToneMapping, Vector2, HemisphereLight, DirectionalLight,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY, COLORS } from '../config.js';

export function resolveQuality(name) {
  if (name === 'auto' || !QUALITY[name]) {
    const touch = matchMedia('(pointer: coarse)').matches;
    const key = touch ? 'medium' : 'high';
    return { name: key, auto: true, ...QUALITY[key] };
  }
  return { name, ...QUALITY[name] };
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    speed: { value: 0 },
    tint: { value: new Color(0.62, 0.34, 0.95) },
    lift: { value: 0.085 },
    resolution: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float speed;
    uniform vec3 tint;
    uniform float lift;
    varying vec2 vUv;
    void main() {
      vec2 c = vec2(0.5, 0.56);
      vec2 d = vUv - c;
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      // Radial speed blur, stronger towards the edges.
      float amt = speed * 0.06 * smoothstep(0.08, 0.6, length(d));
      if (amt > 0.0005) {
        vec3 acc = col;
        for (int i = 1; i <= 6; i++) acc += texture2D(tDiffuse, vUv - d * amt * float(i) / 6.0).rgb;
        col = acc / 7.0;
      }
      // Purple grade: tint the shadows and mids, lift the blacks (hazy look of the clip).
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * tint * 1.45, 0.35 * (1.0 - smoothstep(0.0, 1.2, l)));
      col += tint * lift;
      // Vignette.
      float v = smoothstep(0.95, 0.35, length(d * vec2(1.0, 0.85)));
      col *= mix(0.72, 1.0, v);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Renderer {
  constructor(container, quality) {
    this.renderer = new WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.id = 'gl';
    container.appendChild(this.renderer.domElement);
    this.scene = new Scene();
    this.scene.background = new Color(COLORS.fog);
    this.camera = new PerspectiveCamera(62, 1, 0.3, 2000);
    this.scene.add(new HemisphereLight(0x9a7cff, 0x2a1640, 1.5));
    const moon = new DirectionalLight(0xc0a0ff, 1.1);
    moon.position.set(-0.4, 1, -0.6);
    this.scene.add(moon);
    this.buildEnvironment();
    this.setQuality(quality);
    window.addEventListener('resize', () => this.resize());
  }

  setQuality(quality) {
    this.quality = quality;
    this.scene.fog = new Fog(COLORS.fog, 40, quality.drawDistance);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (quality.bloom || quality.grade) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      if (quality.bloom) {
        this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.95, 0.55, 0.62);
        this.composer.addPass(this.bloom);
      }
      if (quality.grade) {
        this.grade = new ShaderPass(GradeShader);
        this.composer.addPass(this.grade);
      }
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  /** Reflection map for the car paint: a purple-blue room with a few bright city "windows". */
  buildEnvironment() {
    const scene = new Scene();
    scene.background = new Color(0x221446);
    const room = new Mesh(new BoxGeometry(20, 20, 20), new MeshBasicMaterial({ color: 0x2a1a5a, side: BackSide }));
    scene.add(room);
    const panel = (color, w, h, d, x, y, z) => {
      const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color }));
      m.position.set(x, y, z);
      scene.add(m);
    };
    panel(0x6a4ab8, 16, 0.2, 16, 0, 9, 0);
    panel(0xff7ad0, 0.2, 2, 12, -9, 1, 0);
    panel(0x7ae0ff, 0.2, 2, 12, 9, 1, 0);
    panel(0xffc890, 4, 1, 0.2, -4, 3, 9);
    panel(0xffc890, 4, 1, 0.2, 4, 4, -9);
    panel(0x120a24, 20, 0.2, 20, 0, -9.5, 0);
    const pm = new PMREMGenerator(this.renderer);
    this.envMap = pm.fromScene(scene, 0.03).texture;
    pm.dispose();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Adaptive resolution: lower the pixel ratio when frames are slow, raise it when fast. */
  adapt(dt) {
    this.frames = (this.frames ?? 0) + 1;
    this.frameTime = (this.frameTime ?? 0) + dt;
    if (this.frameTime < 2) return;
    const avg = this.frameTime / this.frames;
    this.frames = 0;
    this.frameTime = 0;
    const max = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    const cur = this.renderer.getPixelRatio();
    let next = cur;
    if (avg > 1 / 45 && cur > 0.75) next = Math.max(0.75, cur - 0.25);
    else if (avg < 1 / 58 && cur < max) next = Math.min(max, cur + 0.25);
    if (next !== cur) {
      this.renderer.setPixelRatio(next);
      this.resize();
    }
  }

  render(speed01 = 0) {
    if (this.grade) this.grade.uniforms.speed.value = speed01;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
