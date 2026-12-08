// The rules, with no browser: the tower, the plate that slides over it, the cut, perfect drops and their streak, the
// pace. Distances are in plate widths: the first plate is 1 × 1 and PLATE thick.
//
// A plate slides back and forth over the top of the tower, along x and along z by turns. A drop keeps the part that
// is over the plate below; the part that hangs over is cut off and falls, and the next plate is the size of what was
// kept. A drop within the tolerance of the plate below is perfect: nothing is cut, it snaps exactly on top. From the
// third perfect drop in a row each one gives back GROW of the width along its axis (never past the first plate's).
// A drop that misses the tower entirely ends the run.
//
// For the family (a child of five too): the first floors slide slowly and forgive a lot (the tolerance is wide), the
// speed climbs gently, and a small plate slides slower than a wide one, so a run is not over the moment it gets hard.
export const BASE = 1;            // the first plate's side
export const PLATE = 0.2;         // a plate's thickness
export const RANGE = 1.3;         // how far the sliding plate goes from the top's centre, each way
export const GROW = 0.12;         // what a perfect drop in a streak gives back along its axis
export const STREAK = 3;          // the perfect drop in a row from which plates grow
export const MILESTONE = 10;      // a little celebration every this many floors
export const MIN_KEEP = 0.012;    // less than this over the plate below is a miss

// the speed of the sliding plate, in widths a second, at floor n (0 is the first plate on the base) and its size
export function speedAt(n, size = BASE) {
  const v = Math.min(2.3, 0.8 + Math.max(0, n - 4) * 0.035);
  return v * (0.62 + 0.38 * Math.min(1, size / BASE));
}
// how far off a drop may be and still be perfect, at floor n
export function toleranceAt(n) { return Math.max(0.035, 0.085 - n * 0.0018); }

// a small seeded random: the same seed — the same run (tests, ?seed=N)
export function rng(seed) {
  let s = Math.imul((seed >>> 0) || 1, 2654435761) >>> 0 || 1;   // (mixed: a small seed would start the sequence near 0)
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export class Game {
  constructor(seed = 1) {
    this.rand = rng(seed);
    this.hue0 = Math.floor(this.rand() * 360);
    // the base: the top of a plinth under the first plate (y — the bottom of a plate)
    this.tower = [{ x: 0, z: 0, w: BASE, d: BASE, y: -PLATE, hue: this.hue0, n: -1 }];
    this.pieces = [];        // the cut-off parts, falling (the view moves them; the rules only make them)
    this.events = [];
    this.score = 0;          // floors put on the base
    this.perfects = 0;       // in the run
    this.streak = 0;         // perfect drops in a row
    this.best = 0;           // the record to beat (set by the page): an event when it is passed
    this.over = false;
    this.time = 0;
    this.spawn();
  }
  get top() { return this.tower[this.tower.length - 1]; }
  hueAt(n) { return (this.hue0 + n * 9) % 360; }
  // a new plate over the top, coming in from the far end of its axis
  spawn() {
    const top = this.top, n = this.score, axis = n % 2 === 0 ? 'x' : 'z';
    const from = (n >> 1) % 2 === 0 ? -1 : 1;
    this.cur = {
      x: top.x, z: top.z, w: top.w, d: top.d, y: top.y + PLATE, hue: this.hueAt(n), n,
      axis, dir: -from, t: 0,
    };
    this.cur[axis] = top[axis] + from * RANGE;
  }
  // time passes: the plate slides, turning back at each end
  advance(dt) {
    if (this.over) return;
    this.time += dt;
    const c = this.cur, top = this.top, size = c.axis === 'x' ? c.w : c.d;
    let p = c[c.axis] + c.dir * speedAt(c.n, size) * dt;
    const lo = top[c.axis] - RANGE, hi = top[c.axis] + RANGE;
    if (p > hi) { p = hi - (p - hi); c.dir = -1; }
    if (p < lo) { p = lo + (lo - p); c.dir = 1; }
    c[c.axis] = p;
    c.t += dt;
  }
  // the tap
  drop() {
    if (this.over) return null;
    const c = this.cur, top = this.top, ax = c.axis, dim = ax === 'x' ? 'w' : 'd';
    const off = c[ax] - top[ax];
    const ev = this.events;
    // (never wider than the plate itself: a sliver that does not touch the one below is not perfect)
    if (Math.abs(off) <= Math.min(toleranceAt(c.n), c[dim] - MIN_KEEP)) {
      // perfect: exactly on top
      c[ax] = top[ax];
      this.streak++; this.perfects++;
      let grew = 0;
      if (this.streak >= STREAK && c[dim] < BASE) {
        grew = Math.min(GROW, BASE - c[dim]);
        c[dim] += grew;
      }
      this.place(c);
      ev.push({ type: 'perfect', streak: this.streak, grew, plate: c });
      return 'perfect';
    }
    const a0 = c[ax] - c[dim] / 2, a1 = c[ax] + c[dim] / 2, b0 = top[ax] - top[dim] / 2, b1 = top[ax] + top[dim] / 2;
    const k0 = Math.max(a0, b0), k1 = Math.min(a1, b1);
    this.streak = 0;
    if (k1 - k0 < MIN_KEEP) {
      // a miss: the whole plate falls
      this.pieces.push({ ...c });
      this.over = true;
      ev.push({ type: 'miss', plate: c });
      ev.push({ type: 'over', score: this.score });
      return 'miss';
    }
    // the part over the overhang falls
    const piece = { ...c };
    if (off > 0) { piece[dim] = a1 - k1; piece[ax] = k1 + piece[dim] / 2; } else { piece[dim] = k0 - a0; piece[ax] = a0 + piece[dim] / 2; }
    piece.side = Math.sign(off);
    c[dim] = k1 - k0; c[ax] = (k0 + k1) / 2;
    this.pieces.push(piece);
    this.place(c);
    ev.push({ type: 'cut', plate: c, piece, size: piece[dim] });
    return 'cut';
  }
  place(c) {
    this.tower.push({ x: c.x, z: c.z, w: c.w, d: c.d, y: c.y, hue: c.hue, n: c.n });
    this.score++;
    const ev = this.events;
    ev.push({ type: 'place', score: this.score });
    if (this.score % MILESTONE === 0) ev.push({ type: 'milestone', score: this.score });
    if (this.best > 0 && this.score === this.best + 1) ev.push({ type: 'record', score: this.score });
    this.spawn();
  }
}
