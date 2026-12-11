/** Shared look for the small DOM overlays (HUD, cards) until the M5 UI. */
export const FONT = '12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace';
export const INK = '#e8e1d3';
export const DIM = '#a99fb8';
export const ACCENT = '#ffcf6b';
export const PANEL_BG = 'rgba(13,11,20,.82)';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.style.cssText = css;
  if (text !== undefined) e.textContent = text;
  return e;
}
