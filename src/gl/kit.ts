// A kit's own page: its part, alone, to turn over. The page loads this only if it can and may draw.
import { Vector3 } from 'three';
import { makePart } from './parts';
import { calm, params } from './can';
import { clamp, lerp, Stage } from './stage';
import { LOOKS } from '../data/looks';
import { snapSound } from '../scripts/sound';
const html = document.documentElement, still = params.has('still');
const canvas = document.querySelector<HTMLCanvasElement>('#part'), look = LOOKS.find((l) => l.slug === canvas?.dataset.kit);
const plain = () => html.classList.remove('live');
if (canvas && look) {
  const part = makePart(look.part, look.color), t = { yaw: still ? -0.5 : -3.4, pitch: 0.16, vy: 0, vp: 0 }, ptr = { x: 0, y: 0, tx: 0, ty: 0 }, d = { on: false, x: 0, y: 0, m: 0 }, off = new Vector3(), v = new Vector3(); let k = still ? 1 : 0.55, kv = 0, rest = -0.5;
  const stage = new Stage(canvas, (dt, time) => {
    ptr.x = lerp(ptr.x, ptr.tx, 1 - Math.exp(-dt * 5)); ptr.y = lerp(ptr.y, ptr.ty, 1 - Math.exp(-dt * 5));
    if (!d.on) { t.yaw += t.vy * dt; t.vy *= Math.exp(-dt * 1.8); t.pitch = lerp(t.pitch, 0.16, 1 - Math.exp(-dt * 1.4)); const home = rest + Math.round((t.yaw - rest) / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(t.vy) < 1.2) t.yaw = lerp(t.yaw, home, still ? 1 : 1 - Math.exp(-dt * 1.6)); }
    kv = (kv + (1 - k) * 130 * dt) * Math.exp(-13 * dt); k += kv * dt; v.addScaledVector(off, -130 * dt).multiplyScalar(Math.exp(-11 * dt)); off.addScaledVector(v, dt);
    const { w, h } = stage.view, tall = ['legs', 'hook', 'claw'].includes(look.part), big = Math.min(h / (tall ? 2.75 : 2.3), w / 2.2) * k;
    part.group.scale.setScalar(big); part.group.position.set(off.x, off.y + (tall ? 0.12 * big : look.part === 'pack' ? -0.12 * big : 0) + (calm || still ? 0 : Math.sin(time * 0.9) * 0.05), off.z); part.group.rotation.set(t.pitch - ptr.y * 0.18, t.yaw + ptr.x * 0.3, 0.07);
    if (part.eyes) { part.eyes.position.x = ptr.x * 0.06; part.eyes.scale.y = !still && time % 4.2 < 0.12 ? 0.12 : 1; }
  }, plain);
  stage.scene.add(part.group);
  addEventListener('pointermove', (e) => { ptr.tx = (e.clientX / innerWidth) * 2 - 1; ptr.ty = 1 - (e.clientY / innerHeight) * 2; if (!d.on) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.m += Math.hypot(dx, dy); t.yaw += dx * 0.009; t.vy = dx * 0.4; if (e.pointerType === 'mouse') t.pitch = clamp(t.pitch + dy * 0.006, -0.9, 1); }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; Object.assign(d, { on: true, x: e.clientX, y: e.clientY, m: 0 }); html.classList.add('dragging'); });
  const up = () => { if (!d.on) return; d.on = false; html.classList.remove('dragging'); if (d.m < 8) { v.set((Math.random() - 0.5) * 6, 5, 3); t.vy = 9; snapSound(0.3); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', () => { d.on = false; html.classList.remove('dragging'); });
  html.classList.add('live'); stage.resize(); stage.start();   // the canvas has its size only now that it shows
  new IntersectionObserver(([en]) => (en!.isIntersecting ? stage.start() : stage.stop())).observe(canvas);
}
