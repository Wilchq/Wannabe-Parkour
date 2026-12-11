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
- [x] Golden path overlay and "R = regenerate" (done in M2)

### M1.1 Feel pass (feedback: "stiff, not smooth")
- [x] Camera holds its height during jumps (platform-snap): follows at once when falling below the last surface, and only after climbing 72 px above it
- [x] Player drawn relative to the unrounded camera: steady on screen instead of 1 px jitter while running
- [x] Air momentum carries: no-input air drag 200 px/s² (was 810), reversing in the air still brakes hard
- [x] Speed mantle: grabbing a ledge at ≥ 80 % run speed (or from a wall run) climbs straight over, 40 % faster, keeping speed
- [x] Vault arc clears a single block in one hop instead of landing on it and dropping off
- [x] Runner: squash & stretch on jump/land/grab, four-step run cycle with bob, verlet scarf (pulled forward from M3)

**Measured with the real simulation (M1.1):** full jump 56 px = 3.5 tiles (apex at 0.33 s), tap 20 px = 1.25 tiles, running jump 98 px ≈ 6.1 tiles, full speed in 9 frames, stop in 5 frames. (Running jump is 6.4 tiles since M2.1.)

## M2 Levels
- [x] `LevelRecipe` in zod (`src/gen/recipe.ts`): seed, biome, time of day, weather, length, difficulty curve, mechanic emphasis, optional fixed segment list. Seed recipes draw biome/difficulty/emphasis from the seed; biome data files hold the segment weights
- [x] 12 segment builders (`src/gen/segments.ts`): rest, gaps, rooftops, chimney, wall climb, drop shaft, slide tunnel, spike corridor, crumble bridge, spring ascent, one-way stairs, descent. Gap widths come from `Reach`, which measures the real running-jump arc per height difference
- [x] Planner (`src/gen/generate.ts`): segments placed left to right in rhythm groups of 2–4 with rising intensity, breathers between groups, vertical drift kept inside the level, type picked from biome weights × emphasis × room to climb/drop
- [x] Checkpoint lanterns on breathers every ~30–45 s of estimated play, goal portal on a final runway, optional shards (kept only if reachable *and* escapable)
- [x] New tiles: crumble (gives way 0.5 s after being stood on, returns 2.5 s later) and spring (launches ~7 tiles up)
- [x] Validator (`src/gen/validator.ts`): macro solver running the *real* `stepPlayer` from rest (edge jump, run-up jumps at distances before the edge × hold lengths × keep/release steering, walk-off, wall-jump chain, slide / slide-jump, standing jumps), greedy best-first over standable spans
- [x] Repair: each segment is validated as it is built (with 8 columns of run-up); on failure it is rebuilt with a new sub-seed at lower intensity (4 tries), then replaced by an easy gap segment, then by a flat rest. All per segment, so one bad build never rejects a level
- [x] Generation in a Web Worker (`src/gen/worker.ts` + `client.ts`, with a main-thread fallback); ~80 ms average, < 300 ms worst case
- [x] Modes: no hash = today's Daily (`daily-YYYY-MM-DD`, UTC), `#seed=…&biome=…&len=…&diff=…` = Seed. `#room=test` keeps the M1 test room
- [x] Minimal HUD (timer, deaths, shards) and finish card with local personal best (`afterglow:pb:<level>`), again / new level / copy link
- [x] Debug overlay: golden path (the validator's actual trajectories), R = new random level (stays in debug), T = restart, generation stats
- [x] Tests: same seed → identical level hash; every segment type builds at low/mid/high intensity without fallback; validator fixtures (positive and negative); **504 levels (168 seeds × 3 biomes, 4 difficulties) each validated end to end** start → every checkpoint → goal with a fresh whole-level validator; share-link and personal-best tests
- [~] Moving platforms: deferred (see decisions)

### M2.1 Falling pass (feedback: "falling feels too fast and not smooth")
- [x] Max fall speed 20 → 15 tiles/s; fast-fall (hold down) 22 → 20 tiles/s
- [x] Gravity eases out (smoothstep) over the last 30 % of the cap instead of hitting a hard limit; above the cap (e.g. releasing fast-fall) speed eases back down instead of snapping
- [x] After the apex, the heavier fall gravity blends in over the first 120 px/s of downward speed instead of switching on at once; the multiplier itself drops from 1.54× to 1.33×
- [x] Camera eases the view down while falling (focus moves from 64 % to 42 % of the screen height), so the landing is visible
- [x] Test: fall acceleration never changes by more than 40 % of a gravity step between frames

**Now:** a 10-tile drop takes 0.77 s (was 0.60 s); running jump 6.4 tiles in 0.72 s of air (was 6.0 in 0.67 s).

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
- **Max fall speed** is 15 tiles/s normally (was 20, see M2.1); holding down fast-falls to the 20 tiles/s terminal velocity.
- **Hard landings are measured by fall height (> 7 tiles), not impact speed (feel).** Every full jump reaches the fall-speed cap, so a speed threshold turned each normal jump into a speed-killing hard landing. Wall slides and ledge hangs reset the fall height.
- **Landing roll is forgiving (feel):** a slide press in the last 0.18 s before landing *or* holding down/Shift at landing both roll. Fast-falling (hold down) into a big drop therefore rolls naturally, which fits the "never stressful" mood.
- **Slides keep full speed under low ceilings (feel):** with friction everywhere, crossing a long tunnel meant ~2 s of crawling, which kills flow. In the open a slide covers ~5.7 tiles from base speed.
- **Flow:** +12 px/s per chained move (wall jump, wall run, vault, long jump, roll, a jump within 0.12 s of landing at full speed), capped at the 14 tiles/s flow cap. It resets on stopping for 0.1 s, turning around on the ground, a ground bonk, a hard landing, stalling on a wall for 0.4 s, and death.
- **Ledge auto-mantle:** holding toward the wall for 0.12 s while hanging climbs up automatically, so running climbs stay fluid; up/jump mantles immediately.
- **Vault vs. wall run:** wall states are suppressed for the 0.15 s of a vault hop, otherwise brushing the obstacle turned every vault into a wall run.
- **Single-wall climbing is impossible by design** (kick strength and lock time), so level walls are only scalable as chimneys or with a wall run; there is a test for this.
- **Gamepad** support came early (cheap, and it helps tuning feel); touch controls stay in M5.
- **Validation is per segment *and* end to end.** Segments are proven while generating (cheap, local, allows repair); the test suite re-proves whole levels from scratch, which also catches bad joins between segments. An offline sweep of 1,200 levels (lengths 8–40, all biomes, difficulty 0–1) found 0 unbeatable levels.
- **Run-up jumps are triggered by distance before the edge, not by frame count.** Frame-based run-ups only covered the start of long merged floors; distance triggers (every 36 px past the first 250 px) let the solver jump from anywhere along a span, e.g. up onto one-way stairs hanging over a long floor.
- **The validator never relies on frame-perfect tricks.** An 8-tile gap is crossable only with a pixel-exact slide-jump, so the builders never ask for more than the comfortable running-jump distance at each height (`Reach.maxGap` with an intensity-dependent safety margin of 6–28 px).
- **Moving platforms are deferred (M7 stretch).** They need a time dimension in the solver (the platform's phase when you jump), which multiplies validation cost, while crumble bridges and springs already give the "something changes under you" moments. Not worth risking "every level beatable" for now.
- **Daily share links use the dated seed** (`#seed=daily-2026-12-11`), so a shared Daily keeps working after the day ends.
- **R in debug makes a new level** (brief: "R = regenerate"); restart moved to T.
- **HUD and finish card are minimal DOM overlays** (crisp text); the real menus, HUD and results screen are M5.
- **Running-jump distance 6 → 6.5 tiles (feel over the brief).** With jump height and apex time fixed, a 6-tile running jump leaves only ~0.32 s for the fall, which forces a near-20 tiles/s landing: that was the harsh, fast fall. Allowing 6.5 tiles (still "clears a 5–6 tile gap", now comfortably) gives the fall room to be slower and eased. Gap widths are measured from the real arc (`Reach`), so levels adapt automatically; all 504 suite levels still validate end to end.
