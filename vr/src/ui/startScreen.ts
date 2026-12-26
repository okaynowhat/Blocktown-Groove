import { DISTRICTS } from '../game/districts';
import { travelFile, travelPlayer } from '../save/travel';
import { nameOf } from '../save/profiles';
import type { Profile } from '../save/schema';
import type { StringKey } from '../i18n/strings';
import type { Lang, Settings } from '../save/schema';
import type { SlotSummary } from '../app/profilesFeature';

import { RIVALS, type RivalId } from '../game/rivals';

export function decodeSet(text: string): RivalId[] | null {
  if (text.length > 1024) return null;
  try {
    const card = JSON.parse(text);
    if (card?.format === 'btg-set-1' && Object.keys(card).length === 2 &&
        Array.isArray(card.ids) && card.ids.length === 3 &&
        card.ids.every((id: unknown) => RIVALS.some(r => r.id === id))) return card.ids;
  } catch { /* malformed input */ }
  return null;
}

export interface StartScreenHost {
  t(key: StringKey, ...args: (string | number)[]): string;
  lang(): Lang;
  settings(): Settings;
  setLang(l: Lang): void;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void;
  enterVr(): void;
  playOnScreen(): void;
  profiles(): SlotSummary[];
  chooseProfile(slot: number): void;
  newProfile(slot: number): void;
  deleteProfile(slot: number): void;
  currentPlayer(): Profile;
  addCopy(slot: number, profile: Profile): boolean;
}

type VrState = 'checking' | 'yes' | 'no' | 'failed';

/** The 2D start screen shown before play: title, safety notice, language and comfort settings. */
export class StartScreen {
  private vr: VrState = 'checking';
  private warning = '';
  /** A player waiting for "Yes, delete" (or -1). */
  private confirming = -1;
  private travelRequest = 0;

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
    // A settings or language change rebuilds the controls. Keep the disclosures open for focus.
    const expanded = (name: string) => this.root.querySelector(`details.${name}[open]`) ? ' open' : '';
    const dancer = h.currentPlayer();
    const windows = DISTRICTS.map(d => dancer.done[d.bossId]);
    const t = (k: StringKey, ...a: (string | number)[]) => esc(h.t(k, ...a));
    const opt = (key: keyof Settings, value: string | number | boolean, label: StringKey) =>
      `<button type="button" class="option" data-set="${key}" data-value="${String(value)}" aria-pressed="${String(s[key] === value)}">${t(label)}</button>`;
    const row = (label: StringKey, buttons: string) =>
      `<div class="row" role="group" aria-label="${t(label)}"><span class="row-label">${t(label)}</span><div class="opts">${buttons}</div></div>`;
    const vrButton = this.vr === 'yes' || this.vr === 'failed'
      ? `<button type="button" class="primary big" data-act="vr" aria-describedby="save-note">${t('enterVr')}</button>` : '';
    const vrNote = this.vr === 'checking' ? t('vrChecking') : this.vr === 'no' ? t('vrUnavailable') : this.vr === 'failed' ? t('vrFailed') : '';
    document.documentElement.lang = h.lang();
    document.title = h.t('title');
    this.root.innerHTML = `
      <main class="start-box">
        <header class="start-title">
          <h1>${t('title')}</h1>
          <div class="opts" role="group" aria-label="${t('language')}">
            <button type="button" class="option" data-lang="en" aria-pressed="${String(h.lang() === 'en')}">English</button>
            <button type="button" class="option" data-lang="et" aria-pressed="${String(h.lang() === 'et')}">Eesti</button>
          </div>
        </header>
        <p class="sub">${t('subtitle')}</p>
        ${this.warning ? `<p class="warn" role="alert">${esc(this.warning)}</p>` : ''}
        <section class="safety" aria-labelledby="safety-title">
          <h2 id="safety-title">${t('safetyTitle')}</h2>
          <ul>
            <li>${t('safety1')}</li><li>${t('safety2')}</li><li>${t('safety3')}</li><li>${t('safety4')}</li><li><strong>${t('safety5')}</strong></li>
          </ul>
        </section>
        <p id="save-note">${t('separateSave')}</p>
        <div class="go">
          ${vrButton}
          <button type="button" class="${vrButton ? '' : 'primary '}big" data-act="screen" aria-describedby="save-note">${t('playScreen')}</button>
        </div>
        <p class="note" aria-live="polite">${vrNote}</p>
        ${this.playersHtml(t)}
        <details class="travel"${expanded('travel')}><summary>${t('travel')}</summary>
          <aside class="ticket" aria-labelledby="ticket-title">
            <h2 id="ticket-title">${t('ferryTitle')}</h2>
            <p>${t('ferryTip')}</p>
            <strong>${t('ferryProgress', nameOf(dancer.ni), windows.filter(Boolean).length, windows.length)}</strong>
            <div class="windows" aria-hidden="true">${windows.map(lit => lit ? '<span class="lit">✓</span>' : '<span></span>').join('')}</div>
          </aside>
          <p>${t('travelInfo')}</p>
          <button type="button" data-act="export">${t('exportTrip')}</button>
          <button type="button" data-act="import">${t('importTrip')}</button>
          <div id="preview" aria-live="polite"></div>
          <details id="set-card">
            <summary>${h.lang() === 'et' ? 'Blocktowni raadio · Kavakaart' : 'Blocktown Radio · Set card'}</summary>
            <p>${h.lang() === 'et' ? 'Eelvaade kehtib sellel kuval. Salvesta kaart enne lahkumist. Esita kava 2D-mängus.' : 'Preview on this screen. Save a card before leaving. Play the show in 2D.'}</p>
          </details>
        </details>
        <details class="comfort"${expanded('comfort')}>
          <summary>${t('comfortTitle')}</summary>
          ${row('posture', opt('posture', 'standing', 'standing') + opt('posture', 'seated', 'seated'))}
          ${row('movement', opt('move', 'teleport', 'teleport') + opt('move', 'smooth', 'smooth'))}
          ${row('turning', opt('turn', 30, 'turn30') + opt('turn', 45, 'turn45'))}
          ${row('vignette', opt('vignette', true, 'on') + opt('vignette', false, 'off'))}
          ${row('hand', opt('hand', 'right', 'right') + opt('hand', 'left', 'left'))}
          ${row('driveSetting', opt('drive', false, 'off') + opt('drive', true, 'on'))}
          <p class="drive-warn">${t('driveWarn1')} ${t('driveWarn2')}</p>
        </details>
        <p class="version">${t('versionLabel', this.version)}</p>
      </main>`;
    this.cards();
  }

  /** "Who is playing?": three slots, as the 2D player screen, with delete behind a confirmation. */
  private playersHtml(t: (k: StringKey, ...a: (string | number)[]) => string): string {
    const cards = this.host.profiles().map((s) => {
      if (this.confirming === s.slot && s.name) {
        return `<div class="slot confirm" role="group" aria-label="${t('delQ', s.name)}">
          <strong>${t('delQ', s.name)}</strong><span>${t('delWarn')}</span>
          <button type="button" data-slot-act="cancel" data-slot="${s.slot}">${t('cancel')}</button>
          <button type="button" class="danger" data-slot-act="confirm" data-slot="${s.slot}">${t('delYes')}</button></div>`;
      }
      if (!s.name) {
        return `<div class="slot empty"><span>${t('slotEmpty')}</span>
          <button type="button" data-slot-act="new" data-slot="${s.slot}">${t('newPlayer')}</button></div>`;
      }
      return `<div class="slot${s.current ? ' current' : ''}">
        <strong>${esc(s.name)}</strong><span>${t('profileLine', esc(s.name), s.pieces, s.coins)}</span>
        <button type="button" class="option" aria-pressed="${String(s.current)}" data-slot-act="choose" data-slot="${s.slot}">${s.current ? t('playingNow') : t('playAs')}</button>
        <button type="button" data-slot-act="delete" data-slot="${s.slot}">${t('deleteP')}</button></div>`;
    }).join('');
    return `<section class="players" aria-labelledby="players-title"><h2 id="players-title">${t('whoPlays')}</h2><div class="slots">${cards}</div></section>`;
  }

  private slotAction(act: string, slot: number): void {
    if (act === 'choose') this.host.chooseProfile(slot);
    else if (act === 'new') this.host.newProfile(slot);
    else if (act === 'delete') this.confirming = slot;
    else if (act === 'cancel') this.confirming = -1;
    else if (act === 'confirm') {
      this.confirming = -1;
      this.host.deleteProfile(slot);
    }
    this.render();
    this.root.querySelector<HTMLElement>(`[data-slot="${slot}"]`)?.focus();
  }

  private click(e: Event): void {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d['slotAct']) {
      this.slotAction(d['slotAct'], Number(d['slot']));
      return;
    }
    if (d['act'] === 'export') {
      const a = document.createElement('a');
      a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(travelFile(this.host.currentPlayer()));
      a.download = 'blocktown-trip.json'; a.click(); return;
    }
    if (d['act'] === 'import') { this.importTrip(); return; }
    if (d['lang'] === 'en' || d['lang'] === 'et') this.host.setLang(d['lang']);
    else if (d['set']) this.applySetting(d['set'], d['value'] ?? '');
    else if (d['act'] === 'vr') this.host.enterVr();
    else if (d['act'] === 'screen') this.host.playOnScreen();
    else return;
    if (d['act'] !== 'vr' && d['act'] !== 'screen') this.renderKeepingFocus(b);
  }

  /** Stationary set preview. The running order belongs only to this screen. */
  private cards(): void {
    const et = this.host.lang() === 'et';
    const box = this.root.querySelector<HTMLElement>('#set-card')!;
    const player = this.host.currentPlayer();
    const available = (id: RivalId) => ['r1', 's1', 'f1'].includes(id) || player.done[id];
    const title = (id: RivalId) => RIVALS.find(r => r.id === id)!.name;
    const ids: RivalId[] = ['r1', 's1', 'f1'];
    const selects = ids.map((id, i) => {
      const row = document.createElement('label');
      row.textContent = (et ? 'Lugu ' : 'Song ') + (i + 1) + ' ';
      const select = document.createElement('select');
      for (const r of RIVALS) if (available(r.id)) select.add(new Option(r.name, r.id));
      select.value = id;
      row.append(select);
      box.append(row, document.createElement('br'));
      return select;
    });
    const output = document.createElement('p');
    output.setAttribute('aria-live', 'polite');
    let revision = 0;
    for (const select of selects) select.onchange = () => { revision++; output.replaceChildren(); };
    const download = document.createElement('button');
    download.textContent = et ? 'Salvesta kavakaart' : 'Save set card';
    download.onclick = () => {
      const card = { format: 'btg-set-1', ids: selects.map(s => s.value) };
      const a = document.createElement('a');
      a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(card));
      a.download = 'blocktown-set.json';
      a.click();
    };
    const open = document.createElement('button');
    open.textContent = et ? 'Ava kavakaart' : 'Open set card';
    open.onclick = () => {
      const token = ++revision;
      output.replaceChildren();
      const f = document.createElement('input');
      f.type = 'file';
      f.accept = '.json';
      f.onchange = async () => {
        const file = f.files?.[0];
        if (!file) return;
        const raw = file.size <= 1024 ? await file.text().catch(() => '') : '';
        if (token !== revision || !box.isConnected || this.root.hidden) return;
        const card = decodeSet(raw);
        if (!card) {
          output.textContent = et ? 'Kavakaardi lugemine ebaõnnestus.' : 'Cannot read this set card.';
          return;
        }
        output.textContent = card.map(id => title(id) + (available(id) ? '' : et ? ' (lukus)' : ' (locked)')).join(' · ');
        const confirm = document.createElement('button');
        confirm.textContent = et ? 'Asenda kava' : 'Replace set';
        confirm.disabled = !card.every(available);
        confirm.onclick = () => {
          card.forEach((id, i) => { selects[i]!.value = id; });
          output.textContent = et ? 'Kava asendatud.' : 'Set replaced.';
          open.focus();
        };
        output.append(confirm);
      };
      f.click();
    };
    box.append(open, download, output);
  }

  private importTrip(): void {
    // The browser may finish reading an earlier selection after the next file is open.
    const request = ++this.travelRequest;
    const preview = this.root.querySelector<HTMLElement>('#preview')!;
    const slot = this.host.profiles().find(s => !s.name)?.slot;
    preview.textContent = '';
    if (slot === undefined) { preview.textContent = this.host.t('needSlot'); return; }
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const copy = file.size <= 65536 ? travelPlayer(await file.text().catch(() => '')) : null;
      if (request !== this.travelRequest || !preview.isConnected || this.root.hidden) return;
      if (!copy) { preview.textContent = this.host.t('badTrip'); return; }
      const add = document.createElement('button');
      add.textContent = this.host.t('addTrip', nameOf(copy.ni), copy.coins, slot + 1);
      add.onclick = () => {
        if (request !== this.travelRequest || !add.isConnected || this.root.hidden) return;
        if (!this.host.addCopy(slot, copy)) {
          preview.textContent = this.host.t('needSlot');
          return;
        }
        this.render();
        this.root.querySelector<HTMLElement>('#preview')!.textContent = this.host.t('tripReady', nameOf(copy.ni), slot + 1);
        this.root.querySelector<HTMLElement>(`[data-slot-act="choose"][data-slot="${slot}"]`)?.focus();
      };
      preview.replaceChildren(add);
      add.focus();
    };
    input.click();
  }

  private applySetting(key: string, value: string): void {
    const h = this.host;
    if (key === 'posture' && (value === 'standing' || value === 'seated')) h.setSetting('posture', value);
    else if (key === 'move' && (value === 'teleport' || value === 'smooth')) h.setSetting('move', value);
    else if (key === 'turn' && (value === '30' || value === '45')) h.setSetting('turn', value === '30' ? 30 : 45);
    else if (key === 'vignette') h.setSetting('vignette', value === 'true');
    else if (key === 'hand' && (value === 'right' || value === 'left')) h.setSetting('hand', value);
    else if (key === 'drive') h.setSetting('drive', value === 'true');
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
