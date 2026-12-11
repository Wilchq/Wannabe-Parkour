/** Finish card: time, deaths, shards, personal best and what to do next. */
import { formatTime, type Result } from '../game/saves';
import { ACCENT, DIM, el, FONT, INK, PANEL_BG } from './panel';

export interface ResultsView {
  title: string;
  result: Result;
  previous: Result | null;
  isBest: boolean;
  shareUrl: string;
  onRetry: () => void;
  onNew: () => void;
}

export class ResultsCard {
  private readonly root: HTMLDivElement;

  constructor(v: ResultsView) {
    this.root = el(
      'div',
      `position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);min-width:240px;padding:12px 16px;` +
        `background:${PANEL_BG};color:${INK};font:${FONT};border:1px solid #5a2f5e;border-radius:4px;z-index:6;text-align:center;`,
    );
    const r = v.result;
    const best = v.isBest
      ? v.previous
        ? `new best! (was ${formatTime(v.previous.frames)})`
        : 'first clear: personal best set'
      : `best ${formatTime(v.previous!.frames)}`;
    this.root.append(
      el('div', `color:${DIM};margin-bottom:4px;`, v.title),
      el('div', `font-size:22px;color:${ACCENT};margin:2px 0;`, formatTime(r.frames)),
      el('div', '', `deaths ${r.deaths} · shards ${r.shards}/${r.totalShards}`),
      el('div', `color:${v.isBest ? ACCENT : DIM};margin:4px 0 10px;`, best),
    );
    const row = el('div', 'display:flex;gap:6px;justify-content:center;flex-wrap:wrap;');
    const copy = this.button('copy link (C)', () => this.copy(v.shareUrl, copy));
    row.append(this.button('again (Enter)', v.onRetry), this.button('new level (N)', v.onNew), copy);
    this.root.append(row);
    document.body.append(this.root);
  }

  /** Handles the card's keyboard shortcuts. Returns true if the key was used. */
  key(code: string, v: Pick<ResultsView, 'onRetry' | 'onNew' | 'shareUrl'>): boolean {
    if (code === 'Enter' || code === 'NumpadEnter') v.onRetry();
    else if (code === 'KeyN') v.onNew();
    else if (code === 'KeyC') this.copy(v.shareUrl, null);
    else return false;
    return true;
  }

  dispose(): void {
    this.root.remove();
  }

  private copy(url: string, button: HTMLButtonElement | null): void {
    void navigator.clipboard?.writeText(url).then(
      () => {
        if (button) button.textContent = 'copied!';
      },
      () => {
        if (button) button.textContent = 'copy failed';
      },
    );
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const b = el(
      'button',
      `font:${FONT};background:#2b1f45;color:${INK};border:1px solid #5a2f5e;padding:3px 8px;cursor:pointer;border-radius:3px;`,
      label,
    );
    b.addEventListener('click', onClick);
    return b;
  }
}
