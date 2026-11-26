# Quantum, from the machine up — website source

Plain HTML + JavaScript, no build step. Open `index.html` through any static web server (it uses ES modules, so double-clicking the file won't work; `python3 -m http.server` in this folder is enough).

## Translating to Sorani
1. Copy `strings.en.js` to `strings.ckb.js` and translate every text value. Keep the keys and the quiz answer numbers.
2. In the new file set `lang: 'ckb'` and `dir: 'rtl'`. The layout flips to right-to-left and switches to the Vazirmatn font.
3. In `app.js`, change the import on line 2 to `./strings.ckb.js`.

## Files
- `strings.en.js` — every word on the site
- `app.js` — pages, routing, the ten lessons
- `sim.js` — the 1–2 qubit simulator (state vectors, gates, measurement)
- `machine.js` — the 3D dilution refrigerator and chip
- `heroes.js` — Bloch sphere and amplitude bars
- `core.js` — renderer, camera, lighting
- `vendor/` — three.js r170 (MIT licence)
