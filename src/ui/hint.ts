/** A small controls reminder that fades out after the first few seconds of play. */
import { DEFAULT_BINDINGS, keyLabel, loadKeyLabels } from '../core/input';

export async function showControlsHint(): Promise<void> {
  await loadKeyLabels();
  const k = (codes: readonly string[]): string => [...new Set(codes.map(keyLabel))].join('/');
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);padding:4px 10px;' +
    'background:rgba(13,11,20,.75);color:#e8e1d3;font:12px/1.4 ui-monospace,monospace;' +
    'border-radius:3px;pointer-events:none;transition:opacity 1.5s;white-space:nowrap;';
  el.textContent =
    `${k([...DEFAULT_BINDINGS.left, ...DEFAULT_BINDINGS.right])} move · ${k(DEFAULT_BINDINGS.jump)} jump · ` +
    `${k(DEFAULT_BINDINGS.down)}/Shift slide, roll · ${k(DEFAULT_BINDINGS.up)} mantle · F3 debug`;
  document.body.append(el);
  setTimeout(() => (el.style.opacity = '0'), 9000);
  setTimeout(() => el.remove(), 11000);
}
