# Quantum Computing Ku: architecture and setup

A quantum computing course taught in Kurdish (Sorani first). This note describes the repo layout, how each part runs, and what comes next.

## Layout

```
quantum-computing-ku/
├─ index.html, *.js, vendor/   the static course site (served by GitHub Pages from the root)
├─ docs/                       this file
├─ backend/                    FastAPI service, Poetry-managed
└─ frontend/                   React + TypeScript + zod, bun-managed
```

The static site stays at the repo root so GitHub Pages keeps serving it without any configuration change. `backend/` and `frontend/` are new and independent of it for now.

## The static course site

- **Runtime:** plain ES modules, no bundler. Serve the root with any static server, for example `python -m http.server`, then open `http://localhost:8000`. Opening `index.html` directly from disk does not work because of ES module rules.
- **`vendor/`:** three.js r170 `three.module.js`, plus `OrbitControls.js` and `RoomEnvironment.js` from `examples/jsm`, all MIT. The two addons are byte-identical to the npm `three@0.170.0` package except that `from 'three'` is rewritten to `from './three.module.js'` so they load without an import map.
- **`core.js`:** WebGLRenderer, PMREM environment from RoomEnvironment, camera and OrbitControls.
- **`machine.js`:** procedural dilution refrigerator: stage plates, coax lines, chip package.
- **`heroes.js`:** Bloch sphere with a state arrow driven by θ and φ, and amplitude bar charts.
- **`sim.js`:** 1 to 2 qubit state vector simulator. Complex amplitudes, gates as 2×2 or 4×4 unitaries, measurement by Born rule sampling then collapse and renormalisation.
- **`app.js`:** hash router, the six lesson pages with labs and quizzes, progress in `localStorage`, LTR wrapping for maths inside RTL text.
- **i18n:** `strings.en.js` is the source. `strings.ckb.js` is Sorani, with `dir: 'rtl'` and the Vazirmatn font. Keys and quiz answer indices match.

### Translating the site

1. Copy `strings.en.js` to a new `strings.<lang>.js` and translate every text value. Keep the keys and the quiz answer numbers.
2. In the new file set `lang` and, for Sorani, `dir: 'rtl'`. The layout flips to right-to-left and switches to Vazirmatn.
3. In `app.js`, change the strings import on line 2 to the new file.

## Toolchain

- **bun** for the frontend. On Windows: `irm bun.sh/install.ps1 | iex` (PowerShell), which puts it under `%USERPROFILE%\.bun\bin`. On macOS/Linux: `curl -fsSL https://bun.sh/install | bash`.
- **Poetry 2.x** under Python 3.12 or newer, for the backend. `backend/poetry.toml` sets `virtualenvs.in-project = true`, so the venv lands in `backend/.venv`.

## backend/

```
cd backend
poetry install
poetry run fastapi dev app/main.py     # http://localhost:8000, OpenAPI UI at /docs
```

- `pyproject.toml` uses PEP 621 `[project]` metadata with `package-mode = false`. Dependencies: `fastapi[standard]`, `pydantic` v2.
- `app/main.py` is the whole service:
  - `GET /health` returns `{"status": "ok"}`.
  - `GET /lessons?lang=en|ckb` returns `list[Lesson]`, where `Lesson { id: int, slug: str, title: str, lang: "en" | "ckb" }`. Titles come from a hardcoded table that mirrors the string files.
  - CORS allows `http://localhost:5173`.
- No database, auth or extra middleware, so it is easy to read top to bottom.

## frontend/

```
cd frontend
bun install
bun run dev        # http://localhost:5173, needs the backend running
bun run build      # type check (tsc -b) and production build into dist/
```

- Scaffolded with `bun create vite frontend --template react-ts`, then `bun add zod`. The template's demo assets were removed.
- `src/api.ts` holds zod schemas that mirror the pydantic models. `fetchLessons()` returns `LessonSchema.array().parse(...)`, so any drift between client and server throws at runtime instead of rendering bad data.
- `src/App.tsx` shows the API health and the lesson list, with a language switch. No router, no state library.
- `vite.config.ts` proxies `/api/*` to `http://localhost:8000`, stripping the `/api` prefix.
- `tsconfig.app.json` has `strict: true`.

## Deferred (not done yet)

1. **Course port.** Move `sim.js` into a typed TS module and wrap the three.js scenes in `@react-three/fiber` components. Labs and quizzes become React routes.
2. **i18n layer.** Move the string tables to i18next or a typed dictionary, with `dir` driven by the locale. Add Kurmanji later.
3. **RTL maths.** Isolate every formula in `<bdi dir="ltr">` or render with KaTeX. Test cases are `z1.png` to `z3.png`, which show |0⟩ appearing as ⟨0| and (1, 0) appearing as (0 ,1).
4. **Schema single-sourcing.** Generate TS types and zod schemas from FastAPI's OpenAPI (for example with `openapi-zod-client`) instead of mirroring them by hand.
5. **Content corrections.**
   - Lesson 2 should say the probabilities are |α|² and |β|², not α and β.
   - The normalisation rule should be |α|² + |β|² = 1.
6. **Infra.** pytest and Vitest, Ruff, ESLint/Prettier, CI on GitHub Actions, a deploy target for the API, and moving progress from `localStorage` to the server.
