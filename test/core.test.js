// The rules: the sliding plate, the cut, perfect drops and the streak that gives width back, the miss, the gentle
// pace at the start, and runs of a bot that aims about as well as a person.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, BASE, PLATE, RANGE, GROW, STREAK, MILESTONE, speedAt, toleranceAt } from '../public/core.js';
import { makeBot } from '../public/bot.js';

// put the sliding plate `off` widths from the top along its axis and drop it
const dropAt = (g, off) => { const c = g.cur; c[c.axis] = g.top[c.axis] + off; return g.drop(); };

test('a plate slides along x and z by turns, back and forth within the range, over the top', () => {
  const g = new Game(1);
  assert.equal(g.cur.axis, 'x');
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 2000; i++) { g.advance(1 / 60); lo = Math.min(lo, g.cur.x); hi = Math.max(hi, g.cur.x); assert.equal(g.cur.z, 0); }
  assert.ok(lo >= -RANGE - 1e-9 && hi <= RANGE + 1e-9 && lo < -RANGE + 0.05 && hi > RANGE - 0.05);
  dropAt(g, 0);
  assert.equal(g.cur.axis, 'z');
  assert.ok(Math.abs(g.cur.y - (g.top.y + PLATE)) < 1e-9);
});

test('a drop off by a little cuts the overhang: the part over the tower stays, the rest falls', () => {
  const g = new Game(1);
  assert.equal(dropAt(g, 0.3), 'cut');
  const t = g.top, p = g.pieces[0];
  assert.ok(Math.abs(t.w - 0.7) < 1e-9 && Math.abs(t.x - 0.15) < 1e-9 && t.d === BASE);
  assert.ok(Math.abs(p.w - 0.3) < 1e-9 && Math.abs(p.x - 0.65) < 1e-9 && p.side === 1);
  assert.equal(g.cur.w, t.w);   // the next plate is the size of what was kept
  assert.equal(g.streak, 0);
  assert.equal(dropAt(g, -0.2), 'cut');   // along z now, the other way
  assert.ok(Math.abs(g.top.d - 0.8) < 1e-9 && Math.abs(g.top.z + 0.1) < 1e-9 && g.pieces[1].side === -1);
  assert.equal(g.score, 2);
});

test('a perfect drop snaps on top; from the third in a row the plate grows back, never past the first', () => {
  const g = new Game(1);
  dropAt(g, 0.4); dropAt(g, 0.4);
  const w = g.top.w, d = g.top.d;
  assert.ok(w < 0.7 && d < 0.7);
  const tol = toleranceAt(g.cur.n);
  assert.equal(dropAt(g, tol * 0.9), 'perfect');
  assert.equal(g.top.x, g.tower[g.tower.length - 2].x);
  assert.equal(g.top.w, w);
  assert.equal(dropAt(g, -tol * 0.5), 'perfect');
  assert.equal(g.top.d, d);
  assert.equal(g.streak, STREAK - 1);
  dropAt(g, 0);
  assert.ok(Math.abs(g.top.w - (w + GROW)) < 1e-9);
  const ev = [];
  for (let i = 0; i < 30; i++) { dropAt(g, 0); ev.push(...g.events); g.events.length = 0; }
  assert.equal(g.top.w, BASE); assert.equal(g.top.d, BASE);
  assert.ok(ev.some((e) => e.type === 'perfect' && e.grew > 0));
  assert.ok(ev.filter((e) => e.type === 'perfect').at(-1).grew === 0);
  assert.equal(g.perfects, 33);
});

test('a drop off the tower ends the run: the plate falls, nothing more happens', () => {
  const g = new Game(1);
  dropAt(g, 0.5);
  assert.equal(dropAt(g, 1.2), 'miss');
  assert.ok(g.over);
  assert.ok(g.events.some((e) => e.type === 'over' && e.score === 1));
  assert.equal(g.drop(), null);
  const x = g.cur.x; g.advance(1); assert.equal(g.cur.x, x);
});

test('a celebration every ten floors, and once when the record is passed', () => {
  const g = new Game(1);
  g.best = 12;
  const ev = [];
  for (let i = 0; i < 25; i++) { dropAt(g, 0); ev.push(...g.events); g.events.length = 0; }
  assert.deepEqual(ev.filter((e) => e.type === 'milestone').map((e) => e.score), [MILESTONE, 2 * MILESTONE]);
  assert.deepEqual(ev.filter((e) => e.type === 'record').map((e) => e.score), [13]);
});

test('the pace: slow and forgiving at the start, faster and stricter higher up, a small plate slower', () => {
  assert.ok(speedAt(0) < 0.85 && speedAt(4) === speedAt(0));   // the first floors at a child's pace
  assert.ok(speedAt(20) > speedAt(10) && speedAt(60) <= 2.3 && speedAt(100) === speedAt(200));
  assert.ok(speedAt(20, 0.3) < speedAt(20, 1) * 0.8);
  assert.ok(toleranceAt(0) > 0.08 && toleranceAt(100) >= 0.035 && toleranceAt(30) < toleranceAt(0));
  // a pass from one end to the other takes about three seconds at first
  assert.ok((2 * RANGE) / speedAt(0) > 3);
});

test('the same seed — the same run', () => {
  const play = () => { const g = new Game(42), bot = makeBot(0.1, 9); while (!g.over && g.score < 500) { g.advance(1 / 120); if (bot(g)) g.drop(); } return [g.score, g.top.w, g.top.d, g.hue0]; };
  assert.deepEqual(play(), play());
  // and different seeds — different colours from the very first number
  const hues = new Set([1, 2, 3, 11, 12, 50].map((k) => new Game(k).hue0));
  assert.ok(hues.size >= 5 && [...hues].some((h) => h > 60), [...hues].join(' '));
});

test('a sliver that does not reach the plate below is a miss, not a perfect drop', () => {
  const g = new Game(1);
  g.tower[g.tower.length - 1].w = 0.02;
  g.cur.w = 0.02;
  assert.equal(dropAt(g, 0.03), 'miss');
  const h = new Game(1);
  h.tower[h.tower.length - 1].w = 0.02; h.cur.w = 0.02;
  assert.equal(dropAt(h, 0.005), 'perfect');
});

test('runs: a careful bot builds high, a sloppy one (a child) still gets a dozen floors or more', () => {
  const runs = (err, perfect) => {
    const out = [];
    for (let s = 1; s <= 60; s++) {
      const g = new Game(s), bot = makeBot(err, s * 31, perfect);
      while (!g.over && g.score < 400) { g.advance(1 / 120); if (bot(g)) g.drop(); }
      out.push(g.score);
    }
    return out.sort((a, b) => a - b)[30];
  };
  assert.ok(runs(0.05, 0.5) > 100);
  const child = runs(0.2, 0.05);
  assert.ok(child >= 12, `a child's median: ${child}`);
});
