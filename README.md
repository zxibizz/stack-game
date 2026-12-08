# Tower (stack-game)

Stack the plates as high as you can: no ads, works offline.

A one-button tower builder for the family. A plate slides back and forth over the top of the tower, along one side
and then the other; a touch anywhere stops it. What is over the plate below stays, what hangs over is cut off and
falls, and the next plate is the size of what was kept. A drop dead on top is perfect: nothing is cut, a chime rings
higher for each one in a row, and from the third in a row the plate grows back a little (never past the first
plate's size). A plate that misses the tower ends the run; the camera backs away to show the whole tower. The score is
the floors; the record is kept on the device and shown in the tower as a dashed ring with a crown.

For a child of five too: the first floors slide slowly (about three seconds from end to end) and forgive a lot, the
speed climbs gently, a small plate slides slower than a wide one, a finger hint shows in the first runs. Every tenth
floor and a new record get confetti. A run lasts a minute or so.

## Layout

- `public/` — the game, served as it is (no build step):
  - `core.js` — the rules, with no browser: the sliding plate, the cut, perfect drops and the streak, the pace;
    `bot.js` — a player for the tests, the home screen's demo and `?bot` (`?seed=N` fixes a run);
  - `view.js` — the isometric drawing: plates (OKLCH colours, light, gloss), the camera, the falling cut-offs, the
    effects; the background on its own canvas; `sounds.js` — recorded knocks and chimes (`sfx/`, CC0, see
    `CREDITS.md`) and the kit's notes; `client.js` — screens and input;
  - `hubnav.js` — the phone's "back" inside the games hub; `lang.js` and `lang/<code>.js` — the game's words in 13 languages;
  - `version.js`, `sw.js` — the version and the offline cache (`tools/release.mjs` writes both);
  - `kit/` — the shell from [game-kit](https://github.com/zxibizz/game-kit): screen and canvas, sound, saving,
    updates, languages, settings. **Not edited here**: change it in game-kit and run `tools/kit-sync.mjs`.
- `server/` — Node 22 without dependencies: static files and `/healthz`.
- `test/` — `node --test test/*.test.js`: `core.test.js` (the rules, the pace, runs of the bot), `kit.test.js` comes
  from game-kit.
- `e2e/play.py` — the game in Chromium (`pwpy e2e/play.py`), screenshots in `~/tmp/e2e/stack/`.
- `tools/icons.py` — draws the icons with the game's own plates.

## Develop

```sh
npm start                      # http://localhost:8080
node --test test/*.test.js
node tools/release.mjs --assets   # after adding or removing a file in public/
```

## Release

Every change in `public/` needs a new version, or devices stay on the old one:

```sh
node tools/release.mjs X.Y.Z   # version.js, sw.js, package.json and the offline file list
git commit -am "release: X.Y.Z" && git tag vX.Y.Z && git push origin main vX.Y.Z
```
