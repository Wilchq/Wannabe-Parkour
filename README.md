# AFTERGLOW

A momentum-based, procedurally generated pixel-art parkour platformer for the web, with generative ambient music. Every level comes from a seed, or from a sentence you type.

> 🚧 Early development. The current build is the M0 setup: a pixel-perfect placeholder scene. See [`PLAN.md`](PLAN.md) for progress and [`docs/DESIGN.md`](docs/DESIGN.md) for the design brief.

**Play:** https://wilchq.github.io/Wannabe-Parkour/ (once GitHub Pages is enabled)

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
