/** Minimal in-run HUD: level label, timer, deaths and shards (top left). */
import { formatTime } from '../game/saves';
import type { World } from '../sim/world';
import { DIM, el, FONT, INK, PANEL_BG } from './panel';

export class Hud {
  private readonly root = el(
    'div',
    `position:fixed;left:8px;top:8px;padding:3px 8px;background:${PANEL_BG};color:${INK};font:${FONT};` +
      'border-radius:3px;pointer-events:none;z-index:5;white-space:pre;',
  );
  private readonly label = el('div', `color:${DIM};`);
  private readonly stats = el('div', '');
  private last = '';

  constructor(label: string) {
    this.label.textContent = label;
    this.root.append(this.label, this.stats);
    document.body.append(this.root);
  }

  update(world: World): void {
    const shards = world.level.entities.filter((e) => e.kind === 'shard').length;
    const text = `${formatTime(world.frames)}   ✕${world.deaths}   ◆${world.collected.size}/${shards}`;
    if (text !== this.last) this.stats.textContent = this.last = text;
  }

  dispose(): void {
    this.root.remove();
  }
}
