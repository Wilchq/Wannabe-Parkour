import { BIOMES } from './biomes';
import { Input } from './core/input';
import { startLoop } from './core/loop';
import { LevelGenerator } from './game/levelClient';
import { recipeFromSeed } from './gen/recipe';
import { randomSeedName } from './gen/seeds';
import { PlayScene } from './game/playScene';
import { levelKey, parseHash, type Route, routeToHash } from './game/share';
import { type StorageLike, submitResult } from './game/saves';
import { buildTestRoom } from './game/testRoom';
import { Screen } from './render/screen';
import type { World } from './sim/world';
import { showControlsHint } from './ui/hint';
import { Hud } from './ui/hud';
import { DIM, el, FONT, PANEL_BG } from './ui/panel';
import { ResultsCard, type ResultsView } from './ui/results';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #game canvas');

const screen = new Screen(canvas);
const input = new Input();
const generator = new LevelGenerator();
const storage: StorageLike | null = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

/** Crypto randomness for UI choices (new seeds); the simulation never uses it. */
function uiRandom(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
}

let scene: PlayScene | null = null;
let hud: Hud | null = null;
let results: { card: ResultsCard; view: ResultsView } | null = null;
let route: Route = parseHash(location.hash, new Date());
let loadToken = 0;
const loading = el(
  'div',
  `position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);padding:6px 12px;background:${PANEL_BG};` +
    `color:${DIM};font:${FONT};border-radius:3px;display:none;z-index:6;`,
);
document.body.append(loading);

function clearRun(): void {
  results?.card.dispose();
  results = null;
  hud?.dispose();
  hud = null;
}

async function load(r: Route): Promise<void> {
  const token = ++loadToken;
  route = r;
  const debugOpen = scene?.debugOpen ?? false;
  clearRun();

  if (r.kind === 'room') {
    scene?.dispose();
    scene = new PlayScene(screen, input, { level: buildTestRoom(), debug: { seed: 'test-room' }, debugOpen });
    hud = new Hud('Test room');
    return;
  }

  const recipe = recipeFromSeed(r.seed, r.overrides);
  loading.textContent = `building ${r.seed}…`;
  loading.style.display = 'block';
  const g = await generator.generate(recipe);
  if (token !== loadToken) return; // a newer request won
  loading.style.display = 'none';

  scene?.dispose();
  const biome = BIOMES[recipe.biome].name.en;
  const label = r.daily ? `Daily ${r.seed.slice(6)} · ${biome}` : `${r.seed} · ${biome}`;
  const fallbacks = g.segments.filter((s) => s.fallback).length;
  scene = new PlayScene(screen, input, {
    level: g.level,
    debug: {
      seed: r.seed,
      path: g.path,
      genInfo:
        `gen ${g.ms.toFixed(0)} ms · ${g.probes} probes\n` +
        `${recipe.biome} · len ${recipe.length} · diff ${recipe.difficulty.start.toFixed(2)}→${recipe.difficulty.end.toFixed(2)}` +
        (fallbacks ? ` · ${fallbacks} fallback` : ''),
    },
    debugOpen,
    onRegenerate: newLevel,
    onFinish: (w) => finish(w, label),
  });
  hud = new Hud(label);
}

function finish(w: World, title: string): void {
  const result = {
    frames: w.frames,
    deaths: w.deaths,
    shards: w.collected.size,
    totalShards: w.level.entities.filter((e) => e.kind === 'shard').length,
  };
  const { previous, isBest } = submitResult(storage, levelKey(route), result);
  const view: ResultsView = {
    title,
    result,
    previous,
    isBest,
    shareUrl: `${location.origin}${location.pathname}${routeToHash(route)}`,
    onRetry: retry,
    onNew: newLevel,
  };
  results?.card.dispose();
  results = { card: new ResultsCard(view), view };
}

function retry(): void {
  results?.card.dispose();
  results = null;
  scene?.restart();
  canvas!.focus();
}

function newLevel(): void {
  const next: Route = { kind: 'level', daily: false, seed: randomSeedName(uiRandom), overrides: {} };
  location.hash = routeToHash(next); // -> hashchange -> load
  canvas!.focus();
}

window.addEventListener('hashchange', () => void load(parseHash(location.hash, new Date())));
input.onKey((code) => {
  if (results) results.card.key(code, results.view);
});

canvas.focus();
void showControlsHint();
void load(route);

startLoop({
  update: () => {
    const frame = input.sample();
    if (!scene) return;
    scene.update(frame);
    hud?.update(scene.world);
  },
  render: (alpha) => {
    if (scene) scene.render(alpha, performance.now());
    else {
      screen.ctx.fillStyle = '#0d0b14';
      screen.ctx.fillRect(0, 0, screen.width, screen.height);
    }
  },
});

// Dev builds only: lets browser tests reach the running scene. Stripped from production.
if (import.meta.env.DEV) Object.assign(window, { __afterglow: { scene: () => scene } });
