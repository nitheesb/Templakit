// What to do about late frames: a lower resolution, and when the lowest is not enough, the pictures instead (remembered for a month).
/** 'lower': a step down; 'lowest': far too slow, all the way down; 'stop': slow at the lowest for two looks in a row. */
export type Verdict = 'lower' | 'lowest' | 'stop' | null;
export class Pace {
  private n = 0; private spent = 0; private bad = 0; private grace = 1500;   // ms of the start that say nothing: shaders still compile
  /** ms: since the last frame; floor: the resolution is at its lowest. A look takes 1.2 s. A pause of five seconds or more is the computer asleep, not a frame. */
  frame(ms: number, floor: boolean): Verdict {
    if (ms >= 5000) { this.n = this.spent = 0; return null; }
    if (this.grace > 0) { this.grace -= ms; return null; }
    this.spent += ms; this.n++;
    if (this.spent < 1200) return null;
    const mean = this.spent / this.n; this.n = this.spent = 0;
    if (!floor) { this.bad = 0; return mean > 45 ? 'lowest' : mean > 24 ? 'lower' : null; }
    this.bad = mean > 50 ? this.bad + 1 : 0;   // under 20 a second
    return this.bad >= 2 ? 'stop' : null;
  }
}
const KEY = 'nk-slow';
export const rememberSlow = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* storage is off */ } };
export const wasSlow = (now = Date.now()) => { try { return now - Number(localStorage.getItem(KEY) ?? 0) < 30 * 864e5; } catch { return false; } };
