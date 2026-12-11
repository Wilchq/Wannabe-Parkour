# AFTERGLOW (working title) — build brief: a procedural 2D pixel-art parkour platformer for the web

You are a senior game developer and technical artist. Build a complete, polished browser game from this brief and deploy it as a static site on GitHub Pages.

Before writing any code, save this brief verbatim to `docs/DESIGN.md` and create `PLAN.md`, a milestone checklist you keep up to date. Work milestone by milestone (section 10). Within a milestone, work autonomously: if something is ambiguous, pick the sensible option, note it in PLAN.md and keep going. If this brief ever conflicts with good game feel, choose feel and tell me why.

## 1. Vision
A momentum-based parkour platformer: flowing runs through procedurally generated pixel-art worlds (neon rooftops in the rain, overgrown ruins at dusk, frozen peaks under the aurora), carried by calm generative ambient music. Every level comes from a seed, or from a sentence the player types, which an AI turns into a level.
Feel: Celeste-tight, forgiving controls plus Mirror's Edge-style flow. Mood: cozy, melancholic, atmospheric, never stressful: instant restarts, no lives, no game over.

Priorities, in order (when in doubt, protect the higher one):
1. Movement feels great.
2. Every generated level is beatable.
3. Atmosphere: pixel art, light, ambient music.
4. AI prompt-to-level.

## 2. Tech and hard constraints
- TypeScript (strict) + Vite + Canvas 2D with a small custom engine (no game framework: we need full control over physics and determinism). Allowed dependencies: vite, typescript, vitest, zod, lz-string, optionally Tone.js for audio. Anything else only if clearly justified (note why in PLAN.md).
- 100% static: no backend, no secrets. Everything except AI mode works offline after the first load (no CDNs).
- All art and audio are generated in code at startup: zero required asset files. Optional drop-in assets (PNG spritesheets, music files) can override them later.
- Deterministic simulation: fixed 60 Hz timestep with an accumulator (render interpolated, drawn on whole pixels), seeded PRNG (e.g. sfc32 + a string hash), never `Math.random()` in simulation or generation. Same seed + same inputs = same result.
- `src/sim` and `src/gen` are DOM-free, so they run in Node (tests) and in a Web Worker (level generation).
- Deploy with GitHub Actions to GitHub Pages on every push to `main` (npm ci, test, build, deploy-pages). Set Vite `base: './'` so it works under `/<repo>/`.
- All GitHub Pages project sites of one user share a single origin: prefix every localStorage/sessionStorage key with `afterglow:`.
- Read keys via `event.code` so controls work on QWERTZ (Czech) keyboards; show key labels via `navigator.keyboard.getLayoutMap()` where available.
- Suggested layout: `src/core` (loop, input, rng, math), `src/sim` (physics, player state machine, entities, level model), `src/gen` (recipes, path planner, segment builders, validator, ai), `src/render` (atlas, autotiling, parallax, lights, particles), `src/audio` (music, sfx, mixer), `src/ui` (menus, HUD, i18n), `src/game` (scenes, modes, saves), `tests/`.

## 3. Player and movement
Celeste/TowerFall-style actor-solid collision: integer-pixel movement with sub-pixel remainders, AABB vs. tile grid, resolve X then Y. Tiles are 16×16 px; player hitbox ≈10×18 px (≈10×10 when sliding or rolling). The player is an explicit state machine: Idle, Run, Jump, Fall, WallSlide, WallRun, LedgeHang, Mantle, Slide, Roll, Dead.

Moveset:
- Run with acceleration/deceleration; slightly reduced but responsive air control. Chaining moves without stopping builds "flow" speed above the base run speed (up to a cap); stopping or bonking into a wall resets it.
- Jump: variable height (releasing early cuts upward velocity), coyote time, jump buffering, apex hang (lower gravity near the apex while jump is held), fast-fall by holding down, terminal velocity.
- Wall slide (slower fall while pushing into a wall) and wall jump (kick away with a brief, partial lock of horizontal input); alternating between two walls climbs a chimney.
- Wall run: hitting a wall at speed converts momentum into a short run up the wall.
- Ledge grab: auto-grab when the hands reach a ledge corner; up/jump = mantle, down = drop.
- Auto-vault over 1-tile obstacles at speed, with minimal speed loss.
- Slide: down while running; low hitbox, keeps momentum, fits under 1-tile gaps; jumping out of a slide = long jump.
- Landing roll: press down just before landing from a big drop to roll and keep speed (missing it only costs speed, never health).

Starting targets (derive constants from these, keep them all in `src/sim/physics.ts`, tune later):
| quantity | target |
|---|---|
| base run speed / flow cap | 9 / 14 tiles/s |
| time to full speed / to stop | ~0.15 s / ~0.08 s |
| full jump | 3.5 tiles high, ~0.35 s to apex; tap ≈ 1.25 tiles |
| running jump at base speed | clears a 5–6 tile gap |
| coyote time / jump buffer | 0.10 s / 0.12 s |
| wall-slide speed / terminal velocity | 5 / 22 tiles/s |

Death: hazards kill instantly, then ~50 ms hit-stop, a pixel burst, and respawn at the last checkpoint in under 0.5 s. Deaths are counted, never punished.

Debug overlay (F3): hitboxes, state, velocity, FPS, seed, golden path and jump arcs, live sliders for every physics constant, god mode, click-to-teleport, R = regenerate the level.

## 4. Procedural levels, always beatable
Pipeline: `LevelRecipe + seed -> Level`, fully deterministic.
1. Recipe: biome, time of day, weather, length, difficulty curve, mechanics to emphasize, segment sequence or weights, music mood. Recipes come from presets, from the seed, or from the AI (section 5).
2. Path planner: lays out the golden path as a chain of segments with entry/exit points; mostly left to right, with climbs, drops and vertical shafts; segments never overlap.
3. Segment builders: at least 10 parametric types `(rng, difficulty 0–1, entry) -> tiles + entities + exit`, e.g. gap run, rooftop run with vaults, wall-jump chimney, wall-run climb, ledge-grab drop shaft, slide tunnel, spike corridor, crumbling bridge, spring ascent, moving-platform crossing, rest area with checkpoint. Builders place jumps with a reachability model derived from the real physics constants, with safety margins that shrink as difficulty rises.
4. Pacing: rhythm groups (Launchpad-style): intense sequences alternate with short breathers; a checkpoint every ~30–45 s of play; difficulty follows the recipe curve.
5. Decoration (cosmetic only, never collision): autotiling, props, foliage, lights, background details, particle emitters.
6. Validator: a solver that steps the real physics through a library of input macros (runs and jumps with different hold times, wall-jump chains, slides, mantles) between standable positions, builds a reachability graph and checks start -> every checkpoint -> goal. Validate per segment in the Web Worker. On failure, repair (add a foothold, shorten a gap, lower a wall) or regenerate that segment from a derived seed; after N failed tries, fall back to a known-safe segment.
7. Collectibles: optional off-path light shards that reward skill, validated as reachable and escapable.

Level elements: solid tiles, one-way platforms, spikes and other hazards (always visually distinct), crumbling platforms, springs, moving platforms, checkpoints (lanterns), goal (portal), shards.

Modes:
- Seed: a finite level from a human-readable seed (e.g. `amber-fox-42`); personal best saved locally.
- Daily: seed = today's UTC date, so everyone plays the same level.
- Endless: segments stream in ahead of the player (generated and validated in the worker); difficulty rises with distance; score = distance.
- AI Prompt: section 5.
Every level is shareable via the URL hash (`#seed=…&biome=…&len=…&diff=…`, or an lz-string-compressed recipe).

## 5. AI prompt -> level
The player types e.g. "foggy neon rooftops at night, lots of wall jumps, ends with a long slide under collapsing billboards, medium difficulty".
- The LLM does NOT draw the whole map tile by tile (LLMs are bad at spatial precision). It returns a `LevelRecipe` JSON: title, one-line intro, biome, time of day, weather, a palette tweak within safe limits, length, difficulty curve, an ordered list of segments (catalog type + intensity + note), optional set pieces and a music mood. The normal generator then builds a guaranteed-beatable level from it.
- Set pieces: the AI may also draw up to 3 small hand-made sections as ASCII grids (max 40×16) with a fixed legend (`#` solid, `=` one-way, `^` spikes, `C` checkpoint, `*` shard, `.` air). Each goes through the validator: auto-repair if possible, otherwise drop it.
- Define the schema once in zod and derive the JSON Schema for the LLM from it. With Anthropic, use structured outputs (`output_config.format` with `type: "json_schema"`). The API schema can't express numeric ranges or string lengths and needs `additionalProperties: false`, so always re-validate and clamp with zod. On invalid output, send the errors back once for a fix, then fall back gracefully.
- Providers behind one interface: (a) the Anthropic Messages API called directly from the browser with the player's own key (BYOK, header `anthropic-dangerous-direct-browser-access: true`), model configurable, default `claude-haiku-5-5`; (b) any OpenAI-compatible endpoint (OpenRouter, local Ollama or LM Studio) with base URL + key + model. Document the CORS setup in the README.
- Keys never go into the repo or the bundle. Keep the key in sessionStorage; "remember on this device" is opt-in (localStorage); add a "forget key" button and a clear note that requests go straight from the browser to the provider.
- No key? The prompt box still works: a local keyword parser maps words (snow, night, rain, hard, wall, slide, long, chill…) onto a recipe.
- While generating, show a small animated pixel loading scene, then the AI's title and intro line on the level card. Share links contain the recipe, not the prompt, so a shared level reproduces exactly without an API key.

## 6. Art direction
- Pixel-perfect: internal resolution ≈480×270 (height 240–300 px, width adapts to the aspect ratio), integer scaling only, nearest-neighbor, `imageSmoothingEnabled = false`, camera snapped to whole pixels. No blur, no sub-pixel shimmer.
- All art is generated in code at boot into one sprite atlas: sprites as palette-indexed pixel strings plus small drawing helpers. One master palette (~32 colors, Lospec-style) in `palette.ts`; each biome uses a restricted subset. Ordered (Bayer) dithering for sky gradients, fog and light falloff.
- Player: a small hooded runner (~12×20 px) with a long scarf simulated as a verlet chain. Animations: idle (breathing), run (8 frames), jump, apex, fall, wall slide, wall run, ledge hang, mantle, slide, roll, landing squash, death burst.
- Tiles: neighbor-aware autotiling (edges, corners, grass/snow caps) with seeded variation (cracks, moss, bricks, lit windows), so surfaces never look repetitive.
- Backgrounds: 3–5 procedurally generated parallax layers per biome: sky gradient, sun/moon/stars or aurora, far skyline or mountains from noise, mid-ground silhouettes, fog bands.
- Lighting: cheap 2D lights (street lamps, neon signs, fireflies, crystals, a soft player glow) over a time-of-day darkness layer, in palette colors.
- Weather and particles: rain with splashes, snow, falling leaves, fireflies, dust motes, drifting fog; landing dust, wall-slide dust, speed lines at high flow.
- Juice: squash and stretch, subtle screen shake (can be turned off), camera look-ahead in the movement direction, tiny hit-stops.
- Readability first: the gameplay layer always pops. Walkable surfaces have bright top edges, hazards use a reserved color and a distinct silhouette, backgrounds are darker and desaturated.
- v1 biomes: Neon Rooftops (night, rain), Overgrown Ruins (dusk, fireflies), Frozen Peaks (snow, aurora). A biome is one data file: palette, tile style, background, weather, lights, music mood, segment weights. Adding a biome = adding one file.

## 7. Audio
- Generative ambient music via Web Audio (Tone.js allowed), seeded by level seed + biome mood, so every level has its own consistent soundtrack: slowly evolving pad chords (detuned oscillators into a low-pass with a slow LFO), sparse bell/pluck melodies in a per-biome mode (pentatonic, dorian, lydian…) built from overlapping loops of different lengths (Eno-style), a soft sub drone, a generated convolution reverb plus ping-pong delay, faint tape hiss, and a biome ambience bed (rain, wind, night insects).
- Adaptive: a soft pulse/arp layer fades in with flow speed; a low-pass closes on pause and briefly on death; checkpoints get a gentle swell; biomes crossfade. Never jarring.
- SFX synthesized sfxr-style: jump, soft/hard landing, wall slide, wall jump, mantle, slide, roll, spring, checkpoint, shard, death, UI. Pitched sounds (shards, checkpoints) are tuned to the current musical scale.
- Optional drop-in tracks: if `public/music/manifest.json` lists files for a biome, crossfade-loop those instead and show their credits in-game.
- Mixer: master/music/SFX volumes, M = mute, master limiter, no clicks (always ramp gains), audio starts on the first user input (autoplay policy), pauses when the tab is hidden, light on CPU.

## 8. UI and UX
- Title screen: animated parallax scene with music; menu: Play (Daily, Seed, Endless, AI Prompt), Settings, Controls, Credits.
- HUD: minimal (timer, deaths, shards). Pause: resume, restart, restart from checkpoint, copy share link, settings, quit.
- Results: time, deaths, shards, personal best, share link, next level.
- Controls: keyboard (arrows/WASD, jump = Space/Z/K, slide/roll = down or Shift), gamepad (Gamepad API), on-screen touch buttons on touch devices. Key rebinding is a stretch goal.
- Settings: volumes, screen shake, reduce motion/flashes, pixel-perfect vs. fill scaling, timer on/off, language, AI provider.
- UI in Czech and English (auto-detected from the browser); all strings in one i18n file.
- Local saves: settings, best times per seed, daily results.

## 9. Quality bar
- Vitest: PRNG determinism; same seed -> identical level hash; the validator passes 500+ random seeds × all biomes × difficulty levels (runs in CI); physics sanity (jump height and distance within 5% of the targets); the recipe schema accepts good and rejects bad fixtures, including malformed AI responses.
- Stable 60 FPS on a mid-range laptop (pre-render static tile layers into chunked offscreen canvases); zero console errors; first load under 2 s.
- Clean, readable code with brief comments; no dead code. README: play link, controls, how AI mode works (BYOK, privacy), local dev, credits and licenses (code under MIT).

## 10. Milestones
After each milestone: run tests and build, commit, update PLAN.md, tell me what changed and how to try it, then stop and wait for my go-ahead.
- M0 Setup: Vite + TS + Vitest, Pages workflow, pixel-perfect canvas, empty scene live on GitHub Pages.
- M1 Feel: loop, input, collision, the full moveset in a hand-built test room, debug overlay with live tuning. The most important milestone: polish until running and jumping feel great.
- M2 Levels: recipes, path planner, segment builders, checkpoints and goal, validator, Seed and Daily modes, tests over many seeds.
- M3 Look: sprite atlas, player animations + scarf, autotiling, parallax, lighting, weather, juice; two biomes.
- M4 Sound: generative music, SFX, mixer, adaptive layers, optional track manifest.
- M5 Game: menus, HUD, pause, results, best times, share links, settings, i18n, gamepad + touch, Endless mode.
- M6 AI: recipe schema, providers, keyword fallback, set pieces, repair/fallback, shareable recipe links.
- M7 Polish: third biome, accessibility, performance, README. Stretch: ghost replay of your best run (deterministic input recording), key rebinding.
