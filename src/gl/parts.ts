// The robot's six parts and the frame they are moulded on, all from simple shapes: no model files to download.
import { BoxGeometry, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Euler, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PartName } from '../data/looks';

type V = [number, number, number];
const plastic = (c: string, rough = 0.34) => new MeshPhysicalMaterial({ color: new Color(c), roughness: rough, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.22 });
const WHITE = '#f2f1ec', DARK = '#1c1d22';

/** Collects shapes by material and merges each lot into one mesh. */
class Kit {
  private lots = new Map<string, BufferGeometry[]>();
  add(mat: 'main' | 'white' | 'dark', g: BufferGeometry, p: V = [0, 0, 0], r: V = [0, 0, 0]) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.applyMatrix4(new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(1, 1, 1)));
    this.lots.set(mat, [...(this.lots.get(mat) ?? []), flat]); return this;
  }
  build(color: string) {
    const g = new Group();
    for (const [mat, list] of this.lots) {
      const m = new Mesh(mergeGeometries(list), plastic(mat === 'main' ? color : mat === 'white' ? WHITE : DARK, mat === 'dark' ? 0.2 : 0.34));
      m.castShadow = m.receiveShadow = true; g.add(m);
    }
    return g;
  }
}
const box = (w: number, h: number, d: number, r = 0.1) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r: number, h: number, s = 36, r2 = r) => new CylinderGeometry(r, r2, h, s);
const cap = (r: number, l: number) => new CapsuleGeometry(r, l, 8, 24);
const ball = (r: number) => new SphereGeometry(r, 32, 20);
const X90: V = [Math.PI / 2, 0, 0], Z90: V = [0, 0, Math.PI / 2];
/** A screw head with its slot. */
const screw = (k: Kit, x: number, y: number, z: number, r = 0.045) => k.add('white', cyl(r, 0.03, 20), [x, y, z], X90).add('dark', new BoxGeometry(r * 1.3, r * 0.3, 0.01), [x, y, z + 0.017], [0, 0, x * 9 + y * 5]);

const makers: Record<PartName, (k: Kit) => void> = {
  head(k) {
    k.add('main', box(1.24, 0.94, 0.96, 0.26)).add('dark', box(0.98, 0.52, 0.16, 0.2), [0, 0.02, 0.43])
      .add('white', cyl(0.2, 0.12), [-0.66, 0, 0], Z90).add('white', cyl(0.2, 0.12), [0.66, 0, 0], Z90).add('main', cyl(0.11, 0.2), [-0.7, 0, 0], Z90).add('main', cyl(0.11, 0.2), [0.7, 0, 0], Z90)
      .add('white', cyl(0.035, 0.34, 16), [0.3, 0.6, 0]).add('main', ball(0.1), [0.3, 0.8, 0]).add('white', cyl(0.09, 0.06), [0.3, 0.48, 0])
      .add('dark', cyl(0.24, 0.16), [0, -0.52, 0]);
    for (const x of [-0.14, -0.05, 0.04]) k.add('dark', new BoxGeometry(0.045, 0.02, 0.3), [x - 0.2, 0.475, -0.05]);
  },
  core(k) {
    k.add('main', box(1.4, 1.22, 0.86, 0.2)).add('white', box(1.02, 0.78, 0.1, 0.12), [0, 0.06, 0.42])
      .add('dark', cyl(0.27, 0.1), [0, 0.1, 0.46], X90).add('main', new TorusGeometry(0.27, 0.045, 14, 48), [0, 0.1, 0.51]).add('white', cyl(0.05, 0.16, 20), [0, 0.1, 0.5], X90)
      .add('dark', cyl(0.24, 0.12), [-0.72, 0.28, 0], Z90).add('dark', cyl(0.24, 0.12), [0.72, 0.28, 0], Z90).add('white', cyl(0.26, 0.1), [0, 0.64, 0]).add('dark', box(1.0, 0.16, 0.6, 0.06), [0, -0.64, 0]);
    // Three sockets round the big one: what the server connects.
    for (const [x, y] of [[-0.36, -0.2], [0, -0.24], [0.36, -0.2]] as const) k.add('dark', box(0.2, 0.08, 0.06, 0.03), [x, y, 0.47]);
    for (const x of [-0.42, 0.42]) screw(k, x, 0.36, 0.48);
  },
  hook(k) {
    k.add('white', ball(0.27), [0, 0.72, 0]).add('main', cap(0.2, 0.36), [0, 0.32, 0]).add('dark', cyl(0.15, 0.4), [0, -0.02, 0], Z90).add('main', cap(0.24, 0.3), [0, -0.38, 0]).add('white', cyl(0.25, 0.08), [0, -0.3, 0])
      .add('dark', cyl(0.13, 0.18), [0, -0.72, 0]).add('white', new TorusGeometry(0.25, 0.075, 18, 48, Math.PI * 1.35), [0, -1.06, 0], [0, 0, -Math.PI * 0.86]);
    k.add('white', ball(0.075), [0.25 * Math.cos(-Math.PI * 0.86), -1.06 + 0.25 * Math.sin(-Math.PI * 0.86), 0]);
    screw(k, 0, 0.36, 0.2); screw(k, 0, -0.42, 0.24);
  },
  claw(k) {
    k.add('white', ball(0.27), [0, 0.72, 0]).add('main', cap(0.2, 0.36), [0, 0.32, 0]).add('dark', cyl(0.15, 0.4), [0, -0.02, 0], Z90).add('main', cap(0.24, 0.3), [0, -0.38, 0]).add('white', cyl(0.25, 0.08), [0, -0.3, 0])
      .add('dark', box(0.42, 0.2, 0.3, 0.08), [0, -0.78, 0]);
    for (const s of [-1, 1]) k.add('white', box(0.13, 0.34, 0.22, 0.05), [s * 0.19, -0.98, 0], [0, 0, s * 0.32]).add('white', box(0.12, 0.26, 0.22, 0.05), [s * 0.17, -1.22, 0], [0, 0, -s * 0.38]);
    screw(k, 0, 0.36, 0.2); screw(k, 0, -0.42, 0.24);
  },
  legs(k) {
    k.add('dark', box(1.02, 0.24, 0.6, 0.1), [0, 0.72, 0]);
    for (const s of [-1, 1]) {
      k.add('white', ball(0.2), [s * 0.34, 0.56, 0]).add('main', cap(0.19, 0.24), [s * 0.34, 0.3, 0]).add('dark', cyl(0.15, 0.36), [s * 0.34, 0.02, 0], Z90).add('main', cap(0.21, 0.24), [s * 0.34, -0.26, 0])
        .add('main', box(0.52, 0.3, 0.86, 0.13), [s * 0.36, -0.66, 0.12]).add('white', box(0.56, 0.12, 0.92, 0.05), [s * 0.36, -0.82, 0.12]).add('dark', box(0.53, 0.05, 0.22, 0.02), [s * 0.36, -0.5, 0.2]);
      screw(k, s * 0.34, 0.3, 0.19);
    }
  },
  pack(k) {
    k.add('main', box(1.12, 1.08, 0.42, 0.14)).add('dark', box(0.94, 0.3, 0.12, 0.08), [0, -0.3, -0.2]).add('dark', box(0.22, 0.7, 0.12, 0.05), [-0.36, 0, 0.22]).add('dark', box(0.22, 0.7, 0.12, 0.05), [0.36, 0, 0.22]);
    // Three small helpers look out of the top.
    for (const x of [-0.34, 0, 0.34]) k.add('white', box(0.28, 0.26, 0.26, 0.08), [x, 0.68 + (x ? 0 : 0.08), 0]).add('dark', box(0.21, 0.11, 0.05, 0.04), [x, 0.69 + (x ? 0 : 0.08), 0.12]).add('dark', box(0.21, 0.11, 0.05, 0.04), [x, 0.69 + (x ? 0 : 0.08), -0.12]);
    for (const x of [-0.38, 0.38]) screw(k, x, 0.3, -0.21);
  },
};

export interface Part { name: PartName; group: Group; eyes?: Group }
export function makePart(name: PartName, color: string): Part {
  const k = new Kit(); makers[name](k);
  const group = k.build(color); let eyes: Group | undefined;
  if (name === 'head') {
    eyes = new Group();
    for (const x of [-0.22, 0.22]) { const e = new Mesh(new CapsuleGeometry(0.062, 0.12, 6, 18), new MeshBasicMaterial({ color: '#fff6d8' })); e.position.set(x, 0, 0); e.scale.z = 0.3; eyes.add(e); }
    eyes.position.set(0, 0.03, 0.515); group.add(eyes);
  }
  return { name, group, eyes };
}

/** Where each part sits on the frame, and where in the robot. */
export const CELL = 2.35;
export const CELLS: Record<PartName, V> = { head: [-CELL, CELL / 2, 0], core: [0, CELL / 2, 0], hook: [CELL, CELL / 2, 0], claw: [-CELL, -CELL / 2, 0], legs: [0, -CELL / 2, 0], pack: [CELL, -CELL / 2, 0] };
export const BODY: Record<PartName, V> = { head: [0, 1.2, 0.02], core: [0, 0, 0], hook: [1.0, -0.42, 0.04], claw: [-1.0, -0.42, 0.04], legs: [0, -1.5, 0], pack: [0, 0.1, -0.64] };

/** The frame: two rows of three, with short gates that hold each part. */
export function makeFrame(color = WHITE) {
  const k = new Kit(), W = CELL * 3, H = CELL * 2, r = 0.075, rod = (len: number, p: V, vertical = false) => k.add('main', new CapsuleGeometry(r, len, 6, 14), p, vertical ? [0, 0, 0] : Z90);
  for (const y of [-H / 2, 0, H / 2]) rod(W, [0, y, 0]);
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) rod(H, [x, 0, 0], true);
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const y of [-H / 2, 0, H / 2]) k.add('main', cyl(0.13, 0.17, 24), [x, y, 0], X90);
  k.add('main', box(1.3, 0.36, 0.1, 0.05), [0, H / 2 + 0.24, 0]).add('main', box(1.3, 0.36, 0.1, 0.05), [0, -H / 2 - 0.24, 0]);
  const frame = k.build(color), gates = {} as Record<PartName, Group>;
  for (const [name, c] of Object.entries(CELLS) as [PartName, V][]) {
    const g = new Kit();
    for (const s of [-1, 1]) g.add('main', cyl(0.045, 0.62, 12, 0.03), [0, s * (CELL / 2 - 0.3), 0], s < 0 ? [Math.PI, 0, 0] : [0, 0, 0]).add('main', cyl(0.045, 0.7, 12, 0.03), [s * (CELL / 2 - 0.34), 0, 0], [0, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2]);
    gates[name] = g.build(color); gates[name].position.set(...c); frame.add(gates[name]);
  }
  return { frame, gates };
}
