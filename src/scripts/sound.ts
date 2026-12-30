// One sound: a plastic click. Off until the visitor turns it on.
let ctx: AudioContext | undefined, on = false;
export function snapSound(level = 0.5) {
  if (!on || !ctx) return; const t = ctx.currentTime, g = ctx.createGain(), n = ctx.createBufferSource(), b = ctx.createBuffer(1, 2205, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 9);
  n.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 1400; f.Q.value = 1.6; g.gain.value = level * 0.9; n.connect(f).connect(g).connect(ctx.destination); n.start(t);
  const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.06); og.gain.setValueAtTime(level * 0.4, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.09); o.connect(og).connect(ctx.destination); o.start(t); o.stop(t + 0.1);
}
export function initSound() {
  const b = document.querySelector<HTMLButtonElement>('[data-sound]'); if (!b || !('AudioContext' in window)) return; b.hidden = false;
  b.addEventListener('click', () => { on = !on; b.setAttribute('aria-pressed', String(on)); b.querySelector('span')!.textContent = on ? 'on' : 'off'; if (on) { ctx ??= new AudioContext(); void ctx.resume().then(() => snapSound(0.6)); } });
}
