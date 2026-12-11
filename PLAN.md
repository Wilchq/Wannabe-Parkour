# AFTERGLOW — plan

The full brief is in [`docs/DESIGN.md`](docs/DESIGN.md). This file tracks progress and records the decisions made along the way.
Legend: `[x]` done · `[ ]` open · `[~]` partly done / deferred

## M0 Setup
- [x] Brief saved verbatim to `docs/DESIGN.md`; this plan
- [x] Vite + TypeScript (strict) + Vitest, `base: './'`
- [x] Folder layout: `src/core`, `src/sim`, `src/gen`, `src/render`, `src/audio`, `src/ui`, `src/game`, `tests/` (only the folders that have code so far exist)
- [x] Seeded PRNG (`sfc32` + `cyrb128` string hash) with determinism tests
- [x] Fixed 60 Hz loop with accumulator and interpolation alpha (pure stepping logic is unit-tested)
- [x] Pixel-perfect canvas: internal height 240–300 px, width follows the aspect ratio, integer scaling in *device* pixels, nearest-neighbour, plus a fractional `fill` mode for later settings
- [x] Placeholder scene: Bayer-dithered dusk sky, seeded noise skyline, a bobbing runner-sized block (to check scaling crispness)
- [x] GitHub Actions: test + build on every push/PR, deploy to Pages on `main`
- [ ] **Needs the repo owner:** enable Pages (Settings → Pages → Source: *GitHub Actions*) and merge to `main` so the site goes live

## M1 Feel
- [ ] Input (keyboard via `event.code`, layout-aware labels), action buffer
- [ ] Tile grid + actor/solid collision with sub-pixel remainders (X then Y)
- [ ] Physics constants derived from the target table in `src/sim/physics.ts`
- [ ] Player state machine: Idle, Run, Jump, Fall, WallSlide, WallRun, LedgeHang, Mantle, Slide, Roll, Dead
- [ ] Jump: variable height, coyote, buffer, apex hang, fast-fall, terminal velocity
- [ ] Wall slide / wall jump (partial input lock), chimney climb, wall run
- [ ] Ledge grab + mantle/drop, auto-vault, slide + long jump, landing roll, flow speed
- [ ] Death, hit-stop, respawn at checkpoint
- [ ] Hand-built test room
- [ ] Debug overlay (F3): hitboxes, state, velocity, FPS, sliders, god mode, click-teleport
- [ ] Physics sanity tests (jump height/distance within 5 %)

## M2 Levels
- [ ] Recipe model + presets, path planner, ≥10 segment builders, pacing, checkpoints, goal
- [ ] Validator (macro solver + reachability graph), repair / regenerate / fallback
- [ ] Generation in a Web Worker; Seed + Daily modes; URL hash
- [ ] Tests: level hash determinism; 500+ seeds × biomes × difficulties validate

## M3 Look
- [ ] Palette, sprite atlas, player animations + verlet scarf
- [ ] Autotiling with seeded variation, chunked pre-rendered tile layers
- [ ] Parallax, lights + darkness layer, weather, particles, juice; two biomes

## M4 Sound
- [ ] Generative music, ambience, SFX, mixer, adaptive layers, optional track manifest

## M5 Game
- [ ] Menus, HUD, pause, results, best times, share links, settings, i18n (cs/en), gamepad + touch, Endless

## M6 AI
- [ ] zod recipe schema → JSON Schema, Anthropic + OpenAI-compatible providers, keyword fallback, set pieces, repair/fallback, recipe share links

## M7 Polish
- [ ] Third biome, accessibility, performance, README
- [ ] Stretch: ghost replay, key rebinding

## Decisions and notes
- **Toolchain versions:** Vite 8, Vitest 5, TypeScript 7 (latest at setup time).
- **Device-pixel scaling:** the integer scale is chosen in device pixels (`innerHeight × devicePixelRatio`), so on HiDPI and fractional-zoom displays every art pixel is an exact block of physical pixels. The internal height is the largest one in 240–300 that still fits the window at that scale; the width is clamped to 320–640 so ultra-wide windows get letterboxed instead of revealing too much level.
- **Tiny windows** (below 240 device px high) fall back to fractional downscaling rather than cropping.
- **Spiral-of-death guard:** the loop caps simulated catch-up at 8 steps per frame (e.g. after a tab switch) and drops the rest, which keeps the simulation deterministic per step.
- **Pages deploy** only runs on `main`; other branches and PRs run tests and build only.
