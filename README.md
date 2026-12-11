# AFTERGLOW

A momentum-based, procedurally generated pixel-art parkour platformer for the web, with generative ambient music. Every level comes from a seed, or from a sentence you type.

> 🚧 Early development. The current build is M1: the full moveset in a hand-built test room (placeholder art). See [`PLAN.md`](PLAN.md) for progress and [`docs/DESIGN.md`](docs/DESIGN.md) for the design brief.

**Play:** https://wilchq.github.io/Wannabe-Parkour/

## Controls

| action | keyboard | gamepad |
|---|---|---|
| move | ←/→ or A/D | d-pad / left stick |
| jump (hold for height, also wall jump) | Space, Z or K | A / Y |
| slide (while running), landing roll, fast-fall, drop from ledge | ↓ / S or Shift | B / X / triggers |
| mantle up a ledge | ↑ / W, jump, or keep holding toward the wall | d-pad up |
| debug overlay | F3 | |

Keys are read by physical position, so on a QWERTZ keyboard "Z" is the key labelled Y.

Moves happen automatically where it makes sense: run into a 1-tile obstacle at speed to vault it, hit a wall at speed to run up it, and reach a ledge with your hands to grab it.

## Local development

Requires Node 22+.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

`npm run dev` serves the game at http://localhost:5173. `npm run build` type-checks and writes a static site to `dist/`.

## Deployment

`.github/workflows/deploy.yml` runs the tests and the build on every push and pull request. Pushes to `main` also deploy `dist/` to GitHub Pages. One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## License

Code under the [MIT License](LICENSE).
