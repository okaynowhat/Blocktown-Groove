import { HAIR_COLORS, NAMES, PANTS, SHIRTS, SKINS } from '../game/looks';
import type { RoomRow } from '../game/room';
import type { StringKey } from '../i18n/strings';
import type { DialogModel, DialogRow } from '../ui/dialog';
import type { Painter } from '../ui/panel';
import { UI } from '../ui/theme';

/**
 * The online pages as pure painters and dialog models, so the layout check paints every one in
 * both languages. Nothing received is ever drawn as text: names come from the preset list by
 * index, everything else is digits or the game's own strings.
 */
export type T = (key: StringKey, ...args: (string | number)[]) => string;

const MOD_KEYS = ['mod0', 'mod1', 'mod2', 'mod3'] as const;
const EMOTE_KEYS = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'] as const;

/** A preset name by index (anything else falls back to the first name). */
export const presetName = (n: number): string => NAMES[n] ?? NAMES[0];
export const twistName = (t: T, m: number): string => t(MOD_KEYS[m] ?? 'mod0');
export const emoteText = (t: T, e: number): string => (e >= 1 && e <= 6 ? t(EMOTE_KEYS[e - 1]!) : '');
/** A code as spaced digits, with a line for each digit still to come. */
export const spacedCode = (c: string): string => `${c}_____`.slice(0, 5).split('').join(' ');

export interface OnlineView {
  on: boolean;
  /** Connection line (already worded), or null. */
  status: string | null;
  inRoom: boolean;
  visiting: boolean;
  /** A short note after an action (already worded), or null. */
  note: string | null;
}

/** The Online page: the switch, and while it is on, what can be done. */
export function onlinePage(t: T, v: OnlineView): DialogModel {
  const rows: DialogRow[] = [{
    label: t(v.on ? 'onToggleOn' : 'onToggleOff'),
    options: [
      { id: 'on:off', label: t('off'), selected: !v.on },
      { id: 'on:on', label: t('on'), selected: v.on },
    ],
  }];
  const lines = v.on ? [...(v.status ? [v.status] : []), t('onVrLater')] : [t('onNotice')];
  if (v.note) lines.push(v.note);
  const buttons: DialogModel['buttons'] = [];
  if (v.on) {
    if (v.inRoom) buttons.push({ id: 'on:room', label: t('onVrBackRoom'), primary: true });
    else {
      buttons.push({ id: 'on:roomNew', label: t('oRoomNew') });
      buttons.push({ id: 'on:roomJoin', label: t('oRoomJoin') });
    }
    buttons.push({ id: 'on:lb', label: t('lbTitle') });
    buttons.push({ id: 'on:share', label: t('oShare') });
    if (!v.visiting) buttons.push({ id: 'on:visit', label: t('oVisit') });
  }
  // Going home from a visit works with online play off too (the visit needs nothing more from the relays).
  if (v.visiting) buttons.push({ id: 'on:leave', label: t('oLeave') });
  buttons.push({ id: 'nav:back', label: t('back') });
  return { title: t('onTitle'), lines, rows, buttons };
}

/** The notice for grown-ups, before online play is switched on: the 2D wording, then VR's own lines. */
export function noticePage(t: T): DialogModel {
  return {
    title: t('onTitle'),
    lines: [t('onNotice'), t('onVrSends'), t('onVrNever'), t('onVrPublic')],
    rows: [],
    buttons: [{ id: 'on:yes', label: t('onVrYes'), primary: true }, { id: 'on:no', label: t('onVrNo') }],
  };
}

/**
 * The notice in VR, on the menu panel: the same lines as noticePage, a little smaller than other
 * pages (32 pixels, 1.0 degree at its reading distance, still above the 0.9 minimum) so all of it
 * and both buttons fit on one page with nothing to scroll.
 */
export function paintNotice(p: Painter, t: T): void {
  const d = noticePage(t);
  p.background();
  let y = p.text(d.title, p.w / 2, 24, 54, UI.accent, 'center') + 6;
  for (const line of d.lines) y = p.text(line, 50, y, 32, UI.text, 'left', p.w - 100, 'normal') + 10;
  const bw = (p.w - 124) / 2;
  d.buttons.forEach((b, i) => p.button(b.id, b.label, 50 + i * (bw + 24), p.h - 122, bw, 96, b.primary ? 'primary' : 'normal'));
}

/** The keypad for a room or build code: five digits, from people you know. */
export function keypadPage(t: T, what: 'join' | 'visit', entry: string, note: string | null): DialogModel {
  const digit = (d: string) => ({ id: `key:${d}`, label: d, selected: false, disabled: entry.length >= 5 });
  return {
    title: t(what === 'join' ? 'codeJoin' : 'codeVisit'),
    lines: [spacedCode(entry), t('onVrFriends'), ...(note ? [note] : [])],
    rows: [
      { label: '', options: ['1', '2', '3', '4', '5'].map(digit) },
      { label: '', options: ['6', '7', '8', '9', '0'].map(digit) },
    ],
    buttons: [
      { id: 'key:ok', label: t('ok'), primary: true },
      { id: 'key:del', label: t('codeDel') },
      { id: 'on:back', label: t('back') },
    ],
  };
}

export interface BoardRow {
  n: number;
  s: number;
}

export interface LeaderboardView {
  song: string;
  best: number;
  rows: BoardRow[];
  loading: boolean;
  note: string | null;
}

/** One song's leaderboard: checked rows only, a preset name and a number each. */
export function leaderboardPage(t: T, v: LeaderboardView): DialogModel {
  const lines = [t('lbBest', v.best)];
  if (v.rows.length) v.rows.forEach((r, i) => lines.push(`${i + 1}. ${presetName(r.n)}   ${r.s}`));
  else lines.push(t(v.loading ? 'lbLoading' : 'lbEmpty'));
  if (v.note) lines.push(v.note);
  return {
    title: t('lbTitle'),
    lines,
    rows: [{ label: t('roomSong', v.song), options: [{ id: 'lb:song:-1', label: '◀', selected: false }, { id: 'lb:song:1', label: '▶', selected: false }] }],
    buttons: [{ id: 'lb:send', label: t('lbVrSend'), primary: true }, { id: 'on:back', label: t('back') }],
  };
}

export function buildCodePage(t: T, code: string, district: string): DialogModel {
  return { title: t('buildCode'), lines: [spacedCode(code), t('buildP', district), t('onVrFriends')], rows: [], buttons: [{ id: 'on:back', label: t('back'), primary: true }] };
}

export function searchingPage(t: T): DialogModel {
  return { title: t('searching'), lines: [], rows: [], buttons: [{ id: 'on:back', label: t('back') }] };
}

/** Several keys published under one code: the player picks one, oldest first (the 2D pick list). */
export function pickPage(t: T, names: readonly number[]): DialogModel {
  return {
    title: t('oVisit'),
    lines: [t('pickWarn')],
    rows: names.map((n, i) => ({ label: `${i + 1}. ${presetName(n)}`, options: [{ id: `pick:${i}`, label: t('ok'), selected: false }] })),
    buttons: [{ id: 'on:back', label: t('back') }],
  };
}

export interface VisitAsk {
  maker: number;
  look: readonly [number, number, number, number, number];
}

/**
 * Before travelling to a shared build, always (also for a single result): who shared it, in their
 * preset name and look, and the caution to go back if unsure. Go back comes first, so it is the
 * button a screen focuses, and Visit is never the default.
 */
export function visitAskPage(t: T, v: VisitAsk): DialogModel {
  return {
    title: t('oVisit'),
    lines: [t('visitVrAsk', presetName(v.maker))],
    rows: [],
    buttons: [{ id: 'visit:no', label: t('back'), primary: true }, { id: 'visit:yes', label: t('galVisit') }],
  };
}

/** The same question in VR, with the maker standing in their look. */
export function paintVisitAsk(p: Painter, t: T, v: VisitAsk): void {
  p.background();
  p.text(t('oVisit'), p.w / 2, 30, 56, UI.accent, 'center');
  paintMiniFigure(p.ctx, p.w / 2, 420, 280, v.look);
  p.text(presetName(v.maker), p.w / 2, 440, 44, UI.text, 'center');
  p.text(t('visitVrAsk', presetName(v.maker)), 60, 510, 36, UI.text, 'left', p.w - 120, 'normal');
  p.button('visit:no', t('back'), 60, p.h - 150, 520, 110, 'primary');
  p.button('visit:yes', t('galVisit'), p.w - 580, p.h - 150, 520, 110);
}

export interface RoomView {
  code: string;
  host: boolean;
  song: string;
  twist: number;
  team: boolean;
  /** Has a song been played in this room (the host's button then says Rematch)? */
  started: boolean;
  rows: RoomRow[];
  /** The line under the list: a note, the team bar or what the room waits for (already worded). */
  note: string | null;
}

/** A list row with its place in the whole room. */
export type PlacedRow = RoomRow & { rank: number };

/**
 * The first `n` rows of the room (highest score first), always with the player's own row: if they
 * are further down, it takes the last place shown, with its true place number.
 */
export function withMe(rows: readonly RoomRow[], n: number): PlacedRow[] {
  const placed = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const top = placed.slice(0, n);
  const me = placed.find((r) => r.me);
  if (me && !top.includes(me) && top.length === n) top[n - 1] = me;
  return top;
}

/** The status of a row: Ready, Dancing and the score, or the final score. */
function rowStatus(t: T, r: RoomRow): string {
  return r.st === 'lobby' ? t('stReady') : r.st === 'play' ? `${t('stDance')}  ${r.s}` : String(r.s);
}

/** The room as a menu page on a computer screen (the names and numbers; VR also draws the figures). */
export function roomPage(t: T, v: RoomView): DialogModel {
  const lines = [`${t('roomCode')}  ${spacedCode(v.code)}`, t('roomShare'), t('modBtn', twistName(t, v.twist)), t(v.team ? 'teamOn' : 'teamOff')];
  withMe(v.rows, 7).forEach((r) => {
    const e = emoteText(t, r.e);
    lines.push(`${r.rank}. ${presetName(r.n)}${r.host ? ` (${t('host')})` : ''}   ${rowStatus(t, r)}${e ? `   ${e}` : ''}`);
  });
  if (v.note) lines.push(v.note);
  const rows: DialogRow[] = v.host
    ? [{ label: t('roomSong', v.song), options: [{ id: 'room:song:-1', label: '◀', selected: false }, { id: 'room:song:1', label: '▶', selected: false }] }]
    : [{ label: t('roomSong', v.song), options: [] }];
  const buttons: DialogModel['buttons'] = v.host
    ? [
      { id: 'room:start', label: t(v.started ? 'rematch' : 'roomStart'), primary: true },
      { id: 'room:twist', label: t('modBtn', twistName(t, v.twist)) },
      { id: 'room:team', label: t(v.team ? 'teamOn' : 'teamOff') },
      { id: 'room:emote', label: t('emoteBtn') },
      { id: 'room:leave', label: t('roomLeave') },
    ]
    : [{ id: 'room:emote', label: t('emoteBtn'), primary: true }, { id: 'room:leave', label: t('roomLeave') }];
  return { title: t('roomTitle'), lines, rows, buttons };
}

const MEDAL = ['#ffd43b', '#cfd3dc', '#d68b4a'] as const;
/** Members the room page lists (highest score first; the 2D page lists seven). */
export const ROOM_ROWS = 6;

/**
 * A standing figure in a member's look, drawn flat on the panel: no pose, no movement, nothing
 * from the player's body. `h` is its height in pixels, (x, feet) the middle of its feet.
 */
export function paintMiniFigure(c: CanvasRenderingContext2D, x: number, feet: number, h: number, l: readonly [number, number, number, number, number]): void {
  const u = h / 16;
  const skin = SKINS[l[0]] ?? SKINS[0];
  const hairC = HAIR_COLORS[l[2]] ?? HAIR_COLORS[0];
  const shirt = SHIRTS[l[3]] ?? SHIRTS[0];
  const pants = PANTS[l[4]] ?? PANTS[0];
  const box = (col: string, x0: number, y0: number, w: number, hh: number) => {
    c.fillStyle = col;
    c.fillRect(x + x0 * u, feet - y0 * u - hh * u, w * u, hh * u);
  };
  box(pants, -2.2, 0, 2, 6);
  box(pants, 0.2, 0, 2, 6);
  box(shirt, -2.6, 6, 5.2, 5.5);
  box(skin, -3.8, 6.5, 1.2, 5);
  box(skin, 2.6, 6.5, 1.2, 5);
  box(skin, -2, 11.5, 4, 3.8);
  // Hair styles 0 to 3: short, a cap of hair, long at the sides, spiky.
  const style = l[1];
  box(hairC, -2.2, 14.6, 4.4, 1.4);
  if (style === 2) {
    box(hairC, -2.6, 10.5, 0.8, 5);
    box(hairC, 1.8, 10.5, 0.8, 5);
  } else if (style === 3) {
    box(hairC, -1.6, 15.6, 0.8, 0.8);
    box(hairC, 0.8, 15.6, 0.8, 0.8);
  } else if (style === 1) box(hairC, -2.4, 13.6, 4.8, 1.2);
}

/** A medal: a coloured disc with its place written on it (colour is never the only cue, C14). */
function medal(p: Painter, x: number, y: number, r: number, place: number): void {
  const c = p.ctx;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = MEDAL[place - 1] ?? MEDAL[2];
  c.fill();
  p.text(String(place), x, y - 17, 34, '#160a2a', 'center');
}

/**
 * The room in VR, on the 1.5 m by 1.2 m menu panel: the code and the host's choices on the left,
 * every member standing in their look on the right (at most seven, highest score first), the buttons
 * along the bottom. Rows only change when a member's state does, never every frame.
 */
export function paintRoom(p: Painter, t: T, v: RoomView): void {
  p.background();
  p.text(t('roomTitle'), p.w / 2, 26, 56, UI.accent, 'center');
  const L = 50;
  const LW = 360;
  let y = p.text(t('roomCode'), L, 110, 32, UI.soft);
  y = p.text(spacedCode(v.code), L, y, 64, UI.text);
  y = p.text(t('roomShare'), L, y + 4, 30, UI.soft, 'left', LW, 'normal');
  y = p.text(t('roomSong', v.song), L, y + 14, 32, UI.text, 'left', LW);
  if (v.host) {
    p.button('room:song:-1', '◀', L, y + 6, 160, 84);
    p.button('room:song:1', '▶', L + LW - 160, y + 6, 160, 84);
  } else {
    y = p.text(t('modBtn', twistName(t, v.twist)), L, y + 10, 32, v.twist ? UI.accent : UI.soft, 'left', LW);
    p.text(t(v.team ? 'teamOn' : 'teamOff'), L, y + 4, 32, v.team ? UI.good : UI.soft, 'left', LW);
  }
  // The members: a medal, the figure, the name (and host), the state or score, an emote.
  const X = 450;
  const RW = p.w - 50 - X;
  const rowH = 80;
  withMe(v.rows, ROOM_ROWS).forEach((r, i) => {
    const ry = 104 + i * rowH;
    if (r.me) {
      p.ctx.fillStyle = '#ffffff14';
      p.ctx.fillRect(X, ry, RW, rowH - 6);
    }
    if (r.medal) medal(p, X + 30, ry + 38, 26, r.medal);
    paintMiniFigure(p.ctx, X + 92, ry + 72, 66, r.look);
    const name = `${presetName(r.n)}${r.host ? ` (${t('host')})` : ''}`;
    p.text(name, X + 135, ry + 4, 32, r.me ? UI.accent : UI.text, 'left', 330);
    const e = emoteText(t, r.e);
    if (e) p.text(e, X + 135, ry + 40, 30, UI.good, 'left', 330, 'normal');
    p.text(rowStatus(t, r), X + RW - 10, ry + 20, 32, r.st === 'done' ? UI.good : UI.soft, 'right');
  });
  if (v.note) p.text(v.note, X, 104 + ROOM_ROWS * rowH + 4, 30, UI.soft, 'left', RW, 'normal');
  // Two rows of buttons: the host's choices, then start, emote and leave.
  const W2 = (p.w - 2 * L - 20) / 2;
  if (v.host) {
    p.button('room:twist', t('modBtn', twistName(t, v.twist)), L, p.h - 236, W2, 96);
    p.button('room:team', t(v.team ? 'teamOn' : 'teamOff'), L + W2 + 20, p.h - 236, W2, 96);
  }
  const by = p.h - 124;
  if (v.host) {
    p.button('room:start', t(v.started ? 'rematch' : 'roomStart'), L, by, 380, 96, 'primary');
    p.button('room:emote', t('emoteBtn'), L + 400, by, 330, 96);
    p.button('room:leave', t('roomLeave'), L + 750, by, 350, 96);
  } else {
    p.button('room:emote', t('emoteBtn'), L, by, 520, 96, 'primary');
    p.button('room:leave', t('roomLeave'), L + 580, by, 520, 96);
  }
}

export interface RoomBoardView {
  rows: RoomRow[];
  /** The team bar's words, or null when the team goal is off. */
  team: string | null;
  lost: boolean;
}

/**
 * The calm room scoreboard beside the battle's own board: a title, up to five names with their
 * scores, the team goal and, if the relays went quiet, one plain line. Redrawn only when what it
 * shows changes, and at most every two and a half seconds.
 */
export function paintRoomBoard(p: Painter, t: T, v: RoomBoardView): void {
  p.background();
  let y = p.text(t('roomVrBoard'), p.w / 2, 16, 40, UI.accent, 'center');
  withMe(v.rows, 5).forEach((r) => {
    p.text(`${r.rank}. ${presetName(r.n)}`, 24, y + 4, 38, r.me ? UI.accent : UI.text);
    p.text(String(r.s), p.w - 24, y + 4, 38, UI.text, 'right');
    y += 56;
  });
  if (v.team) y = p.text(v.team, 24, y + 8, 38, UI.soft, 'left', p.w - 48, 'normal');
  if (v.lost) p.text(t('roomVrLost'), 24, y + 6, 38, UI.soft, 'left', p.w - 48, 'normal');
}
