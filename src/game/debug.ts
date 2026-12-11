/**
 * F3 debug overlay: hitboxes, state readout, jump-arc preview, the validator's golden path,
 * live physics sliders, god mode and click-to-teleport. The panel is plain DOM so text stays crisp.
 */
import { DEFAULT_PHYSICS, type Physics, PHYSICS_KEYS } from '../sim/physics';
import type { InputFrame } from '../sim/input';
import type { World } from '../sim/world';
import { Tile, TILE } from '../sim/level';

const INTEGER_KEYS: ReadonlySet<keyof Physics> = new Set(['deathHitStopFrames']);

export interface DebugInfo {
  seed: string;
  /** Golden path from the validator: one polyline (flat x, y pairs, px) per move. */
  path?: number[][];
  /** Extra stats line (generation time, probes, segments). */
  genInfo?: string;
}

export class DebugOverlay {
  visible = false;
  showHitboxes = true;
  showArc = true;
  showPath = true;
  private readonly panel: HTMLDivElement;
  private readonly stats: HTMLPreElement;
  private readonly sliders = new Map<keyof Physics, { input: HTMLInputElement; out: HTMLSpanElement }>();
  private fps = 0;
  private frameCount = 0;
  private fpsTime = 0;

  constructor(
    private readonly world: () => World,
    private readonly phys: Physics,
    private readonly info: DebugInfo,
    private readonly canvas: HTMLCanvasElement,
    private readonly toWorld: (screenX: number, screenY: number) => { x: number; y: number },
  ) {
    this.panel = document.createElement('div');
    this.panel.style.cssText =
      'position:fixed;top:0;right:0;width:290px;max-height:100vh;overflow-y:auto;box-sizing:border-box;' +
      'padding:8px;background:rgba(13,11,20,.88);color:#e8e1d3;font:11px/1.35 ui-monospace,monospace;' +
      'display:none;z-index:10;user-select:none;';
    this.stats = document.createElement('pre');
    this.stats.style.cssText = 'margin:0 0 6px;white-space:pre-wrap;';
    this.panel.append(this.stats);
    this.panel.append(
      this.checkbox('hitboxes', this.showHitboxes, (v) => (this.showHitboxes = v)),
      this.checkbox('jump arc', this.showArc, (v) => (this.showArc = v)),
      this.checkbox('golden path', this.showPath, (v) => (this.showPath = v)),
      this.checkbox('god mode', false, (v) => (this.world().player.god = v)),
    );
    const hint = document.createElement('div');
    hint.style.cssText = 'margin:6px 0;color:#a99fb8;';
    hint.textContent = 'click: teleport · R: new level · T: restart · F3: close';
    this.panel.append(hint, this.buildSliders());
    document.body.append(this.panel);

    // Keep keyboard focus on the game when clicking panel controls.
    this.panel.addEventListener('keydown', (e) => e.stopPropagation());
    this.panel.addEventListener('pointerup', () => canvas.focus());

    canvas.addEventListener('pointerdown', this.onPointer);
  }

  private readonly onPointer = (e: PointerEvent): void => {
    if (!this.visible) return;
    const canvas = this.canvas;
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const sy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const w = this.toWorld(sx, sy);
    const p = this.world().player;
    p.teleport(w.x - p.w / 2, w.y - p.h);
  };

  toggle(): void {
    this.setVisible(!this.visible);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.panel.style.display = v ? 'block' : 'none';
    if (v) this.updateStats();
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointer);
    this.panel.remove();
  }

  /** Call once per rendered frame. */
  frame(now: number): void {
    this.frameCount++;
    if (now - this.fpsTime >= 500) {
      this.fps = (this.frameCount * 1000) / (now - this.fpsTime);
      this.frameCount = 0;
      this.fpsTime = now;
      if (this.visible) this.updateStats();
    }
  }

  /** Draws hitboxes, hazards and the jump-arc preview in screen space. */
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, input: InputFrame): void {
    if (!this.visible) return;
    const world = this.world();
    const p = world.player;
    if (this.showPath && this.info.path) {
      ctx.fillStyle = '#f7d08a';
      for (const line of this.info.path) {
        for (let i = 0; i + 1 < line.length; i += 2) {
          const x = Math.round(line[i]! - camX);
          const y = Math.round(line[i + 1]! - camY) - 1;
          if (x >= -2 && y >= -2 && x < ctx.canvas.width + 2 && y < ctx.canvas.height + 2) ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    if (this.showArc && p.state !== 'Dead') {
      const ghost = p.clone();
      const dir = { left: p.facing === -1, right: p.facing === 1 };
      const preview: InputFrame = p.onGround ? { ...input, ...dir, jump: true } : input;
      ghost.update({ ...preview, jump: false }, this.phys, world.level); // so the next press is an edge
      ctx.fillStyle = '#7cf0a0';
      for (let i = 0; i < 120; i++) {
        ghost.update(preview, this.phys, world.level);
        if (i % 2 === 0) ctx.fillRect(Math.round(ghost.centerX - camX), Math.round(ghost.bottom - camY), 1, 1);
        if (ghost.state === 'Dead' || ghost.state === 'LedgeHang' || (i > 2 && ghost.onGround)) break;
      }
    }
    if (this.showHitboxes) {
      ctx.strokeStyle = '#4de8ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - camX + 0.5, p.y - camY + 0.5, p.w - 1, p.h - 1);
      // Spike hazard boxes on screen.
      const lv = world.level;
      ctx.strokeStyle = '#ff3b5c';
      const tx0 = Math.floor(camX / TILE);
      const ty0 = Math.floor(camY / TILE);
      for (let ty = ty0; ty < ty0 + 22; ty++) {
        for (let tx = tx0; tx < tx0 + 42; tx++) {
          if (lv.get(tx, ty) !== Tile.Spike) continue;
          const r = lv.hazardRect(tx, ty);
          ctx.strokeRect(r.x - camX + 0.5, r.y - camY + 0.5, r.w - 1, r.h - 1);
        }
      }
    }
  }

  private updateStats(): void {
    const w = this.world();
    const p = w.player;
    const tps = (v: number): string => (v / TILE).toFixed(1).padStart(5);
    this.stats.textContent =
      `FPS ${this.fps.toFixed(0)}   seed ${this.info.seed}\n` +
      (this.info.genInfo ? `${this.info.genInfo}\n` : '') +
      `state ${p.state}${p.onGround ? ' (ground)' : ''}\n` +
      `pos   ${p.x}, ${p.y}  tile ${Math.floor(p.centerX / TILE)}, ${Math.floor(p.bottom / TILE)}\n` +
      `vel   ${tps(p.vx)} ${tps(p.vy)} tiles/s\n` +
      `flow  ${tps(p.flow)} tiles/s\n` +
      `time  ${w.seconds.toFixed(2)} s   deaths ${w.deaths}   shards ${w.collected.size}`;
  }

  private checkbox(label: string, initial: boolean, onChange: (v: boolean) => void): HTMLLabelElement {
    const l = document.createElement('label');
    l.style.cssText = 'display:inline-block;margin-right:10px;cursor:pointer;';
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.checked = initial;
    c.addEventListener('change', () => onChange(c.checked));
    l.append(c, ` ${label}`);
    return l;
  }

  private buildSliders(): HTMLElement {
    const box = document.createElement('div');
    const buttons = document.createElement('div');
    buttons.style.cssText = 'margin:4px 0 6px;';
    const reset = this.button('reset physics', () => {
      Object.assign(this.phys, DEFAULT_PHYSICS);
      this.syncSliders();
    });
    const copy = this.button('copy JSON', () => {
      void navigator.clipboard?.writeText(JSON.stringify(this.phys, null, 2));
    });
    buttons.append(reset, copy);
    box.append(buttons);

    for (const key of PHYSICS_KEYS) {
      const def = DEFAULT_PHYSICS[key];
      const integer = INTEGER_KEYS.has(key);
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:118px 1fr 48px;align-items:center;gap:4px;';
      const name = document.createElement('span');
      name.textContent = key;
      name.style.cssText = 'overflow:hidden;text-overflow:ellipsis;';
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = String(def === 0 ? 1 : def * 3);
      input.step = integer ? '1' : String(Math.max(def, 0.01) / 200);
      input.value = String(def);
      input.style.width = '100%';
      const out = document.createElement('span');
      out.style.textAlign = 'right';
      input.addEventListener('input', () => {
        this.phys[key] = Number(input.value);
        out.textContent = fmt(this.phys[key]);
        out.style.color = this.phys[key] === def ? '' : '#ffcf6b';
      });
      out.textContent = fmt(def);
      row.append(name, input, out);
      box.append(row);
      this.sliders.set(key, { input, out });
    }
    return box;
  }

  private syncSliders(): void {
    for (const [key, { input, out }] of this.sliders) {
      input.value = String(this.phys[key]);
      out.textContent = fmt(this.phys[key]);
      out.style.color = '';
    }
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText =
      'margin-right:6px;font:inherit;background:#2b1f45;color:inherit;border:1px solid #5a2f5e;padding:2px 6px;cursor:pointer;';
    b.addEventListener('click', onClick);
    return b;
  }
}

function fmt(v: number): string {
  return Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
}
