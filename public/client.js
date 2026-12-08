// The page: screens and input; the rules are in core.js, the drawing in view.js. The shell (window, canvas, sound,
// saving, updates, languages, settings) comes from kit/.
//
// One button: a touch anywhere on the field (or Space, Enter) drops the plate — on the touch itself, not when the
// finger lifts, so the plate stops where it was seen. A run is short: leaving the page pauses it; the record is saved.
// At the end the camera backs away to show the whole tower, and the card comes up under it.
import { IN_HUB } from './lang.js';   // first: it puts the words into the page
import { initNav, toHub } from './hubnav.js';
import { VERSION } from './version.js';
import { t } from './kit/i18n.js';
import { initShell, makeCanvas, loop, Quality, view as win } from './kit/shell.js';
import { initAudio } from './kit/audio.js';
import { load, save, loadSettings } from './kit/store.js';
import { initUpdate, home as updateHome } from './kit/update.js';
import { addIcons } from './kit/icons.js';
import { $, on, langSheet, settingsSheet, anySheetOpen, closeTopSheet, versionLabel } from './kit/ui.js';
import { perfStrip } from './kit/perf.js';
import { Game } from './core.js';
import { makeBot } from './bot.js';
import { createView } from './view.js';
import { sfx } from './sounds.js';

addIcons({ crown: 'M2 18h20v2H2zM2 7l5 4 5-7 5 7 5-4-2 10H4z' });
const SET_KEY = 'stack.settings', SAVE_KEY = 'stack.save';
const settings = loadSettings(SET_KEY, { vol: 0.6, music: 0.4, haptic: true });
// best: the record; runs: runs played (the tap hint shows in the first ones until a few floors stand)
const progress = { best: 0, runs: 0, ...load(SAVE_KEY, 1, {}) };
const saveSettings = () => save(SET_KEY, settings);
const saveProgress = () => save(SAVE_KEY, progress);
initAudio(settings);
const query = new URLSearchParams(location.search);
const OVER_CARD = 1.5;   // seconds from the miss to the card
const bot = query.has('bot');
const newSeed = () => (query.has('seed') ? Number(query.get('seed')) : Math.floor(Math.random() * 4294967296)) >>> 0;

// ---------- the game ----------
// home (the demo plays behind the title); play; pause; over (the card is coming or shown)
let mode = 'home', game = null, demo = null, demoBot = null, demoEnd = 0, playBot = null, time = 0, overAt = 0, hinting = false, record = false;

// ---------- screen ----------
let c = null, back = null, fresh = true;
const view = createView();
// Full density on phones (an iPhone is 3×): at the kit's default of 2× the edges came out soft next to the page's
// text in Bounce and Fruit (the owner noticed both times). A phone too slow for it steps the resolution down for the
// rest of the visit (Quality, kit/shell.js).
const quality = new Quality();
function resize() {
  const density = { maxDpr: 3, maxPx: 4e6, quality: quality.value };
  c = makeCanvas(document.body, c, density);
  back = makeCanvas(document.body, back, { ...density, id: 'back' });   // (the first time it goes first in the page: under)
  view.layout(c, win, back);
  fresh = true;
}
initShell({ resize });
const perf = perfStrip();

function hud() {
  const s = String(game.score), b = String(Math.max(progress.best, game.score));
  if ($('score').textContent !== s) {
    $('score').textContent = s;
    $('score').classList.remove('bump'); void $('score').offsetWidth; $('score').classList.add('bump');
  }
  if ($('hudBest').textContent !== b) $('hudBest').textContent = b;
}
const word = (k) => t(k);
function events(g, sound) {
  view.onEvents(g, g.events, time, word);
  if (sound) for (const e of g.events) {
    switch (e.type) {
      case 'place': sfx.place(e.score); break;
      case 'cut': sfx.cut(e.size); break;
      case 'perfect': sfx.perfect(e.streak); if (e.grew > 0) setTimeout(() => sfx.grow(), 120); break;
      case 'milestone': sfx.milestone(); break;
      case 'record': record = true; sfx.record(); break;
      case 'miss': sfx.miss(); break;
      case 'over': mode = 'over'; overAt = time; finish(); break;
    }
  }
  g.events.length = 0;
}
// the home screen's demo: the bot builds a tower, round and round
function demoGame() {
  if (!demo || (demo.over && time - demoEnd > 2.2)) {
    demo = new Game(11 + Math.floor(time * 7));
    demoBot = makeBot(0.07, 3 + Math.floor(time), 0.5);
  }
  return demo;
}

loop((dt, now) => {
  const t0 = performance.now();
  time += dt;
  if (mode === 'play' || mode === 'over') {
    if (mode === 'play') {
      game.advance(dt);
      if (bot && playBot(game)) drop();
    }
    events(game, true);
    hud();
    if (mode === 'over' && time - overAt > OVER_CARD && $('over').hidden) showOver();
  } else if (mode === 'home') {
    const d = demoGame();
    if (!d.over) {
      d.advance(dt);
      if (demoBot(d)) d.drop();
      if (d.over) demoEnd = time;
    }
    events(d, false);
  }
  if (mode === 'pause' && !view.busy(time) && !perf && !fresh) return;   // nothing moves
  const g = mode === 'home' ? demo : game;
  if (!g) return;
  fresh = false;
  if (hinting && (mode !== 'play' || game.score >= 3)) hinting = false;
  view.draw(c, g, { time, over: g.over, hint: hinting && mode === 'play', dim: mode === 'home' ? 0.3 : 0, best: mode === 'home' ? 0 : g.best, cur: mode !== 'home' || !g.over });
  if (perf) perf.draw(c.ctx, c.W, c.H, c.dpr, `v${VERSION} ${c.dpr.toFixed(2)}x`);   // (the density: Quality may have lowered it)
  const work = performance.now() - t0;
  if (perf) perf.frame(now, work);
  if (mode === 'play' && quality.watch(now - (loop.prev ?? now), work)) resize();
  loop.prev = now;
});

// ---------- input ----------
function drop() {
  if (mode !== 'play') return;
  game.drop();
}
document.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || e.target !== c.cv || (e.pointerType === 'mouse' && e.button !== 0)) return;
  drop();
});
document.addEventListener('keydown', (e) => {
  if (anySheetOpen() || e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); }
  else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') {
    if (document.activeElement?.tagName === 'BUTTON' || document.activeElement?.tagName === 'A') return;   // the button takes it
    e.preventDefault();
    if (mode === 'play') drop();
    else if (mode === 'home') start();
    else if (mode === 'pause') resume();
    else if (mode === 'over' && !$('over').hidden) start();
  }
});

// ---------- screens ----------
const screens = ['home', 'pause', 'over'];
function show(id) { for (const s of screens) $(s).hidden = s !== id; $('hud').hidden = id === 'home' || id === 'over'; }
function showHome() {
  mode = 'home';
  show('home');
  $('bestN').textContent = String(progress.best);
  view.clear();
  updateHome();
}
function start() {
  mode = 'play';
  game = new Game(newSeed());
  game.best = progress.best;
  playBot = bot ? makeBot(0.05, newSeed()) : null;
  record = false;
  hinting = progress.runs < 3 && progress.best < 5;
  progress.runs++; saveProgress();
  view.clear();
  hud();
  show(null);
}
function finish() {
  if (game.score > progress.best) { progress.best = game.score; record = progress.best > 0; }
  saveProgress();
}
function showOver() {
  $('overScore').textContent = String(game.score);
  $('overBest').textContent = String(progress.best);
  $('newRec').hidden = !(record && game.score > 0);
  show('over');
}
function pause() {
  if (mode !== 'play') return;
  mode = 'pause'; show('pause');
}
function resume() { mode = 'play'; show(null); }

on('btnPlay', start);
on('btnPause', pause);
on('btnResume', resume);
on('btnHome', () => { if (game && !game.over) finish(); showHome(); });
on('btnAgain', () => { if (game && !game.over) finish(); start(); });
on('btnRetry', start);
on('btnOverHome', showHome);
const langs = langSheet({ beforeReload: () => saveProgress() });
const sets = settingsSheet(settings, { save: saveSettings, preview: sfx.tap });
on('btnLang', () => langs.open());
$('btnHub').hidden = !IN_HUB;   // a button back to the hub when opened inside it
$('btnHub').addEventListener('click', (e) => { e.preventDefault(); toHub(); });
// the phone's "back": in a run — the pause (at the end — the home screen), on the home screen — out to the hub
initNav({ inside: () => mode !== 'home' || anySheetOpen(), back: () => { if (closeTopSheet()) return; if (mode === 'over') showHome(); else pause(); } });
on('btnSet', () => sets.open());
on('btnPauseSet', () => sets.open());
// leaving the page pauses the run
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !bot) pause(); });
addEventListener('pagehide', () => saveProgress());
initUpdate({ button: $('btnUpdate'), idle: () => mode === 'home' && !anySheetOpen() });
versionLabel($('home'), VERSION);
document.title = t('app.name');
showHome();
window.__stack = { get mode() { return mode; }, get game() { return game; }, progress, view, start, drop };   // for the browser checks
