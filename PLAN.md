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
- [x] Pages enabled and live at https://wilchq.github.io/Wannabe-Parkour/

## M1 Feel
- [x] Input: keyboard via `event.code` (QWERTZ-safe), taps shorter than a step are latched, layout-aware key labels, basic standard-mapping gamepad
- [x] Tile grid + actor collision with sub-pixel remainders (X then Y), one-way platforms (down + jump drops through), auto-oriented spikes
- [x] Physics constants derived from the target table in `src/sim/physics.ts` (gravity/jump speed solved *including* apex hang; fall gravity bisected to hit the running-jump distance; jump-cut solved for the tap height)
- [x] Player state machine: Idle, Run, Jump, Fall, WallSlide, WallRun, LedgeHang, Mantle, Slide, Roll, Dead
- [x] Jump: variable height, coyote, buffer, apex hang, fast-fall, terminal velocity, ceiling corner correction, airborne step-up onto corners
- [x] Wall slide, wall jump with partial input lock, chimney climbing (single walls cannot be climbed), wall run
- [x] Ledge grab (auto) → mantle (up/jump, or keep holding toward the wall), drop (down), jump away (away + jump)
- [x] Auto-vault, slide (+ forced slide under ceilings), long jump out of a slide, landing roll, flow speed
- [x] Death → 3-frame hit-stop, pixel burst, respawn at the checkpoint in 0.35 s
- [x] Hand-built test room covering every move, checkpoints, a shard and a goal
- [x] Follow camera with speed-based look-ahead, interpolated and pixel-snapped
- [x] Debug overlay (F3): hitboxes + hazard boxes, state/velocity/flow/FPS/seed, jump-arc preview, a slider for every physics constant (reset / copy JSON), god mode, click-to-teleport, R = restart
- [x] Tests: physics targets within 5 %, every move, world rules, determinism
- [~] Golden path overlay and "R = regenerate" need generated levels → M2

### M1.1 Feel pass (feedback: "stiff, not smooth")
- [x] Camera holds its height during jumps (platform-snap): follows at once when falling below the last surface, and only after climbing 72 px above it
- [x] Player drawn relative to the unrounded camera: steady on screen instead of 1 px jitter while running
- [x] Air momentum carries: no-input air drag 200 px/s² (was 810), reversing in the air still brakes hard
- [x] Speed mantle: grabbing a ledge at ≥ 80 % run speed (or from a wall run) climbs straight over, 40 % faster, keeping speed
- [x] Vault arc clears a single block in one hop instead of landing on it and dropping off
- [x] Runner: squash & stretch on jump/land/grab, four-step run cycle with bob, verlet scarf (pulled forward from M3)

**Measured with the real simulation:** full jump 56 px = 3.5 tiles (apex at 0.33 s), tap 20 px = 1.25 tiles, running jump 98 px ≈ 6.1 tiles, full speed in 9 frames, stop in 5 frames.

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
- **Running-jump target** is read as *take-off to landing distance = 6 tiles*; with the 10 px hitbox that clears a 6-tile gap and 5 comfortably, matching "clears a 5–6 tile gap".
- **Max fall speed** is 20 tiles/s normally; holding down fast-falls to the 22 tiles/s terminal velocity. A plain jump already lands at ~20 tiles/s, so a lower cap would have broken the jump-distance target.
- **Hard landings are measured by fall height (> 7 tiles), not impact speed (feel).** Every full jump reaches the fall-speed cap, so a speed threshold turned each normal jump into a speed-killing hard landing. Wall slides and ledge hangs reset the fall height.
- **Landing roll is forgiving (feel):** a slide press in the last 0.18 s before landing *or* holding down/Shift at landing both roll. Fast-falling (hold down) into a big drop therefore rolls naturally, which fits the "never stressful" mood.
- **Slides keep full speed under low ceilings (feel):** with friction everywhere, crossing a long tunnel meant ~2 s of crawling, which kills flow. In the open a slide covers ~5.7 tiles from base speed.
- **Flow:** +12 px/s per chained move (wall jump, wall run, vault, long jump, roll, a jump within 0.12 s of landing at full speed), capped at the 14 tiles/s flow cap. It resets on stopping for 0.1 s, turning around on the ground, a ground bonk, a hard landing, stalling on a wall for 0.4 s, and death.
- **Ledge auto-mantle:** holding toward the wall for 0.12 s while hanging climbs up automatically, so running climbs stay fluid; up/jump mantles immediately.
- **Vault vs. wall run:** wall states are suppressed for the 0.15 s of a vault hop, otherwise brushing the obstacle turned every vault into a wall run.
- **Single-wall climbing is impossible by design** (kick strength and lock time), so level walls are only scalable as chimneys or with a wall run; there is a test for this.
- **Gamepad** support came early (cheap, and it helps tuning feel); touch controls stay in M5.
