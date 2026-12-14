import type { StringKey } from '../i18n/strings';
import type { Lang, Settings } from '../save/schema';

export interface StartScreenHost {
  t(key: StringKey, ...args: (string | number)[]): string;
  lang(): Lang;
  settings(): Settings;
  setLang(l: Lang): void;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void;
  enterVr(): void;
  playOnScreen(): void;
}

type VrState = 'checking' | 'yes' | 'no' | 'failed';

/** The 2D start screen shown before play: title, safety notice, language and comfort settings. */
export class StartScreen {
  private vr: VrState = 'checking';
  private warning = '';

  constructor(private readonly root: HTMLElement, private readonly host: StartScreenHost, private readonly version: string) {
    root.addEventListener('click', (e) => this.click(e));
  }

  setVr(state: VrState): void {
    this.vr = state;
    this.render();
  }

  setWarning(text: string): void {
    this.warning = text;
    this.render();
  }

  show(): void {
    this.root.hidden = false;
    this.render();
  }

  hide(): void {
    this.root.hidden = true;
  }

  render(): void {
    const h = this.host;
    const s = h.settings();
    const t = (k: StringKey, ...a: (string | number)[]) => esc(h.t(k, ...a));
    const opt = (key: keyof Settings, value: string | number | boolean, label: StringKey) =>
      `<button type="button" class="option" data-set="${key}" data-value="${String(value)}" aria-pressed="${String(s[key] === value)}">${t(label)}</button>`;
    const row = (label: StringKey, buttons: string) =>
      `<div class="row" role="group" aria-label="${t(label)}"><span class="row-label">${t(label)}</span><div class="opts">${buttons}</div></div>`;
    const vrButton = this.vr === 'yes' || this.vr === 'failed'
      ? `<button type="button" class="primary big" data-act="vr">${t('enterVr')}</button>` : '';
    const vrNote = this.vr === 'checking' ? t('vrChecking') : this.vr === 'no' ? t('vrUnavailable') : this.vr === 'failed' ? t('vrFailed') : '';
    document.documentElement.lang = h.lang();
    document.title = h.t('title');
    this.root.innerHTML = `
      <main class="start-box">
        <h1>${t('title')}</h1>
        <p class="sub">${t('subtitle')}</p>
        <div class="lang" role="group" aria-label="${t('language')}">
          <span class="row-label">${t('language')}</span>
          <div class="opts">
            <button type="button" class="option" data-lang="en" aria-pressed="${String(h.lang() === 'en')}">English</button>
            <button type="button" class="option" data-lang="et" aria-pressed="${String(h.lang() === 'et')}">Eesti</button>
          </div>
        </div>
        ${this.warning ? `<p class="warn" role="alert">${esc(this.warning)}</p>` : ''}
        <section class="safety" aria-labelledby="safety-title">
          <h2 id="safety-title">${t('safetyTitle')}</h2>
          <ul>
            <li>${t('safety1')}</li><li>${t('safety2')}</li><li>${t('safety3')}</li><li>${t('safety4')}</li><li><strong>${t('safety5')}</strong></li>
          </ul>
        </section>
        <section class="comfort" aria-labelledby="comfort-title">
          <h2 id="comfort-title">${t('comfortTitle')}</h2>
          ${row('posture', opt('posture', 'standing', 'standing') + opt('posture', 'seated', 'seated'))}
          ${row('movement', opt('move', 'teleport', 'teleport') + opt('move', 'smooth', 'smooth'))}
          ${row('turning', opt('turn', 30, 'turn30') + opt('turn', 45, 'turn45'))}
          ${row('vignette', opt('vignette', true, 'on') + opt('vignette', false, 'off'))}
          ${row('hand', opt('hand', 'right', 'right') + opt('hand', 'left', 'left'))}
        </section>
        <div class="go">
          ${vrButton}
          <button type="button" class="${vrButton ? '' : 'primary '}big" data-act="screen">${t('playScreen')}</button>
        </div>
        <p class="note" aria-live="polite">${vrNote}</p>
        <p class="version">${t('versionLabel', this.version)}</p>
      </main>`;
  }

  private click(e: Event): void {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d['lang'] === 'en' || d['lang'] === 'et') this.host.setLang(d['lang']);
    else if (d['set']) this.applySetting(d['set'], d['value'] ?? '');
    else if (d['act'] === 'vr') this.host.enterVr();
    else if (d['act'] === 'screen') this.host.playOnScreen();
    else return;
    if (d['act'] !== 'vr' && d['act'] !== 'screen') this.renderKeepingFocus(b);
  }

  private applySetting(key: string, value: string): void {
    const h = this.host;
    if (key === 'posture' && (value === 'standing' || value === 'seated')) h.setSetting('posture', value);
    else if (key === 'move' && (value === 'teleport' || value === 'smooth')) h.setSetting('move', value);
    else if (key === 'turn' && (value === '30' || value === '45')) h.setSetting('turn', value === '30' ? 30 : 45);
    else if (key === 'vignette') h.setSetting('vignette', value === 'true');
    else if (key === 'hand' && (value === 'right' || value === 'left')) h.setSetting('hand', value);
  }

  private renderKeepingFocus(b: HTMLElement): void {
    const sel = b.dataset['lang'] ? `[data-lang="${b.dataset['lang']}"]` : `[data-set="${b.dataset['set']}"][data-value="${b.dataset['value']}"]`;
    this.render();
    this.root.querySelector<HTMLElement>(sel)?.focus();
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
