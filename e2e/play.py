"""The game in Chromium: pwpy e2e/play.py [game-kit checkout]

- the home screen with the bot's demo behind it; play starts a run with the tap hint (a first visit);
- a touch on the field drops the plate at once (on the touch, not when the finger lifts), quick taps one after
  another each drop one (the shell's double-tap guard does not eat them); a touch on the pause button does not drop;
- perfect drops and their streak show, the cut-off piece falls; a miss ends the run: the camera backs away, the card
  with the floors and the record comes up, the record is saved; again starts a new run;
- the bot (?bot) builds a dozen floors with no errors;
- the tower and the sliding plate fit phones upright and on their side, a tablet and a desktop.
The shell itself (offline, update, iPhone window, languages) is checked by game-kit's e2e/shell.py.
Screenshots: ~/tmp/e2e/stack/.
"""
import pathlib
import sys

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import Check, serve, shots, watch_errors  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
OUT = shots(GAME)
SFX = ['knock1', 'knock2', 'knock3', 'chop', 'fall', 'chime1', 'chime2', 'grow', 'record', 'bong']
# the sliding plate's screen box (CSS px) at both ends of its path: does it stay on the screen?
EXTENT = '''() => { const v = __stack.view, L = v.L, g = __stack.game, C = Math.cos(Math.PI / 6), u = L.u;
  const half = (g.cur.w + g.cur.d) / 2 * C * L.S, reach = 1.3 * C * L.S;
  return { left: (L.W / 2 - reach - half) / u, right: (L.W / 2 + reach + half) / u, w: L.W / u }; }'''


def main():
    c = Check('stack: play')
    with sync_playwright() as p, serve(GAME) as base:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        page = ctx.new_page()
        errors = watch_errors(page)
        page.goto(base + '/?lang=ru')
        page.wait_for_selector('#home:not([hidden])')
        page.wait_for_timeout(2500)
        page.screenshot(path=str(OUT / 'home.png'))
        c.ok(page.evaluate('__stack.mode') == 'home', 'the home screen')
        page.click('#btnPlay')
        page.wait_for_function('__stack.mode === "play"')
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / 'start.png'))
        c.ok(page.evaluate('__stack.game.score') == 0, 'play: a new run, no floors yet')
        bad = page.evaluate('''async (ids) => { const ctx = new AudioContext(), bad = [];
          for (const id of ids)
            try { const b = await ctx.decodeAudioData(await (await fetch(`sfx/${id}.wav`)).arrayBuffer()); if (b.duration < 0.03) bad.push(id); } catch (e) { bad.push(id); }
          return bad; }''', SFX)
        c.ok(not bad, 'the recordings load and decode: ' + ', '.join(bad))

        cdp = ctx.new_cdp_session(page)
        touch = lambda kind, px=0, py=0: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': px, 'y': py}]})
        # a touch drops the plate on the touch itself
        page.evaluate('__stack.game.cur.dir = 0; __stack.game.cur.x = 0.25')   # (stopped: it must not slide on before the touch)
        touch('touchStart', 195, 600)
        page.wait_for_timeout(60)
        c.ok(page.evaluate('__stack.game.score') == 1, 'a touch drops the plate before the finger lifts')
        touch('touchEnd')
        page.wait_for_timeout(200)
        c.ok(page.evaluate('__stack.game.pieces.length') == 1 and abs(page.evaluate('__stack.game.top.w') - 0.75) < 0.03, 'the overhang is cut off and falls')
        # quick taps, each drops one
        for i in range(4):
            page.evaluate('{ const g = __stack.game; g.cur.dir = 0; g.cur[g.cur.axis] = g.top[g.cur.axis]; }')
            touch('touchStart', 200, 620)
            touch('touchEnd')
            page.wait_for_timeout(120)
        c.ok(page.evaluate('__stack.game.score') == 5, f'four quick taps, four plates ({page.evaluate("__stack.game.score")})')
        c.ok(page.evaluate('__stack.game.streak') == 4, 'perfect drops in a row make a streak')
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / 'perfect.png'))
        c.ok(page.evaluate('__stack.game.top.w') > 0.8, 'from the third perfect drop on, width comes back (the fourth is along the cut axis)')
        page.click('#btnPause')
        c.ok(page.evaluate('__stack.game.score') == 5 and not page.is_hidden('#pause'), 'the pause button pauses and drops nothing')
        page.click('#btnResume')
        # a miss: the end
        page.evaluate('{ const g = __stack.game; g.cur[g.cur.axis] = g.top[g.cur.axis] + 1.25; }')
        page.mouse.click(195, 640)
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / 'miss.png'))
        c.ok(page.evaluate('__stack.mode') == 'over', 'a miss ends the run')
        page.wait_for_selector('#over:not([hidden])', timeout=4000)
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / 'over.png'))
        c.ok(page.text_content('#overScore') == '5' and page.evaluate('__stack.progress.best') == 5, 'the card shows the floors, the record is kept')
        c.ok('"best":5' in (page.evaluate("localStorage.getItem('stack.save')") or ''), 'the record is saved on the device')
        page.click('#btnRetry')
        c.ok(page.evaluate('__stack.mode') == 'play' and page.evaluate('__stack.game.score') == 0 and page.evaluate('__stack.game.best') == 5, 'again: a new run with the record to beat')

        # the bot builds a dozen floors
        page.goto(base + '/?lang=ru&bot&seed=3')
        page.wait_for_selector('#home:not([hidden])')
        page.click('#btnPlay')
        page.wait_for_function('__stack.game.score >= 12 || __stack.mode === "over"', timeout=120000)
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / 'bot.png'))
        c.ok(page.evaluate('__stack.game.score') >= 12, 'the bot builds a dozen floors')

        # sizes
        for name, w, h in [('phone-side', 844, 390), ('tablet', 820, 1180), ('desktop', 1440, 900), ('small', 360, 640)]:
            pg = b.new_page(viewport={'width': w, 'height': h})
            more = watch_errors(pg)
            pg.goto(base + '/?lang=ru&bot&seed=4')
            pg.wait_for_selector('#home:not([hidden])')
            pg.evaluate('__stack.start()')
            pg.wait_for_function('__stack.game.score >= 6', timeout=60000)
            e = pg.evaluate(EXTENT)
            c.ok(e['left'] >= 0 and e['right'] <= e['w'], f'{name}: the sliding plate stays on the screen ({e["left"]:.0f}..{e["right"]:.0f} of {e["w"]:.0f})')
            pg.screenshot(path=str(OUT / f'{name}.png'))
            errors.extend(more)
            pg.close()
        c.ok(not errors, 'no errors on the page: ' + '; '.join(errors[:3]))
        b.close()
    c.done()


main()
