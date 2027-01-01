// Renderer, light and camera shared by the home page and the kit pages.
import { NeutralToneMapping, DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { params } from './can';
import { Pace, rememberSlow } from './pace';

export const FOV = 28, CAM = 13;
export class Stage {
  renderer: WebGLRenderer; scene = new Scene(); camera = new PerspectiveCamera(FOV, 1, 0.1, 80);
  w = 1; h = 1; view = { w: 1, h: 1 }; private cap = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 2 : 1.75);
  private pace = new Pace(); private last = 0; private raf = 0;
  constructor(public canvas: HTMLCanvasElement, private step: (dt: number, time: number) => void, private onLost: () => void) {
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1.04; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.setClearColor(0, 0); r.localClippingEnabled = true;
    const pm = new PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; this.scene.environmentIntensity = 0.5; pm.dispose();
    const key = new DirectionalLight('#fff4e6', 2.5); key.position.set(4.5, 7, 7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 5;
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 });
    this.scene.add(key, new HemisphereLight('#ffffff', '#b9bccb', 0.75));
    this.camera.position.z = CAM; this.resize();
    addEventListener('resize', () => this.resize());
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.end(); }, { once: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
  }
  resize() {
    this.w = this.canvas.clientWidth || innerWidth; this.h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(this.cap); this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    const vh = 2 * Math.tan((FOV * Math.PI) / 360) * CAM; this.view = { w: vh * this.camera.aspect, h: vh };
  }
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame); const ms = now - this.last; this.last = now;
    const v = this.pace.frame(ms, this.cap <= 0.8);
    if (v === 'stop' && !params.has('3d')) { rememberSlow(); this.end(); return; }
    if (v === 'lower' || v === 'lowest') { this.cap = v === 'lowest' ? 0.8 : Math.max(0.8, this.cap * 0.82); this.resize(); }
    this.step(Math.min(0.05, Math.max(0.001, ms / 1000)), now / 1000); this.renderer.render(this.scene, this.camera);
  };
  start() { if (!this.raf && !this.ended) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } }
  private ended = false;
  /** Over for this visit: the pictures take the place. */
  private end() { this.stop(); this.ended = true; this.onLost(); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
