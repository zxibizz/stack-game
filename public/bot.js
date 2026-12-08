// A player for the tests, the home screen's demo and ?bot: for every plate it picks how far off it will be (up to
// `err` widths either way, now and then a perfect one) and taps when the plate passes that point.
import { toleranceAt } from './core.js';

export function makeBot(err = 0.06, seed = 7, perfectShare = 0.45) {
  let s = Math.imul((seed >>> 0) || 1, 2654435761) >>> 0 || 1;   // (mixed: a small seed would start the sequence near 0)
  const rand = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  let plate = -1, aim = 0, prev = null;
  // true when the bot taps now (after g.advance)
  return function wants(g) {
    const c = g.cur, top = g.top, off = c[c.axis] - top[c.axis];
    if (c.n !== plate) {
      plate = c.n; prev = null;
      aim = rand() < perfectShare ? (rand() * 2 - 1) * toleranceAt(c.n) * 0.7 : (rand() * 2 - 1) * err;
    }
    if (c.t < 0.35) { prev = off - aim; return false; }   // not at once: the plate is seen first
    const d = off - aim, crossed = prev !== null && Math.sign(d) !== Math.sign(prev);
    prev = d;
    return crossed;
  };
}
