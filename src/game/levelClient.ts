/**
 * Main-thread side of level generation: posts recipes to the worker. If workers are unavailable
 * (or the worker fails to load), generates on the main thread instead: same code, same result.
 */
import { generateLevel, type GeneratedLevel } from '../gen/generate';
import type { LevelRecipe } from '../gen/recipe';
import { packLevel, unpackLevel } from '../gen/transfer';
import type { GenRequest, GenResponse } from './genWorker';

type Pending = { resolve: (g: GeneratedLevel & { ms: number }) => void; reject: (e: Error) => void };

export class LevelGenerator {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();

  constructor() {
    try {
      this.worker = new Worker(new URL('./genWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<GenResponse>) => this.receive(e.data);
      this.worker.onerror = () => this.failOver();
    } catch {
      this.worker = null;
    }
  }

  generate(recipe: LevelRecipe): Promise<GeneratedLevel & { ms: number }> {
    if (!this.worker) return Promise.resolve(this.local(recipe));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const req: GenRequest = { id, recipe };
      this.worker!.postMessage(req);
    }).then(
      (g) => g as GeneratedLevel & { ms: number },
      (err: unknown) => {
        // The worker itself broke: fall back to the main thread for this recipe.
        if (err instanceof WorkerLost) return this.local(recipe);
        throw err;
      },
    );
  }

  private local(recipe: LevelRecipe): GeneratedLevel & { ms: number } {
    const t0 = performance.now();
    const g = generateLevel(recipe);
    return unpackLevel(packLevel(g, performance.now() - t0));
  }

  private receive(res: GenResponse): void {
    const p = this.pending.get(res.id);
    if (!p) return;
    this.pending.delete(res.id);
    if (res.ok) p.resolve(unpackLevel(res.level));
    else p.reject(new Error(res.error));
  }

  private failOver(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) p.reject(new WorkerLost());
    this.pending.clear();
  }
}

class WorkerLost extends Error {}
