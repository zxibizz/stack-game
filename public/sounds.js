// The game's sounds. The knocks, the chop, the fall and the chimes are recordings (CC0, OpenGameArt; sources in
// CREDITS.md), public/sfx/*.wav, loaded once on the first sound and played through the kit's effects bus; until they
// are loaded (or offline before the first load) the kit's notes and knocks stand in.
// A perfect drop rings a chime one step higher up a pentatonic scale for each perfect one in a row (a streak sings),
// any other drop starts it over. Soft and low, as the owner asked of the last game (2026-12-08, Bounce: "too high,
// they cut"): a low-pass on everything, the notes under about 1.1 kHz.
import { note, knock, semi, vary, haptic, live, fxBus } from './kit/audio.js';

const FILES = ['knock1', 'knock2', 'knock3', 'chop', 'fall', 'chime1', 'chime2', 'grow', 'record', 'bong'];
const bufs = {};
let loading = false, failedAt = -1e9;
function loadAll(ctx) {
  if (loading || performance.now() - failedAt < 30000) return;
  loading = true;
  const decode = (ab) => new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); });   // old Safari: callbacks only
  Promise.all(FILES.map((id) => fetch(`sfx/${id}.wav`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(decode).then((b) => { bufs[id] = b; })))
    .catch(() => { failedAt = performance.now(); loading = false; });
}
let tone = null, toneCtx = null;
function bus(ctx) {
  if (toneCtx !== ctx) {
    const lp = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.5;
    low.type = 'lowshelf'; low.frequency.value = 200; low.gain.value = 3;
    lp.connect(low); low.connect(fxBus());
    tone = lp; toneCtx = ctx;
  }
  return tone;
}
// a recording, if it is here: rate — its pitch (1 as recorded), vol — 0..1; false — not loaded yet (the caller stands in)
function play(id, { rate = 1, vol = 0.6, delay = 0, lp = 0 } = {}) {
  const ctx = live();
  if (!ctx) return true;   // no sound now (muted, hidden): nothing to stand in for
  if (!bufs[id]) { loadAll(ctx); return false; }
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = bufs[id]; src.playbackRate.value = rate;
  g.gain.value = vol;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4; src.connect(f); f.connect(g); } else src.connect(g);
  g.connect(bus(ctx));
  src.start(ctx.currentTime + delay);
  return true;
}
const KNOCKS = ['knock1', 'knock2', 'knock3'];
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];   // pentatonic, two octaves
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const sfx = {
  tap() { note(440, { type: 'triangle', vol: 0.12, dur: 0.1, lp: 1800 }); },
  // a plate lands: a wooden knock, a little higher as the tower grows
  place(n) {
    const r = semi(1, Math.min(6, n * 0.15) - 2) * vary(0.03);
    if (!play(pick(KNOCKS), { rate: r, vol: 0.75, lp: 2600 })) knock(0.45, { f: 200 });
  },
  cut(size) {
    play('chop', { rate: 0.8 * vary(0.05), vol: 0.35 + Math.min(0.35, size), lp: 2200 });
    note(150, { type: 'sine', vol: 0.05, dur: 0.12, to: 110 });
  },
  perfect(streak) {
    const step = LADDER[Math.min(LADDER.length - 1, streak - 1)];
    const ok = play(streak % 2 ? 'chime1' : 'chime2', { rate: semi(1, step * 0.6 - 7), vol: 0.45, lp: 2600 });
    const f = semi(262, step);
    note(f, { type: 'sine', vol: ok ? 0.1 : 0.16, a: 0.003, dur: 0.35 });
    note(f * 1.5, { type: 'sine', vol: ok ? 0.03 : 0.05, a: 0.003, dur: 0.2 });
    haptic(10);
  },
  grow(delay = 0) {
    if (!play('grow', { vol: 0.5, rate: 0.9, delay })) for (const [i, n] of [0, 4, 7].entries()) note(semi(392, n), { type: 'triangle', vol: 0.08, dur: 0.14, delay: delay + i * 0.06, lp: 1800 });
    haptic(16);
  },
  milestone() {
    play('bong', { vol: 0.5, rate: 0.75, lp: 2000 });
    for (const [i, n] of [0, 4, 7, 12].entries()) note(semi(330, n), { type: 'triangle', vol: 0.08, dur: 0.18, delay: 0.05 + i * 0.07, lp: 1800 });
  },
  record() {
    if (!play('record', { vol: 0.55, rate: 0.95 })) for (const [i, n] of [0, 4, 7, 12, 16].entries()) note(semi(392, n), { type: 'triangle', vol: 0.1, dur: 0.2, delay: i * 0.07, lp: 2000 });
    haptic([20, 40, 20]);
  },
  miss() {
    play('fall', { vol: 0.7, rate: 0.85, lp: 1800, delay: 0.25 });
    for (const [i, n] of [7, 4, 0, -5].entries()) note(semi(262, n), { type: 'triangle', vol: 0.12, a: 0.01, dur: 0.3, delay: 0.1 + i * 0.13, lp: 1600 });
    haptic(50);
  },
};
