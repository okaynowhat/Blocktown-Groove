/** Desktop overlay: corner stats, control hints, crosshair, toasts and the debug readout. */
export interface HudStats {
  /** The district on show (and whether it is a tour). */
  district: string;
  coins: string;
  blocks: string;
  chain: string;
  goal: string;
  cap: string;
  capOwned: boolean;
}

export class DesktopHud {
  private readonly stats: HTMLElement;
  private readonly hints: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly debugEl: HTMLElement;
  private readonly menuBtn: HTMLButtonElement;
  private readonly carry: HTMLElement;
  private toastUntil = 0;
  private readonly captionEl: HTMLElement;
  private captionUntil = 0;
  private last = '';

  /** Called when the Menu button is clicked. */
  onMenu: () => void = () => {};

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = `
      <div class="hud-stats" aria-live="polite"></div>
      <div class="hud-carry" role="status" hidden></div>
      <button type="button" class="hud-menu"></button>
      <div class="crosshair" aria-hidden="true"></div>
      <div class="hud-toast" role="status" hidden></div>
      <div class="hud-caption" role="status" hidden></div>
      <ul class="hud-hints"></ul>
      <pre class="hud-debug" hidden></pre>`;
    this.stats = root.querySelector('.hud-stats')!;
    this.hints = root.querySelector('.hud-hints')!;
    this.toastEl = root.querySelector('.hud-toast')!;
    this.captionEl = root.querySelector('.hud-caption')!;
    this.debugEl = root.querySelector('.hud-debug')!;
    this.menuBtn = root.querySelector('.hud-menu')!;
    this.carry = root.querySelector('.hud-carry')!;
    this.menuBtn.addEventListener('click', () => this.onMenu());
  }

  set visible(v: boolean) {
    this.root.hidden = !v;
  }

  setStats(s: HudStats): void {
    const key = `${s.district}|${s.coins}|${s.blocks}|${s.chain}|${s.goal}|${s.cap}`;
    if (key === this.last) return;
    this.last = key;
    this.stats.replaceChildren(
      line(s.district, 'district'), line(s.coins), line(s.blocks), line(s.chain), line(s.goal, 'goal'), line(s.cap, s.capOwned ? 'cap owned' : 'cap'),
    );
  }

  setHints(hints: string[], menuLabel: string): void {
    this.hints.replaceChildren(...hints.map((h) => line(h, '', 'li')));
    this.menuBtn.textContent = menuLabel;
  }

  /** The control hints step aside while a panel in the world (Sam, the node) or a battle needs the space. */
  setHintsVisible(on: boolean): void {
    if (this.hints.hidden === !on) return;
    this.hints.hidden = !on;
  }

  /** What the player carries (a pizza and its seconds, or the node key), or nothing. */
  setCarry(text: string | null, kind: 'pizza' | 'key' = 'pizza'): void {
    this.carry.hidden = text === null;
    this.carry.classList.toggle('key', kind === 'key');
    if (text !== null && this.carry.textContent !== text) this.carry.textContent = text;
  }

  setCrosshair(on: boolean): void {
    this.root.classList.toggle('no-crosshair', !on);
  }

  toast(text: string, seconds: number): void {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    this.toastUntil = performance.now() + seconds * 1000;
  }

  /** A caption for a sound (0.9.0), at the bottom middle of the screen, apart from the toasts. */
  /** A caption for a sound; in a battle at the bottom right, away from the arrows' lanes (C44). */
  caption(text: string, seconds: number, side = false): void {
    this.captionEl.textContent = text;
    this.captionEl.classList.toggle('side', side);
    this.captionEl.hidden = false;
    this.captionUntil = performance.now() + seconds * 1000;
  }

  update(): void {
    if (!this.toastEl.hidden && performance.now() > this.toastUntil) this.toastEl.hidden = true;
    if (!this.captionEl.hidden && performance.now() > this.captionUntil) this.captionEl.hidden = true;
  }

  setDebug(text: string | null): void {
    this.debugEl.hidden = text === null;
    if (text !== null) this.debugEl.textContent = text;
  }
}

function line(text: string, cls = '', tag = 'div'): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
