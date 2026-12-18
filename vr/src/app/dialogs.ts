import { VR_DRIVING } from '../game/drive';
import type { StringKey } from '../i18n/strings';
import type { Lang, Settings } from '../save/schema';
import type { DialogModel } from '../ui/dialog';
import { TEXT_SCALES } from '../ui/panelSizes';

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
  /** Which page of the settings is shown (0 to SETTINGS_PAGES - 1). */
  settingsPage?: number;
}

/**
 * The settings in pages (0.9.0), so each page keeps its rows large and there is room for more:
 * comfort (as before 0.9.0), calm, seeing and hearing, body and hands. "More settings" turns the page.
 */
export const SETTINGS_PAGES = 4;
const PAGE_NAMES = ['setPageComfort', 'setPageCalm', 'setPageSee', 'setPageBody'] as const;

/** Is calm mode on: every calm choice made (calm battles and world, teleport, the dark edges)? */
export function calmOn(s: Settings): boolean {
  return s.calmBattles && s.calmWorld && s.move === 'teleport' && s.vignette;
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
    case 'settings': {
      const page = Math.max(0, Math.min(SETTINGS_PAGES - 1, c.settingsPage ?? 0));
      const lines = page === 0 ? [...(c.xr ? [t('settingsNote')] : []), ...(c.inBattle ? [t('postureLater')] : [])]
        : page === 1 ? [t('calmNote')] : page === 3 ? [t('handsNote')] : [];
      return {
        title: `${t('settings')}: ${t(PAGE_NAMES[page]!)}`,
        // In VR the option buttons carry short labels; the explanation gets its own line.
        lines,
        rows: page === 0 ? settingsRows(c) : page === 1 ? calmRows(c) : page === 2 ? seeRows(c) : bodyRows(c),
        buttons: [{ id: 'nav:back', label: t('back'), primary: true }, { id: 'set:page:next', label: t('setNextPage', page + 2 > SETTINGS_PAGES ? 1 : page + 2, SETTINGS_PAGES) }],
      };
    }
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

const onOff = (t: DialogContext['t'], key: string, v: boolean) => [
  { id: `set:${key}:true`, label: t('on'), selected: v },
  { id: `set:${key}:false`, label: t('off'), selected: !v },
];

/** Calm: one master switch and its parts, and captions. */
function calmRows(c: DialogContext): DialogModel['rows'] {
  const { t, settings: s } = c;
  return [
    { label: t('calmMode'), options: [
      { id: 'set:calm:true', label: t('on'), selected: calmOn(s) },
      { id: 'set:calm:false', label: t('off'), selected: !s.calmBattles && !s.calmWorld },
    ] },
    { label: t('calmBattles'), options: onOff(t, 'calmBattles', s.calmBattles) },
    { label: t('calmWorld'), options: onOff(t, 'calmWorld', s.calmWorld) },
    { label: t('captions'), options: onOff(t, 'captions', s.captions) },
  ];
}

/** Seeing and hearing: text size, the arrows, the volume, lower detail. */
function seeRows(c: DialogContext): DialogModel['rows'] {
  const { t, settings: s } = c;
  return [
    // Sizes and levels as percentages: short in every language, and they say exactly what they do.
    { label: t('textSize'), options: TEXT_SCALES.map((k, v) => ({ id: `set:textSize:${v}`, label: `${Math.round(k * 100)}%`, selected: s.textSize === v })) },
    { label: t('contrast'), options: onOff(t, 'contrast', s.contrast) },
    { label: t('volume'), options: [0, 1, 2, 3].map((v) => ({ id: `set:volume:${v}`, label: `${(v + 1) * 25}%`, selected: s.volume === v })) },
    { label: t('lowDetail'), options: onOff(t, 'lowDetail', s.lowDetail) },
  ];
}

/** Body and hands: one-handed play, the seated lift (not during a battle), hand tracking. */
function bodyRows(c: DialogContext): DialogModel['rows'] {
  const { t, settings: s } = c;
  return [
    { label: t('oneHand'), options: onOff(t, 'oneHand', s.oneHand) },
    ...(c.inBattle ? [] : [{ label: t('seatLift'), options: ([30, 45, 60] as const).map((v) => ({ id: `set:seatLift:${v}`, label: `${v} cm`, selected: s.seatLift === v })) }]),
    { label: t('handsSetting'), options: onOff(t, 'hands', s.hands) },
  ];
}

/** Applies a "set:key:value" action to settings. Returns false for anything it does not know. */
/**
 * Settings that move the view up or down (sitting or standing, the lift when sitting) never change
 * in a battle or a drive, by any path (the rows are hidden there too).
 */
export function settingLocked(id: string, inBattle: boolean, driving: boolean): boolean {
  return (inBattle || driving) && (id.startsWith('set:posture:') || id.startsWith('set:seatLift:'));
}

export function applySettingAction(id: string, s: Settings): boolean {
  const [, key, value] = id.split(':');
  if (key === 'posture' && (value === 'standing' || value === 'seated')) s.posture = value;
  else if (key === 'move' && (value === 'teleport' || value === 'smooth')) s.move = value;
  else if (key === 'turn' && (value === '30' || value === '45')) s.turn = value === '30' ? 30 : 45;
  else if (key === 'vignette' && (value === 'true' || value === 'false')) s.vignette = value === 'true';
  else if (key === 'hand' && (value === 'right' || value === 'left')) s.hand = value;
  else if (key === 'drive' && (value === 'true' || value === 'false')) s.drive = value === 'true';
  else if (key === 'calm' && (value === 'true' || value === 'false')) {
    // The master switch: on makes every calm choice; off undoes only the calm-only ones.
    const on = value === 'true';
    s.calmBattles = on;
    s.calmWorld = on;
    if (on) {
      s.move = 'teleport';
      s.vignette = true;
    }
  } else if ((key === 'calmBattles' || key === 'calmWorld' || key === 'contrast' || key === 'captions' || key === 'oneHand' || key === 'lowDetail' || key === 'hands')
    && (value === 'true' || value === 'false')) s[key] = value === 'true';
  else if (key === 'textSize' && (value === '0' || value === '1' || value === '2')) s.textSize = Number(value) as 0 | 1 | 2;
  else if (key === 'volume' && (value === '0' || value === '1' || value === '2' || value === '3')) s.volume = Number(value) as 0 | 1 | 2 | 3;
  else if (key === 'seatLift' && (value === '30' || value === '45' || value === '60')) s.seatLift = Number(value) as 30 | 45 | 60;
  else return false;
  return true;
}
