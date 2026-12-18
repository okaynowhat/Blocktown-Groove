/**
 * The menu pages that belong to the 0.2.0 features, as pure functions of the player's progress,
 * so the layout check can paint every one of them in both languages.
 */
import { ALL_LESSONS, totalDone } from '../game/academy';
import { generateChart } from '../game/chart';
import { gradeOf } from '../game/judge';
import { HAIR_COLORS, LOOK_PARTS, NAMES, PANTS, SHIRTS, SKINS, type LookPart } from '../game/looks';
import { PLACES, isScamSpotter, triedCount } from '../game/places';
import { DISTRICTS, type DistrictSpec } from '../game/districts';
import { freeplayOpen } from '../game/story';
import type { StringKey } from '../i18n/strings';
import type { Profile } from '../save/schema';
import type { DialogModel, DialogRow } from '../ui/dialog';
import type { SlotSummary } from './profilesFeature';

export type T = (key: StringKey, ...args: (string | number)[]) => string;

const back = (t: T) => ({ id: 'nav:back', label: t('back'), primary: true });
const mark = (done: boolean, text: string) => `${done ? '✓' : '○'} ${text}`;

const DONE_LINE: readonly StringKey[] = ['districtDone', 'districtDone2', 'districtDone3', 'districtDone4'];

/**
 * The story of the district on show, ticked off (its name in the title), how many district
 * crowns are won, the places and the academy, and what comes next.
 */
export function goalsPage(t: T, p: Profile, d: DistrictSpec, next: string): DialogModel {
  const crowns = DISTRICTS.filter((x) => p.done[x.bossId]).length;
  const lines = [
    ...d.rivals.filter((r) => r.kind === 'rival').map((r) => mark(p.done[r.id], t('goalBeat', r.name))),
    mark(p.items[d.eventItem], t(d.objEvent)),
    mark(p.done[d.bossId], t(d.objBoss)),
    mark(crowns === DISTRICTS.length, t('crownsWon', crowns, DISTRICTS.length)),
    // Where the node stands, when it is in another district (it was carried there).
    ...(!p.node.carry && p.node.d !== d.index ? [t('nodeAway', t(DISTRICTS[p.node.d]?.name ?? 'dDown'))] : []),
    mark(triedCount(p.fun) === PLACES.length, t('placesTried', triedCount(p.fun))),
    mark(totalDone(p.acad) === ALL_LESSONS, t('acadGoal', totalDone(p.acad))),
    ...(isScamSpotter(p.fun) ? [mark(true, t('scamSpotter'))] : []),
    t('goalNext', next),
  ];
  return { title: `${t('goals')}: ${t(d.name)}`, lines, rows: [], buttons: [back(t)] };
}

/**
 * Each rival's song, one district at a time (◀ ▶ switch districts, as the 2D Freeplay's arrows
 * switch charts): playable once beaten, with the best score and its grade. While an activity
 * runs or on a tour (`busy`) no song can start, and a line says why.
 */
export function freeplayPage(t: T, p: Profile, busy: boolean, tab: number): DialogModel {
  const d = DISTRICTS[tab] ?? DISTRICTS[0]!;
  const rows: DialogRow[] = [{
    label: t(d.name),
    options: [
      { id: 'free:tab:-1', label: '◀', selected: false },
      { id: 'free:tab:1', label: '▶', selected: false },
    ],
  }, ...d.rivals.map((r) => {
    const open = freeplayOpen(p, r) && !busy;
    const best = p.best[r.id];
    return {
      label: freeplayOpen(p, r) ? t('bestLine', r.name, best, gradeOf(best, generateChart(r).length)) : t('notYet', r.name),
      options: [{ id: `battle:free:${r.id}`, label: t('playAs'), selected: false, disabled: !open }],
    };
  })];
  return { title: t('freeplay'), lines: busy ? [t('busyNow')] : [], rows, buttons: [back(t)] };
}

export const NEWS_KEYS = ['whatsNew1', 'whatsNew2', 'whatsNew3', 'whatsNew4', 'whatsNew5'] as const;
/** What's new: 0.9.0 and 0.8.0, then 0.7.0's districts, then 0.6.0's driving (two pages when it is on, one line when it is off). */
export function newsPages(driving: boolean): number {
  return driving ? 4 : 3;
}

/**
 * What's new, a page at a time (◀ ▶): first the six new districts (named from the district list),
 * then driving. With driving off the second page says only that Settings has an experimental
 * option that is off, never that driving is something to do (it stays off unless the player chooses it).
 */
export function newsPage(t: T, version: string, driving: boolean, page: number): DialogModel {
  const later = DISTRICTS.slice(4).map((d) => t(d.name)).join(', ');
  const pages = newsPages(driving);
  const at = Math.min(page, pages - 1);
  // Newest first: 0.9.0 and 0.8.0, then 0.7.0's districts, then driving.
  const lines = at === 0 ? [t('news9a'), t('news9b'), t('news9c'), t('news8a')]
    : at === 1 ? [t('news7a', later), t('news7b'), t('news7c'), t('news7d')]
      : !driving ? [t('whatsNewOff')] : NEWS_KEYS.slice((at - 2) * 3, (at - 1) * 3).map((k) => t(k));
  const rows: DialogRow[] = [{
    label: t('pageN', at + 1, pages),
    options: [
      { id: 'news:page:-1', label: '◀', selected: false, disabled: at === 0 },
      { id: 'news:page:1', label: '▶', selected: false, disabled: at === pages - 1 },
    ],
  }];
  return { title: t('newsTitle', version), lines, rows, buttons: [back(t)] };
}

/** The warning before the first drive of a session (experimental driving), with Drive and Not now. */
export function driveWarnPage(t: T): DialogModel {
  return {
    title: t('driveWarnTitle'),
    lines: [t('driveWarn1'), t('driveWarn2car'), t('driveWarn3')],
    rows: [],
    // "Not now" is the highlighted choice: driving is the step to think twice about.
    buttons: [
      { id: 'car:warnNo', label: t('driveNotNow'), primary: true },
      { id: 'car:warnYes', label: t('driveGo') },
    ],
  };
}

/** The three fee choices, as the 2D fee screen (play.html lines 2220 to 2233). */
export function feePage(t: T): DialogModel {
  const opts: readonly (readonly [StringKey, StringKey])[] = [['dfO0', 'dfD0'], ['dfO1', 'dfD1'], ['dfO2', 'dfD2']];
  return {
    title: t('dfT'),
    lines: [t('dfP')],
    rows: [],
    buttons: [
      ...opts.map(([o, d], i) => ({ id: `fee:${i}`, label: `${t(o)}: ${t(d)}`, primary: i === 0 })),
      { id: 'menu:resume', label: t('back') },
    ],
  };
}

/** A district complete: the calm crown moment after beating its boss (the 2D 'win' screen, DIST[i].winT and winP). */
export function crownPage(t: T, d: DistrictSpec): DialogModel {
  return { title: t(d.winT), lines: [t(d.winP), t(DONE_LINE[d.index] ?? 'districtDone')], rows: [], buttons: [{ id: 'menu:resume', label: t('continue'), primary: true }] };
}

export function profilesPage(t: T, slots: readonly SlotSummary[]): DialogModel {
  const rows = slots.map((s) => ({
    label: s.name ? t('profileLine', s.name, s.pieces, s.coins) : t('slotEmpty'),
    options: s.name
      ? [
        { id: `profile:play:${s.slot}`, label: s.current ? t('playingNow') : t('playAs'), selected: s.current, disabled: s.current },
        { id: `profile:delete:${s.slot}`, label: t('deleteP'), selected: false, disabled: s.current },
      ]
      : [{ id: `profile:new:${s.slot}`, label: t('newPlayer'), selected: false }],
  }));
  return { title: t('whoPlays'), lines: [], rows, buttons: [back(t)] };
}

export function confirmDeletePage(t: T, name: string): DialogModel {
  return {
    title: t('delQ', name),
    lines: [t('delWarn')],
    rows: [],
    buttons: [{ id: 'profile:cancel', label: t('cancel'), primary: true }, { id: 'profile:confirm', label: t('delYes') }],
  };
}

const PART_LABEL: Record<LookPart, StringKey> = { skin: 'c_skin', hair: 'c_hair', hairc: 'c_hairc', shirt: 'c_shirt', pants: 'c_pants' };
const HAIR_LABEL: readonly StringKey[] = ['hair0', 'hair1', 'hair2', 'hair3'];
const PALETTE: Record<Exclude<LookPart, 'hair'>, readonly string[]> = { skin: SKINS, hairc: HAIR_COLORS, shirt: SHIRTS, pants: PANTS };

/** The look creator, as the 2D creator rows (name, skin, hair, hair colour, shirt, trousers). */
export function creatorPage(t: T, p: Profile): DialogModel {
  const arrows = (key: string, middle: DialogRow['options'][number]): DialogRow['options'] => [
    { id: `look:${key}:-1`, label: '◀', selected: false },
    middle,
    { id: `look:${key}:1`, label: '▶', selected: false },
  ];
  const rows: DialogRow[] = [
    { label: t('c_name'), options: arrows('name', { id: 'look:name:show', label: NAMES[p.ni] ?? NAMES[0], selected: false, disabled: true }) },
    ...LOOK_PARTS.map((part) => ({
      label: t(PART_LABEL[part]),
      options: arrows(part, part === 'hair'
        ? { id: 'look:hair:show', label: t(HAIR_LABEL[p.look.hair] ?? 'hair1'), selected: false, disabled: true }
        : { id: `look:${part}:show`, label: '', selected: false, disabled: true, swatch: PALETTE[part][p.look[part]] ?? '#000000' }),
    })),
  ];
  return { title: t('makeYou'), lines: [], rows, buttons: [{ id: 'look:done', label: t('done'), primary: true }] };
}
