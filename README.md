# Quantum, from the machine up

A hands-on quantum computing course in Kurdish (Sorani): six lessons, each with a live 3D lab and a quiz.

## Run the course site

Plain HTML + JavaScript, no build step. Serve this folder with any static server (it uses ES modules, so double-clicking `index.html` won't work):

```
python3 -m http.server
```

## Repo layout

- `index.html`, `app.js`, `sim.js`, `machine.js`, `heroes.js`, `core.js`, `strings.*.js`: the course site
- `vendor/`: three.js r170 (MIT licence)
- `backend/`: minimal FastAPI service (Poetry)
- `frontend/`: minimal React + TypeScript + zod app (bun)
- `docs/`: architecture, setup and translation notes. Start with [docs/README.md](docs/README.md).
