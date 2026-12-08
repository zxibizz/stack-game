// The layout and the drawing: the tower in isometric view, the camera that rises with it, the falling cut-offs and
// the little celebrations. The rules are in core.js.
//
// - World to screen: x goes down to the right, z down to the left, y up; S device pixels a plate width. The camera
//   follows the top of the tower (smoothly, by the frame's time) and at the end of a run backs away until the whole
//   tower fits above the card. Its zoom is a canvas transform, so a plate's paths and gradients are made once per
//   layout (`gfx` on the plate) and only moved.
// - Colours are picked in OKLCH (even brightness around the colour wheel: the yellows do not wash out and the blues
//   do not go dark) and turned into sRGB strings once per plate. The light comes from the upper left: the top face
//   brightest, the left face lit, the right one in shade, a light edge along the top and a glossy streak.
// - The background is on its own canvas under the game's and is repainted only when its colour moves (each floor
//   shifts it a little): a frame is the plates in view (a few dozen fills) and the effects.
// - Nothing in the background looks like a plate: a gradient and two soft glows.
import { BASE, PLATE } from './core.js';

const C30 = Math.cos(Math.PI / 6);
const TAU = Math.PI * 2;

// OKLCH → 'rgba(…)' (lightness 0..1, chroma ~0..0.3, hue in degrees); out-of-gamut channels are clipped
export function oklch(L, Cr, h, a = 1) {
  const hr = (h * Math.PI) / 180, A = Cr * Math.cos(hr), B = Cr * Math.sin(hr);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const f = (v) => { v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, v)) * 255); };
  const r = f(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = f(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const b = f(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return `rgba(${r},${g},${b},${a})`;
}

// a plate's paths and gradients around its own bottom centre, for a plate width of S device pixels.
// kind: 'plate' or 'plinth' (the base: deep and dark, `h` tall)
export function makeGfx(ctx, b, S, kind = 'plate', h = PLATE) {
  const hw = b.w / 2, hd = b.d / 2, hp = h * S, hue = b.hue;
  const P = (x, z, y) => [(x - z) * C30 * S, (x + z) * 0.5 * S - y];
  const A = P(-hw, -hd, hp), B = P(hw, -hd, hp), Cf = P(hw, hd, hp), D = P(-hw, hd, hp);
  const B0 = P(hw, -hd, 0), C0 = P(hw, hd, 0), D0 = P(-hw, hd, 0);
  const poly = (...pts) => { const p = new Path2D(); p.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) p.lineTo(...pts[i]); p.closePath(); return p; };
  const lin = (p0, p1, stops) => { const g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]); for (const [o, c] of stops) g.addColorStop(o, c); return g; };
  const plinth = kind === 'plinth';
  const sat = plinth ? 0.06 : 1;
  const k = (c) => c * sat;
  const g = {
    S, top: poly(A, B, Cf, D), right: poly(B, Cf, C0, B0), left: poly(D, Cf, C0, D0),
    edge: (() => { const p = new Path2D(); p.moveTo(...D); p.lineTo(...Cf); p.lineTo(...B); return p; })(),
    back: (() => { const p = new Path2D(); p.moveTo(...D); p.lineTo(...A); p.lineTo(...B); return p; })(),
    corner: (() => { const p = new Path2D(); p.moveTo(...Cf); p.lineTo(...C0); return p; })(),
    foot: (() => { const p = new Path2D(); p.moveTo(...D0); p.lineTo(...C0); p.lineTo(...B0); return p; })(),
    lw: Math.max(1, S * 0.012),
  };
  if (plinth) {
    // a pedestal of pale stone, its sides going dark towards the bottom of the screen
    const s0 = S * 2.2;
    g.topFill = lin(A, Cf, [[0, oklch(0.9, 0.025, hue)], [1, oklch(0.8, 0.035, hue)]]);
    g.leftFill = lin(D, [D[0], D[1] + s0], [[0, oklch(0.7, 0.04, hue)], [1, oklch(0.36, 0.06, hue)]]);
    g.rightFill = lin(B, [B[0], B[1] + s0], [[0, oklch(0.56, 0.045, hue)], [1, oklch(0.26, 0.06, hue)]]);
    g.edgeCol = 'rgba(255,255,255,.9)';
  } else {
    g.topFill = lin(A, Cf, [[0, oklch(0.9, k(0.12), hue - 6)], [0.55, oklch(0.81, k(0.16), hue)], [1, oklch(0.74, k(0.18), hue + 4)]]);
    g.leftFill = lin(D, D0, [[0, oklch(0.7, k(0.2), hue - 3)], [1, oklch(0.58, k(0.2), hue - 6)]]);
    g.rightFill = lin(B, B0, [[0, oklch(0.55, k(0.19), hue + 6)], [1, oklch(0.45, k(0.18), hue + 10)]]);
    g.edgeCol = oklch(0.97, 0.05, hue, 0.95);
    g.backCol = oklch(0.97, 0.04, hue, 0.45);
    // a glossy streak across the top face, from its left corner to its right
    g.sheen = lin(D, B, [[0, 'rgba(255,255,255,0)'], [0.36, 'rgba(255,255,255,0)'], [0.47, 'rgba(255,255,255,.32)'], [0.53, 'rgba(255,255,255,.12)'], [0.6, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]);
    g.sideLight = lin([0, Cf[1]], [0, C0[1]], [[0, 'rgba(255,255,255,.16)'], [0.25, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.12)']]);
    g.box = [Math.min(D[0], D0[0]), A[1], B[0], C0[1]];
  }
  return g;
}

// a plate at the transform's origin (its bottom centre); flash — 0..1 of white over it
export function paintPlate(ctx, g, flash = 0) {
  ctx.fillStyle = g.topFill; ctx.fill(g.top);
  ctx.fillStyle = g.leftFill; ctx.fill(g.left);
  ctx.fillStyle = g.rightFill; ctx.fill(g.right);
  if (g.sheen) {
    ctx.fillStyle = g.sheen; ctx.fill(g.top);
    ctx.fillStyle = g.sideLight; ctx.fill(g.left); ctx.fill(g.right);
    ctx.lineWidth = g.lw * 0.8; ctx.strokeStyle = g.backCol; ctx.stroke(g.back);
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = g.lw; ctx.strokeStyle = g.edgeCol; ctx.stroke(g.edge);
  ctx.lineWidth = g.lw * 0.7; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke(g.corner);
  ctx.lineWidth = g.lw; ctx.strokeStyle = 'rgba(0,0,20,.22)'; ctx.stroke(g.foot);
  if (flash > 0.004) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, flash).toFixed(3)})`;
    ctx.fill(g.top); ctx.fill(g.left); ctx.fill(g.right);
  }
}

// a plate's gfx for this layout (made on first use, again after a new layout)
function gfxOf(ctx, b, S, kind, h) {
  if (!b.gfx || b.gfx.S !== S) b.gfx = makeGfx(ctx, b, S, kind, h);
  return b.gfx;
}

const HAND = new Path2D('M9 11.24V7.5C9 6.12 10.12 5 11.5 5S14 6.12 14 7.5v3.74c1.21-.81 2-2.18 2-3.74C16 5.01 13.99 3 11.5 3S7 5.01 7 7.5c0 1.56.79 2.93 2 3.74zm9.84 4.63l-4.54-2.26c-.17-.07-.35-.11-.54-.11H13v-6c0-.83-.67-1.5-1.5-1.5S10 6.67 10 7.5v10.74l-3.43-.72c-.08-.01-.15-.03-.24-.03-.31 0-.59.13-.79.33l-.79.8 4.94 4.94c.27.27.65.44 1.06.44h6.79c.75 0 1.33-.55 1.44-1.28l.75-5.27c.01-.07.02-.14.02-.2 0-.62-.38-1.16-.91-1.38z');
const CROWN = new Path2D('M2 18h20v2H2zM2 7l5 4 5-7 5 7 5-4-2 10H4z');
const PLINTH_H = 12;   // the plinth's height in widths: it goes off the bottom of the screen

export function createView() {
  const L = { W: 0, H: 0, S: 1, dpr: 1, u: 1, top: 0 };
  const cam = { x: 0, y: 0, z: 1, ready: false };   // x — screen x of the world's centre line, y — world height at the anchor, z — zoom
  let back = null, bgKey = '', bgHue = null;
  const pieces = [], rings = [], sparks = [], pops = [], confetti = [];
  let glintAt = -9, flashAt = -9, recordAt = -9, lastTime = 0;
  const plinth = { x: 0, z: 0, w: BASE, d: BASE, hue: 0, gfx: null };

  function layout(c, win, backCv) {
    back = backCv;
    L.W = c.W; L.H = c.H; L.dpr = c.dpr;
    L.u = c.dpr;                                       // device pixels a CSS pixel
    L.S = Math.round(Math.min(c.W / 4.3, c.H / 6.4));  // a plate width: the sliding plate stays on the screen at its ends
    bgKey = '';
  }
  // the screen point of a world point, with the camera
  function sx(x, z) { return L.W / 2 + ((x - z) * C30 * L.S - cam.x) * cam.z; }
  function sy(x, z, y, anchor) { return anchor + (((x + z) * 0.5 - (y - cam.y)) * L.S) * cam.z; }

  // the background: a gradient and two soft glows, on its own canvas. Its hue goes up and down within the blues,
  // violets and magentas as the tower grows (anything around orange or green came out a dull brown or olive at the
  // depth a background needs under bright plates)
  function paintBack(hue) {
    const key = `${Math.round(hue / 2)}|${back.W}x${back.H}`;   // (every 2°: a full-screen paint, a few after each floor)
    if (key === bgKey) return;
    bgKey = key;
    const ctx = back.ctx, W = back.W, H = back.H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, oklch(0.56, 0.11, hue - 25));
    g.addColorStop(0.55, oklch(0.4, 0.12, hue));
    g.addColorStop(1, oklch(0.24, 0.09, hue + 25));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const glow = (x, y, r, col) => { const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    const m = Math.max(W, H);
    glow(W * 0.12, H * 0.1, m * 0.55, oklch(0.8, 0.12, hue - 60, 0.4));
    glow(W * 0.95, H * 0.62, m * 0.5, oklch(0.62, 0.16, hue + 50, 0.32));
    const v = ctx.createRadialGradient(W / 2, H * 0.45, m * 0.3, W / 2, H * 0.45, m * 0.85);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,12,.35)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  function clear() {
    pieces.length = rings.length = sparks.length = pops.length = confetti.length = 0;
    cam.ready = false; bgHue = null; glintAt = flashAt = recordAt = -9;
  }

  // the rules' events → effects
  function onEvents(g, events, time, word) {
    for (const e of events) {
      switch (e.type) {
        case 'cut': pieces.push({ b: { ...e.piece, gfx: null }, vy: 0, v: 0.5 * e.piece.side, axis: e.piece.axis, life: 0 }); break;
        case 'miss': pieces.push({ b: { ...e.plate, gfx: null }, vy: 0, v: 0.35 * Math.sign(e.plate[e.plate.axis] - g.top[e.plate.axis] || 1), axis: e.plate.axis, life: 0 }); break;
        case 'perfect': {
          const p = e.plate;
          rings.push({ b: { x: p.x, z: p.z, w: p.w, d: p.d, y: p.y + PLATE }, t0: time, big: e.grew > 0 });
          glintAt = time;
          if (e.grew > 0) flashAt = time;
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU, r = 0.55 + Math.random() * 0.25;
            sparks.push({ x: p.x + Math.cos(a) * p.w * r, z: p.z + Math.sin(a) * p.d * r, y: p.y + PLATE, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5, vy: 0.8 + Math.random() * 0.8, t0: time, col: oklch(0.92, 0.12, p.hue) });
          }
          const txt = e.grew > 0 ? word('wider') : e.streak > 1 ? `${word('perfect')} ×${e.streak}` : word('perfect');
          // (a word still rising from the drop before goes up out of the way of this one)
          for (const q of pops) if (!q.gold && time - q.t0 < 0.6) q.lift = (q.lift || 0) + 34;
          pops.push({ text: txt, x: p.x, z: p.z, y: p.y + PLATE, t0: time, hue: p.hue, size: e.grew > 0 ? 1.15 : 1 });
          break;
        }
        case 'milestone': {
          const t = g.top;
          pops.push({ text: String(e.score), x: t.x, z: t.z, y: t.y + PLATE * 3, t0: time + 0.15, hue: t.hue, size: 1.9, gold: true });
          burst(time, 36);
          break;
        }
        case 'record': {
          const t = g.top;
          recordAt = time;
          pops.push({ text: word('record'), x: t.x, z: t.z, y: t.y + PLATE * 5, t0: time + 0.05, hue: 50, size: 1.4, gold: true });
          burst(time, 48);
          break;
        }
      }
    }
  }
  // confetti from both lower corners of the screen (screen pixels)
  function burst(time, n) {
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0, a = (left ? -1 : -2.14) + (Math.random() - 0.5) * 0.5, v = (0.9 + Math.random() * 0.6) * L.H;
      confetti.push({ x: left ? L.W * 0.02 : L.W * 0.98, y: L.H * 0.95, vx: Math.cos(a) * v * 0.55, vy: Math.sin(a) * v, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, t0: time, col: oklch(0.8, 0.17, Math.random() * 360), s: (0.6 + Math.random() * 0.6) * L.S * 0.07 });
    }
  }

  function busy(time) { return pieces.length || rings.length || sparks.length || pops.length || confetti.length || time - flashAt < 1; }

  // opts: time, dt, over (the run ended: back away), hint (the tap hint), dim (0..1: the home screen), best (the record)
  function draw(c, g, o) {
    const ctx = c.ctx, { time } = o, dt = Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    const top = g.top, S = L.S;
    // the camera
    const fit = o.over ? Math.min(1, (L.H * 0.5) / ((g.score * PLATE + 1.6) * S)) : 1;
    const anchor = L.H * (o.over ? 0.36 : 0.5);
    const tx = (top.x - top.z) * C30 * S * (o.over ? 0.3 : 0.7);
    const ty = o.over ? (g.score * PLATE) / 2 + 0.25 : top.y + PLATE + 0.15;
    const k = cam.ready ? 1 - Math.exp(-dt * (o.over ? 2.2 : 4)) : 1;
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (fit - cam.z) * (cam.ready ? 1 - Math.exp(-dt * 2.2) : 1);
    cam.ready = true;
    // the background follows the colour of the top
    const hueT = 275 + 65 * Math.sin((g.hue0 + g.score * 9) * Math.PI / 180);
    bgHue = bgHue === null ? hueT : bgHue + (hueT - bgHue) * (1 - Math.exp(-dt * 2));
    paintBack(bgHue);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, L.W, L.H);

    const z = cam.z;
    const at = (b) => ctx.setTransform(z, 0, 0, z, sx(b.x, b.z), sy(b.x, b.z, b.y, anchor));
    const topSum = top.x + top.z;
    // the falling cut-offs behind the tower, first
    for (const p of pieces) if (p.b.x + p.b.z < topSum) drawPiece(ctx, p, at, S);
    // the plinth
    plinth.x = g.tower[0].x; plinth.z = g.tower[0].z; plinth.hue = 285;
    if (plinth.gfx && plinth.gfx.hue !== plinth.hue) plinth.gfx = null;
    const pg = gfxOf(ctx, plinth, S, 'plinth', PLINTH_H); pg.hue = plinth.hue;
    ctx.setTransform(z, 0, 0, z, sx(0, 0), sy(0, 0, -PLINTH_H, anchor));
    paintPlate(ctx, pg);
    // the plates in view, bottom up; the record line at its height
    const T = g.tower, best = o.best || 0;
    const tg = time - glintAt, flashK = Math.max(0, 1 - (time - flashAt) / 0.45);
    let lineDone = !(best > 0) || g.score > best + 6;
    for (let i = 1; i < T.length; i++) {
      const b = T[i], y0 = sy(b.x, b.z, b.y, anchor);
      if (y0 - S * 1.2 * z < L.H && y0 + S * 0.8 * z > 0) {
        at(b);
        const depth = T.length - 1 - i;
        let fl = tg < 1.2 ? 0.5 * Math.max(0, 1 - Math.abs(tg * 22 - depth) / 1.6) : 0;
        if (depth === 0) fl = Math.max(fl, flashK * 0.85);
        paintPlate(ctx, gfxOf(ctx, b, S), fl);
      }
      if (!lineDone && i === best) { recordLine(ctx, best, anchor, time); lineDone = true; }
    }
    // the sliding plate and its shadow on the top
    if (!g.over && o.cur !== false) {
      const cu = g.cur;
      shadow(ctx, cu, top, anchor);
      at(cu);
      paintPlate(ctx, gfxOf(ctx, cu, S));
    }
    if (!lineDone) recordLine(ctx, best, anchor, time);
    for (const p of pieces) if (p.b.x + p.b.z >= topSum) drawPiece(ctx, p, at, S);
    // effects
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    effects(ctx, time, dt, anchor);
    if (o.hint) hint(ctx, time);
    if (o.dim) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(6,8,22,${o.dim})`; ctx.fillRect(0, 0, L.W, L.H); }
    // the falling ones move
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.life += dt; p.vy -= 7.5 * dt; p.b.y += p.vy * dt; p.b[p.axis] += p.v * dt;
      if (p.life > 2.4) pieces.splice(i, 1);
    }
  }

  function drawPiece(ctx, p, at, S) {
    const a = p.life < 1.2 ? 1 : Math.max(0, 1 - (p.life - 1.2) / 1.2);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    at(p.b);
    paintPlate(ctx, gfxOf(ctx, p.b, S));
    ctx.globalAlpha = 1;
  }

  // the sliding plate's shadow straight down on the top plate (it helps to aim), clipped to the top face
  function shadow(ctx, cu, top, anchor) {
    const y = top.y + PLATE, z = cam.z;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pt = (x, zz) => [sx(x, zz), sy(x, zz, y, anchor)];
    const quad = (b) => { const p = new Path2D(); const hw = b.w / 2, hd = b.d / 2; p.moveTo(...pt(b.x - hw, b.z - hd)); p.lineTo(...pt(b.x + hw, b.z - hd)); p.lineTo(...pt(b.x + hw, b.z + hd)); p.lineTo(...pt(b.x - hw, b.z + hd)); p.closePath(); return p; };
    ctx.save();
    ctx.clip(quad(top));
    ctx.fillStyle = 'rgba(10,0,40,.2)';
    ctx.fill(quad(cu));
    ctx.restore();
    void z;
  }

  // the record: a dashed ring at its height around the tower, a crown and the number at its right
  function recordLine(ctx, best, anchor, time) {
    const y = best * PLATE, e = 0.78, z = cam.z;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pts = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([x, zz]) => [sx(x, zz), sy(x, zz, y, anchor)]);
    if (pts[0][1] > L.H + 40 || pts[2][1] < -40) return;
    const fade = recordAt > 0 ? Math.max(0, 1 - (time - recordAt) / 0.8) : 1;
    if (fade <= 0) return;
    ctx.globalAlpha = fade;
    ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.closePath();
    ctx.setLineDash([L.u * 7 * z, L.u * 6 * z]); ctx.lineDashOffset = -time * L.u * 18;
    ctx.lineWidth = L.u * 2.5 * z; ctx.strokeStyle = 'rgba(255,214,90,.9)'; ctx.stroke();
    ctx.setLineDash([]);
    const [x, yy] = pts[1], u = L.u * Math.max(0.7, z);
    ctx.translate(x + 10 * u, yy - 12 * u);
    ctx.fillStyle = 'rgba(30,16,0,.45)';
    ctx.beginPath(); ctx.roundRect(0, -2 * u, 58 * u, 24 * u, 12 * u); ctx.fill();
    ctx.save(); ctx.translate(5 * u, 0); ctx.scale(u * 0.85, u * 0.85); ctx.fillStyle = '#ffd65a'; ctx.fill(CROWN); ctx.restore();
    ctx.font = `800 ${15 * u}px system-ui, -apple-system, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(String(best), 28 * u, 10 * u);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  function effects(ctx, time, dt, anchor) {
    const u = L.u, z = cam.z;
    // rings
    ctx.globalCompositeOperation = 'lighter';
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i], t = (time - r.t0) / (r.big ? 0.7 : 0.55);
      if (t >= 1) { rings.splice(i, 1); continue; }
      for (let j = 0; j < 2; j++) {
        const tt = t - j * 0.18, wmul = j ? 0.6 : 1; if (tt <= 0) continue;
        const e = 0.04 + tt * (r.big ? 0.55 : 0.4), hw = r.b.w / 2 + e, hd = r.b.d / 2 + e, b = r.b;
        ctx.beginPath();
        ctx.moveTo(sx(b.x - hw, b.z - hd), sy(b.x - hw, b.z - hd, b.y, anchor));
        ctx.lineTo(sx(b.x + hw, b.z - hd), sy(b.x + hw, b.z - hd, b.y, anchor));
        ctx.lineTo(sx(b.x + hw, b.z + hd), sy(b.x + hw, b.z + hd, b.y, anchor));
        ctx.lineTo(sx(b.x - hw, b.z + hd), sy(b.x - hw, b.z + hd, b.y, anchor));
        ctx.closePath();
        ctx.lineWidth = u * (r.big ? 6 : 4.5) * (1 - tt) * wmul * z + u;
        ctx.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - tt)).toFixed(3)})`;
        ctx.stroke();
      }
    }
    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i], t = time - s.t0;
      if (t > 0.7) { sparks.splice(i, 1); continue; }
      const x = s.x + s.vx * t, zz = s.z + s.vz * t, y = s.y + s.vy * t - 1.5 * t * t;
      const px = sx(x, zz), py = sy(x, zz, y, anchor), r = u * 3.2 * (1 - t / 0.7) * Math.max(0.6, z);
      ctx.globalAlpha = 1 - t / 0.7; ctx.fillStyle = s.col;
      ctx.beginPath(); ctx.moveTo(px, py - r * 2); ctx.lineTo(px + r * 0.6, py); ctx.lineTo(px, py + r * 2); ctx.lineTo(px - r * 0.6, py); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(px - r * 2, py); ctx.lineTo(px, py + r * 0.6); ctx.lineTo(px + r * 2, py); ctx.lineTo(px, py - r * 0.6); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // confetti
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i], t = time - p.t0;
      if (t > 2.2) { confetti.splice(i, 1); continue; }
      p.vy += L.H * 1.1 * dt; p.vx *= 1 - dt * 0.8; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      ctx.setTransform(1, 0, 0, 1, p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = t > 1.6 ? Math.max(0, 1 - (t - 1.6) / 0.6) : 1;
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.s, -p.s * 0.45, p.s * 2, p.s * 0.9 * Math.abs(Math.cos(p.rot * 1.7)) + u);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // words rising from the plate
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], t = time - p.t0;
      if (t < 0) continue;
      const life = p.gold ? 1.5 : 1.0;
      if (t > life) { pops.splice(i, 1); continue; }
      const pop = Math.min(1, t / 0.12), rise = (t * 46 + (p.lift || 0)) * u;
      const s = (p.size * (0.7 + 0.3 * pop) + (t < 0.2 ? 0.15 * Math.sin((t / 0.2) * Math.PI) : 0)) * Math.max(0.75, Math.min(1, z * 1.2));
      const x = sx(p.x, p.z) + (p.gold ? 0 : L.S * 0.95 * z), y = sy(p.x, p.z, p.y, anchor) - L.S * 0.55 * z - rise;
      ctx.globalAlpha = t > life - 0.35 ? Math.max(0, (life - t) / 0.35) : 1;
      ctx.font = `900 ${Math.round(26 * u * s)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.lineWidth = 6 * u * s; ctx.strokeStyle = 'rgba(20,10,40,.55)'; ctx.strokeText(p.text, x, y);
      ctx.fillStyle = p.gold ? '#ffd65a' : oklch(0.96, 0.08, p.hue);
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  // a pulsing finger at the bottom: tap anywhere
  function hint(ctx, time) {
    const u = L.u, x = L.W / 2, y = L.H * 0.84, ph = (time % 1.2) / 1.2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const lag of [0, 0.35]) {
      const p = (ph + lag) % 1;
      ctx.beginPath(); ctx.arc(x, y, u * (14 + p * 34), 0, TAU);
      ctx.lineWidth = u * 3 * (1 - p); ctx.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - p)).toFixed(3)})`; ctx.stroke();
    }
    const press = ph < 0.18 ? Math.sin((ph / 0.18) * Math.PI) : 0;
    ctx.translate(x - 14 * u, y - 6 * u + press * 4 * u);
    ctx.scale(u * 2.2, u * 2.2);
    ctx.translate(-4, -2);
    ctx.fillStyle = 'rgba(10,6,30,.35)'; ctx.translate(0.6, 0.8); ctx.fill(HAND); ctx.translate(-0.6, -0.8);
    ctx.fillStyle = '#fff'; ctx.fill(HAND);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { L, cam, layout, draw, onEvents, clear, busy };
}
