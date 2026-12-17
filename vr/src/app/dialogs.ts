import { VR_DRIVING } from '../game/drive';
import type { StringKey } from '../i18n/strings';
import type { Lang, Settings } from '../save/schema';
import type { DialogModel } from '../ui/dialog';

export type Overlay =
  | 'menu' | 'settings' | 'language' | 'break' | 'paused'
  | 'goals' | 'freeplay' | 'news' | 'profiles' | 'confirmDelete' | 'creator' | 'fee' | 'crown'
  | 'driving' | 'driveWarn'
  // Online play (0.8.0): the Online page, the notice for grown-ups, the code keypad, a leaderboard,
  // a dance room, a shared build's code, a search and the choice between builds under one code.
  | 'online' | 'onlineNotice' | 'keypad' | 'leaderboard' | 'room' | 'buildCode' | 'searching' | 'pickBuild' | 'visitAsk';

export interface DialogContext {
  t(key: StringKey, ...args: (string | number)[]): string;
  settings: Settings;
  lang: Lang;
  xr: boolean;
  breakMinutes: number;
  /** During a battle the sitting or standing choice is locked (it would move the pads). */
  inBattle: boolean;
  /** In a car (experimental driving): the cars cannot be put back from inside one. */
  driving?: boolean;
  /** Online play is on for this player: the menu offers Go offline (two presses from the wrist: Menu, Go offline). */
  online?: boolean;
}

/** The pause menu and its pages, as dialog models shared by the VR panel and the HTML overlay. */
export function overlayDialog(o: Overlay, c: DialogContext): DialogModel {
  const { t } = c;
  switch (o) {
    case 'menu':
    case 'paused':
      return {
        title: t('paused'),
        lines: o === 'paused' ? [t('pausedText')] : [],
        rows: [],
        buttons: [
          { id: 'menu:resume', label: t('resume'), primary: true },
          { id: 'menu:settings', label: t('settings') },
          { id: 'menu:language', label: t('language') },
          { id: 'menu:goals', label: t('goals') },
          { id: 'menu:freeplay', label: t('freeplay') },
          { id: 'menu:profiles', label: t('switchP') },
          { id: 'menu:online', label: t('online') },
          ...(c.online ? [{ id: 'menu:offline', label: t('goOffline') }] : []),
          { id: 'menu:news', label: t('news') },
          { id: 'menu:exit', label: c.xr ? t('exitVr') : t('exitToStart') },
        ],
      };
    case 'settings':
      return {
        title: t('settings'),
        // In VR the option buttons carry short labels; the explanation gets its own line.
        lines: [...(c.xr ? [t('settingsNote')] : []), ...(c.inBattle ? [t('postureLater')] : [])],
        rows: settingsRows(c),
        buttons: [{ id: 'nav:back', label: t('back'), primary: true }],
      };
    case 'driving':
      // The experimental switch, with its warning beside it in plain words (off by default).
      return {
        title: t('driveSetting'),
        // In a headset (VR driving locked) only the note: no instructions that cannot be followed there.
        lines: c.xr && !VR_DRIVING ? [t('carVrLocked')] : [t('driveWarn1'), t('driveWarn2'), ...(c.driving ? [t('carsHomeLater')] : [])],
        rows: [{ label: t('driveSetting'), options: [
          { id: 'set:drive:false', label: t('off'), selected: !c.settings.drive },
          { id: 'set:drive:true', label: t('on'), selected: c.settings.drive },
        ] }],
        buttons: [
          { id: 'menu:settings', label: t('back'), primary: true },
          ...(c.settings.drive && !c.driving ? [{ id: 'cars:home', label: t('carsHome') }] : []),
        ],
      };
    case 'language':
      return {
        title: t('language'),
        lines: [],
        rows: [{
          label: t('language'),
          options: [
            { id: 'lang:en', label: 'English', selected: c.lang === 'en' },
            { id: 'lang:et', label: 'Eesti', selected: c.lang === 'et' },
          ],
        }],
        buttons: [{ id: 'nav:back', label: t('back'), primary: true }],
      };
    case 'goals':
    case 'freeplay':
    case 'news':
    case 'profiles':
    case 'confirmDelete':
    case 'creator':
    case 'fee':
    case 'crown':
    case 'driveWarn':
    case 'online':
    case 'onlineNotice':
    case 'keypad':
    case 'leaderboard':
    case 'room':
    case 'buildCode':
    case 'searching':
    case 'pickBuild':
    case 'visitAsk':
      throw new Error(`the ${o} page is described by its feature`);
    case 'break':
      return {
        title: t('breakTitle'),
        lines: [t(c.xr ? 'breakText' : 'breakTextScreen', c.breakMinutes)],
        rows: [],
        buttons: [{ id: 'break:ok', label: t('breakOk'), primary: true }],
      };
  }
}

function settingsRows(c: DialogContext): DialogModel['rows'] {
  const { t, settings: s, xr } = c;
  const posture: DialogModel['rows'] = c.inBattle ? [] : [{ label: t('posture'), options: [
    { id: 'set:posture:standing', label: t('standing'), selected: s.posture === 'standing' },
    { id: 'set:posture:seated', label: t('seated'), selected: s.posture === 'seated' },
  ] }];
  return [
    ...posture,
    { label: t('movement'), options: [
      { id: 'set:move:teleport', label: t(xr ? 'teleportShort' : 'teleport'), selected: s.move === 'teleport' },
      { id: 'set:move:smooth', label: t(xr ? 'smoothShort' : 'smooth'), selected: s.move === 'smooth' },
    ] },
    { label: t('turning'), options: [
      { id: 'set:turn:30', label: t(xr ? 'turn30Short' : 'turn30'), selected: s.turn === 30 },
      { id: 'set:turn:45', label: t(xr ? 'turn45Short' : 'turn45'), selected: s.turn === 45 },
    ] },
    { label: t('vignette'), options: [
      { id: 'set:vignette:true', label: t('on'), selected: s.vignette },
      { id: 'set:vignette:false', label: t('off'), selected: !s.vignette },
    ] },
    { label: t('hand'), options: [
      { id: 'set:hand:right', label: t('right'), selected: s.hand === 'right' },
      { id: 'set:hand:left', label: t('left'), selected: s.hand === 'left' },
    ] },
    // Its own page, so the warning stands next to the switch. In a headset (VR driving locked) the
    // row says it is for a computer, and the page says why.
    { label: t(xr && !VR_DRIVING ? 'driveSettingVr' : 'driveSetting'), options: [
      { id: 'menu:driving', label: t(s.drive ? 'driveOnMore' : 'driveOffMore'), selected: false },
    ] },
  ];
}

/** Applies a "set:key:value" action to settings. Returns false for anything it does not know. */
export function applySettingAction(id: string, s: Settings): boolean {
  const [, key, value] = id.split(':');
  if (key === 'posture' && (value === 'standing' || value === 'seated')) s.posture = value;
  else if (key === 'move' && (value === 'teleport' || value === 'smooth')) s.move = value;
  else if (key === 'turn' && (value === '30' || value === '45')) s.turn = value === '30' ? 30 : 45;
  else if (key === 'vignette' && (value === 'true' || value === 'false')) s.vignette = value === 'true';
  else if (key === 'hand' && (value === 'right' || value === 'left')) s.hand = value;
  else if (key === 'drive' && (value === 'true' || value === 'false')) s.drive = value === 'true';
  else return false;
  return true;
}
