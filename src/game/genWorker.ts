/// <reference lib="webworker" />
/** Web Worker: generates and validates a level off the main thread. */
import { generateLevel } from '../gen/generate';
import { type LevelRecipe, RecipeSchema } from '../gen/recipe';
import { packLevel } from '../gen/transfer';

export interface GenRequest {
  id: number;
  recipe: LevelRecipe;
}

export type GenResponse = { id: number; ok: true; level: ReturnType<typeof packLevel> } | { id: number; ok: false; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<GenRequest>) => {
  const { id } = e.data;
  try {
    const recipe = RecipeSchema.parse(e.data.recipe);
    const t0 = performance.now();
    const packed = packLevel(generateLevel(recipe), performance.now() - t0);
    const res: GenResponse = { id, ok: true, level: packed };
    scope.postMessage(res, [packed.tiles.buffer]);
  } catch (err) {
    const res: GenResponse = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
    scope.postMessage(res);
  }
};
