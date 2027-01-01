// The home page's story: parts on a frame, each snapped off in its own colour, then put together into a robot.
// The page scrolls as any page does; everything here is worked out from where it stands.
import { BoxGeometry, Color, EdgesGeometry, Group, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Plane, PlaneGeometry, Quaternion, Raycaster, ShadowMaterial, Vector2, Vector3, type Material, type Object3D } from 'three';
import { BODY, CELLS, makeFrame, makePart } from './parts';
import { calm, params } from './can';
import { clamp, lerp, ss, Stage } from './stage';
import { LOOKS } from '../data/looks';
import { snapSound } from '../scripts/sound';

const html = document.documentElement, still = params.has('still');
const plain = () => { const now = Number(html.dataset.now ?? 0); html.classList.remove('live'); html.classList.add('plain'); if (now > 0) document.querySelectorAll('[data-beat]')[now]?.scrollIntoView(); };

function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#stage')!, floods = [...document.querySelectorAll<HTMLElement>('.flood')], secs = [...document.querySelectorAll<HTMLElement>('[data-beat]')];
  const panels = secs.map((s) => s.querySelector<HTMLElement>('.panel')!), N = LOOKS.length, ticks = [...document.querySelectorAll<HTMLElement>('.ticks a')];
  const spin = new Group(), body = new Group(), { frame, gates } = makeFrame();
  const parts = LOOKS.map((l) => makePart(l.part, l.color));
  // Each part follows its place on a spring, so it snaps and settles; a push (a click) goes through the same spring.
  const st = parts.map(() => ({ p: new Vector3(), v: new Vector3(), r: new Vector3(), w: new Vector3(), s: 1, sv: 0, on: false, snapped: false }));
  const stage = new Stage(canvas, step, plain), narrow = () => stage.w / stage.h < 0.85 || across.matches || params.has('center');
  // Where the panel takes the whole width the part stands above it. The same widths stand in global.css.
  const across = matchMedia('(max-width: 559px), (max-width: 859px) and (min-height: 521px)');
  stage.scene.add(spin); spin.add(frame, body); parts.forEach((p) => body.add(p.group));
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.2 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; stage.scene.add(floor);
  const eyeMat = parts[0]!.eyes!.children.map((e) => (e as Mesh).material as MeshBasicMaterial), OFF = new Color('#3a3c44'), LIT = new Color('#fff3c4');

  // ---- the opening: everything is drawn as a blueprint first, then an edge sweeps across and leaves solid plastic behind it
  const solid = new Plane(new Vector3(-1, 0, 0), 99), drawn = new Plane(new Vector3(1, 0, 0), 99), pen = (opacity: number) => new LineBasicMaterial({ color: '#14110f', transparent: true, opacity, clippingPlanes: [drawn] }), thick = pen(0.42), thin = pen(0.2), lines: LineSegments[] = [];
  const blueprint = (o: Object3D, ink: LineBasicMaterial, angle: number) => { const found: Mesh[] = []; o.traverse((x) => { if ((x as Mesh).isMesh) found.push(x as Mesh); }); for (const m of found) { (m.material as Material).clippingPlanes = [solid]; if (still || calm) continue; const l = new LineSegments(new EdgesGeometry(m.geometry, angle), ink); m.add(l); lines.push(l); } };
  blueprint(frame, thin, 24); parts.forEach((p) => blueprint(p.group, thick, 9));

  // ---- crumbs of plastic that fly when a part snaps off
  const CR = 120, crumbs = new InstancedMesh(new BoxGeometry(0.09, 0.09, 0.05), new MeshStandardMaterial({ roughness: 0.4 }), CR), bits = Array.from({ length: CR }, () => ({ p: new Vector3(), v: new Vector3(), r: 0, w: 0, life: 0, s: 1 })), cm = new Matrix4(), cq = new Quaternion(), cs = new Vector3(), axis = new Vector3(0.5, 0.7, 0.5).normalize(); let nextBit = 0, flying = false;
  crumbs.frustumCulled = false; crumbs.visible = false; for (let i = 0; i < CR; i++) crumbs.setColorAt(i, new Color(LOOKS[0].color)); stage.scene.add(crumbs);
  const spray = (at: Vector3, color: string, n: number) => {
    if (calm || still) return; const a = new Color(color), b = new Color('#f2f1ec');
    for (let i = 0; i < n; i++) { const k = nextBit++ % CR, c = bits[k]!, th = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5; c.p.copy(at); c.v.set(Math.cos(th) * sp, Math.sin(th) * sp + 2, (Math.random() - 0.3) * 6); c.r = Math.random() * 6; c.w = (Math.random() - 0.5) * 24; c.life = 1.1 + Math.random() * 0.5; c.s = 0.5 + Math.random() * 1.3; crumbs.setColorAt(k, i % 3 ? a : b); }
    crumbs.instanceColor!.needsUpdate = true; flying = crumbs.visible = true;
  };
  const fly = (dt: number) => { if (!flying) return; flying = false; bits.forEach((c, i) => { c.life -= dt; if (c.life > 0) { flying = true; c.v.y -= 13 * dt; c.p.addScaledVector(c.v, dt); c.r += c.w * dt; } cm.compose(c.p, cq.setFromAxisAngle(axis, c.r), cs.setScalar(c.life > 0 ? c.s * Math.min(1, c.life * 3) : 0)); crumbs.setMatrixAt(i, cm); }); crumbs.instanceMatrix.needsUpdate = true; crumbs.visible = flying; };

  // ---- input: drag turns what is there; a tap pushes the part under the finger
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 }, drag = { on: false, x: 0, y: 0, moved: 0, id: -1 }, turn = { yaw: 0, pitch: 0, vy: 0, vp: 0 };
  const ray = new Raycaster(), ndc = new Vector2();
  const hit = (x: number, y: number) => {
    ndc.set((x / stage.w) * 2 - 1, 1 - (y / stage.h) * 2); ray.setFromCamera(ndc, stage.camera);
    const h = ray.intersectObjects(parts.map((p) => p.group), true)[0]; return h ? parts.findIndex((p) => { let o = h.object; while (o.parent && o !== p.group) o = o.parent as typeof o; return o === p.group; }) : -1;
  };
  const push = (i: number, k = 1) => { const s = st[i]!; s.v.add(new Vector3((Math.random() - 0.5) * 7 * k, (Math.random() * 0.5 + 0.35) * 7 * k, 5 * k)); s.w.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(22 * k)); };
  let apart = 0;
  const burst = () => { apart = 1.15; parts.forEach((_, i) => spray(st[i]!.p, LOOKS[i]!.color, 14)); snapSound(0.5); parts.forEach((_, i) => { const s = st[i]!, b = new Vector3(...BODY[parts[i]!.name]); s.v.add(b.multiplyScalar(5).add(new Vector3((Math.random() - 0.5) * 8, 3, Math.random() * 6))); s.w.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26); }); if ('vibrate' in navigator) navigator.vibrate?.([14, 40, 20]); };
  document.querySelector('[data-burst]')?.addEventListener('click', burst);
  addEventListener('pointermove', (e) => {
    ptr.tx = (e.clientX / innerWidth) * 2 - 1; ptr.ty = 1 - (e.clientY / innerHeight) * 2;
    if (!drag.on || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.hypot(dx, dy);
    turn.vy = dx * 0.35; turn.yaw += dx * 0.0075; if (e.pointerType === 'mouse') { turn.vp = dy * 0.2; turn.pitch = clamp(turn.pitch + dy * 0.005, -0.7, 0.7); }
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }); html.classList.add('dragging'); });
  const drop = (e: PointerEvent, tap: boolean) => {
    if (!drag.on || e.pointerId !== drag.id) return; drag.on = false; html.classList.remove('dragging');
    if (!tap || drag.moved > 8) return; const i = hit(e.clientX, e.clientY); if (i < 0) return; if (beat === N + 1 && parts[i]!.name === 'core') burst(); else { push(i); spray(st[i]!.p, LOOKS[i]!.color, 10); snapSound(0.25); }
  };
  addEventListener('pointerup', (e) => drop(e, true)); addEventListener('pointercancel', (e) => drop(e, false));

  // ---- where the story stands
  let tops: number[] = [], hs: number[] = [], over: number[] = [], head = 0, vh = innerHeight;
  const measure = () => { vh = innerHeight; tops = secs.map((s) => s.offsetTop); hs = secs.map((s) => s.offsetHeight); head = (document.querySelector('.top')!.getBoundingClientRect().bottom - 6) / vh; over = panels.map((p) => p.getBoundingClientRect().top / vh); };
  /** On a narrow screen: keeps what reaches `up` and `down` (times its scale) from its middle between the header and the panel of beat i. Returns the scale and the middle. */
  const fit = (i: number, scale: number, y: number, up: number, down: number) => { const H = stage.view.h, top = H * (0.5 - head), low = H * (0.5 - over[i]!), s = Math.max(0.1, Math.min(scale, (top - low) / (up + down))); return { s, y: Math.min(top - up * s, Math.max(low + down * s, y)) }; };
  measure(); addEventListener('resize', measure); document.fonts?.ready.then(measure);
  /** 0..1 while beat i comes up over one screen of scrolling. */
  const come = (i: number, y: number) => (i === 0 ? 1 : clamp((y + vh - tops[i]!) / vh));
  const was = { x: 0, y: 0 }, fine = matchMedia('(pointer: fine)').matches; let beat = -1, y = scrollY, intro = still || calm ? 1 : 0, blink = 2;
  const P = new Vector3(), R = new Vector3(), tmp = new Vector3();

  function step(dt: number, time: number) {
    y = still ? scrollY : lerp(y, scrollY, 1 - Math.exp(-dt * 11)); if (Math.abs(y - scrollY) < 0.3) y = scrollY;
    fly(dt);
    if (intro < 1) {
      intro = Math.min(1, intro + dt / 2.6); if (y > vh * 0.12) intro = 1;   // whoever scrolls on does not wait for it
      const line = clamp(intro / 0.5), X = lerp(-1, 1, ss(0.42, 0.98, intro)) * (stage.view.w * 0.62);
      for (const l of lines) l.geometry.setDrawRange(0, Math.floor((l.geometry.getAttribute('position').count * line) / 2) * 2);
      solid.constant = X; drawn.constant = -X;
      if (intro >= 1) { solid.constant = 99; for (const l of lines) { l.removeFromParent(); l.geometry.dispose(); } lines.length = 0; }
    }
    const e = secs.map((_, i) => come(i, y)), nw = narrow(), { w: vw, h: vhU } = stage.view;
    // Which panel shows: the last beat that is more than half up.
    let now = 0; e.forEach((v, i) => { if (v > 0.5) now = i; });
    if (now !== beat) { beat = now; panels.forEach((p, i) => p.classList.toggle('on', i === beat)); html.dataset.now = String(beat); html.style.setProperty('--ink', getComputedStyle(secs[beat]!).getPropertyValue('--on').trim()); ticks.forEach((t, i) => t.setAttribute('aria-current', String(i === beat))); }
    // Inside the last beat the robot is put together, one part after another.
    const end = N + 1, room = Math.max(1, hs[end]! - vh), inEnd = clamp((y - tops[end]!) / (room * 0.72)), gone = clamp((y + vh - (tops[end]! + hs[end]!)) / vh);
    apart = Math.max(0, apart - dt); 
    ptr.x = lerp(ptr.x, ptr.tx, 1 - Math.exp(-dt * 5)); ptr.y = lerp(ptr.y, ptr.ty, 1 - Math.exp(-dt * 5));
    if (!drag.on) { turn.yaw += turn.vy * dt; turn.pitch += turn.vp * dt; turn.vy *= Math.exp(-dt * 2.2); turn.vp *= Math.exp(-dt * 3); const home = Math.round(turn.yaw / (Math.PI * 2)) * Math.PI * 2; turn.yaw = lerp(turn.yaw, home, 1 - Math.exp(-dt * 0.8)); turn.pitch = lerp(turn.pitch, 0, 1 - Math.exp(-dt * 1.2)); }

    // The frame: in front in the opening, then it hangs at the top edge and slides along to the next part.
    const lead = e.slice(1, N + 1).reduce((a, v) => a + v, 0), up = ss(0.15, 1, e[1]!), coming = e.findIndex((v, i) => i > 0 && v > 0 && v < 1), cv = coming < 0 ? 1 : e[coming]!, hang = coming > 0 && coming <= N ? (coming === 1 ? 1 : ss(0, 0.16, cv)) * (1 - ss(0.4, 0.72, cv)) : 0, out = up * (1 - hang), next = Math.min(N - 1, Math.max(0, lead - 0.35)), a = LOOKS[Math.floor(next)]!, b = LOOKS[Math.min(N - 1, Math.floor(next) + 1)]!, mixK = ss(0.1, 0.9, next % 1);
    const fitF = nw ? Math.min((vw * 0.94) / 7.4, (vhU * 0.4) / 5.4) : Math.min((vw * 0.6) / 7.4, (vhU * 0.58) / 5.4), hx = nw ? 0 : vw * 0.14, hy = nw ? vhU * 0.17 : vhU * 0.1;
    const cellX = lerp(CELLS[a.part][0], CELLS[b.part][0], mixK), fs = lerp(fitF, nw ? 0.5 : 0.72, up), grow = 1, swing = still ? 0 : Math.pow(1 - intro, 3);
    frame.scale.setScalar(fs * grow);
    frame.position.set(lerp(hx, (nw ? 0 : vw * 0.19) - cellX * fs, up), lerp(hy, vhU * 0.5 + fs * 1.1, up) + out * 4.5, lerp(0, -2.2, up));
    const idle = calm ? 0 : Math.sin(time * 0.6) * 0.05;
    frame.rotation.set(lerp(-0.12 - ptr.y * 0.16 + turn.pitch, 0.22, up), lerp(-0.42 + ptr.x * 0.24 + turn.yaw + idle + swing * 0.9, Math.sin(lead * 2.1) * 0.12, up), lerp(0.09, 0, up));
    frame.visible = out < 0.985; frame.updateMatrixWorld();

    // The robot's own place at the end.
    const own = nw ? fit(end, Math.min(vw / 3.7, vhU / 7.9), vhU * 0.15, 2.35, 2.5) : null, bs = own ? own.s : Math.min(vhU / 6, vw / 7.4), bx = nw ? 0 : vw * 0.17, by = (own ? own.y : -0.05 * vhU + 0.35 * bs) + gone * vhU, by0 = by - 2.42 * bs;
    const yaw = turn.yaw + (calm ? 0 : ptr.x * 0.35) + lerp(-0.9, -0.22, inEnd), hop = calm ? 0 : Math.sin(time * 2.1) * 0.02 * inEnd;
    floor.position.y = by0; floor.visible = e[end]! > 0.5; (floor.material as ShadowMaterial).opacity = 0.22 * ss(0.5, 1, e[end]!) * (1 - gone);

    parts.forEach((part, i) => {
      const s = st[i]!, c = CELLS[part.name], mine = e[i + 1]!, after = e[i + 2] ?? 0, free = mine > 0.3;
      let sc: number;
      if (!free) {
        // On the frame: it twists on its gates just before it goes.
        const tw = ss(0.08, 0.3, mine); P.set(c[0], c[1], c[2]).applyMatrix4(frame.matrixWorld); R.set(frame.rotation.x, frame.rotation.y + (calm ? 0 : Math.sin(mine * 60) * 0.3 * tw), frame.rotation.z + tw * 0.5); sc = fs * grow * 0.9;
      } else {
        const inn = ss(0.3, 0.85, mine), tallOne = part.name === 'legs' || part.name === 'hook' || part.name === 'claw', room = tallOne ? 1.5 : 1.25, place = nw ? fit(i + 1, vhU / (tallOne ? 9.6 : 7.8), vhU * 0.235, room, room) : null, big = place ? place.s : vhU / (tallOne ? 3.5 : 2.9), fx = nw ? 0 : vw * 0.19, fy = place ? place.y : -0.02 * vhU;
        const roll = calm ? 0 : (y - tops[i + 1]!) / vh;
        P.set(fx, fy, 1.2 * Math.sin(inn * Math.PI)); R.set(0.16 - ptr.y * 0.2 + turn.pitch, -0.5 + roll * 1.15 + ptr.x * 0.35 + turn.yaw + (1 - inn) * -3.2, 0.08); sc = lerp(fs * 0.9, big, inn);
        // Then away to one side, waiting out of sight until the robot is built.
        const off = ss(0.12, 0.75, after), side = i % 2 ? 1 : -1; P.x = lerp(P.x, side * (vw * 0.5 + 2.6), off); P.y = lerp(P.y, vhU * 0.3 * (i % 3 - 1), off); R.z += off * side * 2.6; R.y += off * 2;
        const wait = e[end]! > 0.02;
        if (wait) {
          const seq = [4, 1, 5, 2, 3, 0].indexOf(i), k = still ? 1 : ss(seq * 0.13 + 0.05, seq * 0.13 + 0.3, inEnd), join = apart > 0 ? 0.35 : k, b0 = BODY[part.name], cy = Math.cos(yaw), sy = Math.sin(yaw);
          // Around the empty middle first, each part by its own place, then home.
          const ring = 1.95 + 0.12 * Math.sin(time * 0.9 + i); const t3 = tmp.set(b0[0] * lerp(ring, 1, join), b0[1] * lerp(1.55, 1, join) + (part.name === 'core' ? lerp(-0.1, 0, join) : 0), b0[2] * lerp(3.2, 1, join)).multiplyScalar(bs);
          const show = ss(0.05, 0.95, e[end]!), X = bx + t3.x * cy + t3.z * sy, Z = -t3.x * sy + t3.z * cy;
          P.set(lerp(P.x, X, show), lerp(P.y, by + t3.y + hop * bs, show), lerp(P.z, Z, show));
          const tum = 1 - join; R.set(tum * Math.sin(i * 2.3 + time * 0.5) * 0.9 * (calm ? 0 : 1), yaw + tum * 1.4 * (i % 2 ? 1 : -1), tum * Math.cos(i * 1.7 + time * 0.4) * 0.6 * (calm ? 0 : 1)); sc = lerp(sc, bs, show);
          if (part.name === 'head' && join > 0.98) { R.y += ptr.x * 0.55; R.x -= ptr.y * 0.3; }
          if (part.name === 'claw' && join > 0.98 && !calm) { const wv = ss(0.94, 1, inEnd) * Math.max(0, Math.sin(time * 0.7)); R.z -= wv * (0.5 + Math.sin(time * 8) * 0.16); P.x -= wv * 0.28 * bs; P.y += wv * 0.1 * bs; }
          const done = k > 0.9; if (done && !s.snapped) snapSound(0.35); s.snapped = done;
        }
      }
      if (free !== s.on) { if (free && s.on === false && beat >= 0 && Math.abs(mine - 0.3) < 0.25) { snapSound(0.6); spray(s.p, LOOKS[i]!.color, 26); if ('vibrate' in navigator && navigator.userActivation?.hasBeenActive) navigator.vibrate(12); if (!calm) s.w.z += 9; } s.on = free; }
      const g = gates[part.name]; g.scale.setScalar(clamp(g.scale.x + (free ? -dt * 5 : dt * 5), 0.001, 1));
      if (still || (!free && s.v.lengthSq() < 0.05 && s.w.lengthSq() < 0.05)) { s.p.copy(P); s.r.copy(R); s.s = sc; s.v.set(0, 0, 0); s.w.set(0, 0, 0); s.sv = 0; }
      else {
        const K = 130, D = calm ? 24 : 15; for (let n = 0, h = dt / 3; n < 3; n++) {
          s.v.addScaledVector(tmp.copy(P).sub(s.p), K * h).multiplyScalar(Math.exp(-D * h)); s.p.addScaledVector(s.v, h);
          s.w.addScaledVector(tmp.copy(R).sub(s.r), K * h).multiplyScalar(Math.exp(-D * h)); s.r.addScaledVector(s.w, h);
          s.sv = (s.sv + (sc - s.s) * K * h) * Math.exp(-D * h); s.s += s.sv * h;
        }
      }
      part.group.position.copy(s.p); part.group.rotation.set(s.r.x, s.r.y, s.r.z); part.group.scale.setScalar(Math.max(0.001, s.s));
      part.group.visible = !(after > 0.98 && e[end]! < 0.02);
    });
    // A quick sweep of the mouse knocks the parts it passes.
    const sweep = Math.hypot(ptr.tx - was.x, ptr.ty - was.y); was.x = ptr.tx; was.y = ptr.ty;
    if (!calm && !still && !drag.on && fine && intro >= 1 && sweep > 0.012) parts.forEach((part, i) => {
      if (!part.group.visible) return; tmp.copy(st[i]!.p).project(stage.camera); const dx = (tmp.x - ptr.tx) * stage.camera.aspect, dy = tmp.y - ptr.ty; if (Math.hypot(dx, dy) > 0.3) return;
      const k = Math.min(1, sweep * 9); st[i]!.w.x -= (ptr.ty > tmp.y ? -1 : 1) * 3.2 * k; st[i]!.w.y += (dx < 0 ? -1 : 1) * 5 * k; st[i]!.w.z += (Math.random() - 0.5) * 6 * k; st[i]!.v.z -= 1.6 * k;
    });
    // The eyes come on once the head is home, look about and blink.
    const awake = still ? 1 : ss(0.9, 1, inEnd) * (apart > 0 ? 0 : 1), focus = e[1]! > 0.6 && e[2]! < 0.5 ? 1 : 0;
    eyeMat.forEach((m) => m.color.copy(OFF).lerp(LIT, Math.max(awake, focus))); blink -= dt; if (blink < -0.13) blink = 2 + Math.random() * 3;
    const eyes = parts[0]!.eyes!; eyes.scale.y = blink < 0 && !still ? 0.12 : 1; eyes.position.x = ptr.x * 0.06; eyes.position.y = 0.03 + ptr.y * 0.03;

    // The colour floods out from the part as it snaps off.
    floods.forEach((f, i) => {
      const v = e[i + 1]!, on = v > 0.28 && (e[i + 2] ?? 0) < 1 && gone < 1; f.style.visibility = on ? 'visible' : 'hidden'; if (!on) return;
      tmp.copy(st[Math.min(i, N - 1)]!.p).project(stage.camera); const x = i === N ? (nw ? 50 : 67) : clamp(tmp.x / 2 + 0.5, 0.1, 0.9) * 100, yy = i === N ? 60 : clamp(0.5 - tmp.y / 2, 0.05, 0.9) * 100;
      const k = ss(0.28, 0.9, v); f.style.clipPath = k >= 1 ? 'none' : `circle(${(k * 125).toFixed(2)}% at ${x.toFixed(1)}% ${yy.toFixed(1)}%)`;
    });
    const dark = gone > 0.93; if (dark !== html.classList.contains('dark')) html.classList.toggle('dark', dark);
    canvas.style.visibility = gone >= 1 ? 'hidden' : 'visible';
  }

  // Where the links to a kit land: the middle of its beat.
  const go = (i: number) => scrollTo({ top: tops[i]! + (i ? (hs[i]! - vh) * (i === N + 1 ? 0.95 : 0.35) : 0), behavior: calm ? 'auto' : 'smooth' });
  // The focus goes along, so the next Tab is the kit's own first link.
  ticks.forEach((t, i) => t.addEventListener('click', (ev) => { ev.preventDefault(); go(i); panels[i]!.querySelector<HTMLElement>('h1, h2')!.focus({ preventScroll: true }); }));
  // What gets the focus in a panel that is not up brings its beat up.
  panels.forEach((p, i) => p.addEventListener('focusin', () => { if (html.classList.contains('live') && (scrollY < tops[i]! - vh / 2 || scrollY > tops[i]! + hs[i]! - vh * (i === N + 1 ? 1 : 0.5))) go(i); }));
  html.classList.add('ready'); html.classList.remove('plain');
  if (still) { step(0.016, 0); }
  stage.start();
  if (params.has('debug')) (window as unknown as { tk: unknown }).tk = { stage, st, step, burst };
}

html.classList.add('live');
try { start(); } catch (err) { console.warn('3D unavailable', err); plain(); }
