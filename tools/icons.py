"""Draws the game's icons with the game's own plates (view.js): pwpy tools/icons.py [game-kit checkout]

A short rainbow tower on a pale pedestal, the top plate sliding in and a cut-off piece falling, on the game's
violet background, full bleed (the icons are maskable: the picture keeps inside the middle 80 %, which every
launcher shape keeps). Writes public/icons/*.png.
"""
import base64
import pathlib
import sys

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import serve  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
JS = '''async ([size, inner]) => {
  const { makeGfx, paintPlate, oklch } = await import('./view.js');
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, oklch(0.58, 0.12, 255)); bg.addColorStop(0.6, oklch(0.4, 0.13, 285)); bg.addColorStop(1, oklch(0.26, 0.1, 310));
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
  const glow = (x, y, r, col) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  glow(size * 0.12, size * 0.08, size * 0.75, oklch(0.82, 0.12, 200, 0.45));
  glow(size * 0.95, size * 0.75, size * 0.6, oklch(0.62, 0.16, 330, 0.35));
  const S = size * inner * 0.5, P = 0.2, C = Math.cos(Math.PI / 6);
  const cx = size / 2 - S * 0.2, base = size / 2 + size * inner * 0.3;
  const at = (x, z, y) => ctx.setTransform(1, 0, 0, 1, cx + (x - z) * C * S, base + ((x + z) * 0.5 - y) * S);
  // the pedestal
  const ped = { x: 0, z: 0, w: 1, d: 1, hue: 285 };
  at(0, 0, -3); paintPlate(ctx, makeGfx(ctx, ped, S, 'plinth', 3));
  const plates = [[0, 0, 1, 1, 350], [0.06, 0, 0.94, 1, 20], [0.06, -0.04, 0.94, 0.92, 55], [0.03, -0.04, 0.88, 0.92, 140], [0.03, -0.02, 0.88, 0.88, 200]];
  plates.forEach(([x, z, w, d, hue], i) => { at(x, z, i * P); paintPlate(ctx, makeGfx(ctx, { x, z, w, d, hue }, S), 0); });
  // the sliding plate, coming in from the right
  const n = plates.length;
  at(0.5, -0.02, n * P); paintPlate(ctx, makeGfx(ctx, { x: 0, z: 0, w: 0.88, d: 0.88, hue: 255 }, S), 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return cv.toDataURL('image/png');
}'''

with sync_playwright() as p, serve(GAME) as base:
    page = p.chromium.launch().new_page()
    page.goto(base + '/manifest.webmanifest')   # a page of the origin at its root, for the modules
    for name, size, inner in [('icon-512.png', 512, 0.62), ('icon-192.png', 192, 0.62), ('apple-touch-icon.png', 180, 0.7), ('favicon-64.png', 64, 0.86)]:
        url = page.evaluate(JS, [size, inner])
        (GAME / 'public/icons' / name).write_bytes(base64.b64decode(url.split(',', 1)[1]))
        print(name)
