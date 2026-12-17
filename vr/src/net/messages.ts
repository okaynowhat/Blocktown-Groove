import { generateChart } from '../game/chart';
import { HAIR_COLORS, NAMES, PANTS, SHIRTS, SKINS, type LookIndexes } from '../game/looks';
import { RIVALS, type RivalSpec } from '../game/rivals';
import { GRID_X, GRID_Y, GRID_Z, MAX_PLACED } from '../world/blocks';
import { MAP_H, MAP_W } from '../world/map';
import type { NostrEvent } from './crypto';
import { KIND, LIMITS, NS, hasTag, tagValue, type Filter } from './protocol';

/**
 * The game's online messages, encoded and decoded exactly as the 2D game does (pubTags, parseMsg,
 * roomSend, validBuild in play.html), field for field and in the same order. Decoding returns a
 * fresh object holding only known, range-checked numbers: nothing received is ever passed on as
 * text. test/unit/messages.test.ts replays the 2D functions' outcomes (test/online2d.mjs).
 */

/**
 * The songs, in the 2D CHARTS order (every rival and boss, district by district). A message names a
 * song by its index here (`c`) or by its rival id (the score tags). VR's RIVALS list has the same order.
 */
export const CHARTS: readonly RivalSpec[] = RIVALS;

const maxCache = new Map<string, number>();
/** The highest score a song allows (the 2D maxScore: every note hit, with the combo bonus). */
export function maxScore(r: RivalSpec): number {
  let m = maxCache.get(r.id);
  if (m === undefined) {
    const n = generateChart(r).length;
    m = 0;
    for (let i = 1; i <= n; i++) m += 100 + Math.min(i, 20) * 2;
    maxCache.set(r.id, m);
  }
  return m;
}

/** A whole number within [lo, hi] (the 2D ival). */
export function ival(x: unknown, lo: number, hi: number): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
}

const opt = (x: unknown, lo: number, hi: number): boolean => x === undefined || ival(x, lo, hi);

/** Who sends: a preset name index and the five look indexes (no typed text exists to send). */
export interface Sender {
  ni: number;
  look: LookIndexes;
}

/** Fields every message carries. */
export interface Base {
  n: number;
  l: [number, number, number, number, number];
  /** The sender's companion in 2D (VR has none and always sends 0). */
  p: number;
  pk: string;
  at: number;
}

const clampI = (x: number, lo: number, hi: number, d: number): number => (Number.isInteger(x) && x >= lo && x <= hi ? x : d);

/**
 * The fields every message starts with, rebuilt from checked numbers on every message (the 2D
 * pubTags): v, n, l, p. VR has no companions, so p is always 0.
 */
function base(s: Sender): Record<string, unknown> {
  const l = s.look;
  return {
    v: 1,
    n: clampI(s.ni, 0, NAMES.length - 1, 0),
    l: [clampI(l.skin, 0, SKINS.length - 1, 0), clampI(l.hair, 0, 3, 1), clampI(l.hairc, 0, HAIR_COLORS.length - 1, 0), clampI(l.shirt, 0, SHIRTS.length - 1, 0), clampI(l.pants, 0, PANTS.length - 1, 0)],
    p: 0,
  };
}

/** What a message needs before it is signed: its tags and content. */
export interface Outgoing {
  kind: number;
  tags: string[][];
  content: string;
}

function out(d: string, t: string, s: Sender, extra: Record<string, unknown>): Outgoing {
  return { kind: KIND, tags: [['d', d], ['t', t]], content: JSON.stringify({ ...base(s), ...extra }) };
}

/** The 2D parseMsg: v 1, a preset name, five look indexes, an optional companion. */
export function parseBase(ev: NostrEvent, maxChars: number): (Base & { o: Record<string, unknown> }) | null {
  if (ev.kind !== KIND || ev.content.length > maxChars) return null;
  let o: unknown;
  try {
    o = JSON.parse(ev.content);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const r = o as Record<string, unknown>;
  if (r['v'] !== 1 || !ival(r['n'], 0, NAMES.length - 1)) return null;
  const l = r['l'];
  if (!Array.isArray(l) || l.length !== 5 || !ival(l[0], 0, SKINS.length - 1) || !ival(l[1], 0, 3) || !ival(l[2], 0, HAIR_COLORS.length - 1)
    || !ival(l[3], 0, SHIRTS.length - 1) || !ival(l[4], 0, PANTS.length - 1)) return null;
  if (r['p'] !== undefined && !ival(r['p'], 0, 6)) return null;
  return { n: r['n'], l: [l[0], l[1], l[2], l[3], l[4]], p: (r['p'] as number | undefined) ?? 0, pk: ev.pubkey, at: ev.created_at, o: r };
}

/** The look indexes of a decoded message, in the order the save keeps them. */
export function lookFrom(l: Base['l']): LookIndexes {
  return { skin: l[0], hair: l[1], hairc: l[2], shirt: l[3], pants: l[4] };
}

// ---------- best scores (the leaderboards) ----------

export const scoreTag = (r: RivalSpec): { d: string; t: string } => ({ d: `${NS}:s:${r.id}`, t: `${NS}-s-${r.id}` });

/** A new best score on a song (the 2D updateBattle: pub(NS+':s:'+id, NS+'-s-'+id, {s})). */
export function encodeScore(s: Sender, r: RivalSpec, score: number): Outgoing {
  const tag = scoreTag(r);
  return out(tag.d, tag.t, s, { s: Math.max(1, Math.min(maxScore(r), Math.floor(score))) });
}

export interface ScoreMsg extends Base {
  s: number;
}

/** A leaderboard row for this song, or null (the 2D lbLoad: a score from 1 to the song's maximum). */
export function decodeScore(ev: NostrEvent, r: RivalSpec): ScoreMsg | null {
  if (!hasTag(ev, 't', scoreTag(r).t)) return null;
  const b = parseBase(ev, LIMITS.smallContentChars);
  if (!b || !ival(b.o['s'], 1, maxScore(r))) return null;
  return { n: b.n, l: b.l, p: b.p, pk: b.pk, at: b.at, s: b.o['s'] };
}

export const scoreFilter = (r: RivalSpec): Filter => ({ kinds: [KIND], '#t': [scoreTag(r).t], limit: 200 });

// ---------- dance rooms ----------

export const ROOM_STATES = ['lobby', 'play', 'done'] as const;
export type RoomStateName = (typeof ROOM_STATES)[number];
/** The 2D EMOTES: six preset emotes (e1 to e6). */
export const EMOTES = 6;
/** The four room twists (mod0 to mod3): normal, fast arrows, mirror, fading arrows. */
export const ROOM_TWISTS = 4;

export const roomTag = (code: string): { d: string; t: string } => ({ d: `${NS}:r:${code}`, t: `${NS}-r-${code}` });

/** One member's state, as each member republishes it (the 2D roomSend). */
export interface RoomState {
  h: 0 | 1;
  g: number;
  st: RoomStateName;
  c: number;
  s: number;
  m: number;
  t: number;
  e: number;
  ec: number;
}

export function encodeRoom(s: Sender, code: string, r: RoomState): Outgoing {
  const tag = roomTag(code);
  return out(tag.d, tag.t, s, { h: r.h, g: r.g, st: r.st, c: r.c, s: r.s, m: r.m, t: r.t, e: r.e, ec: r.ec });
}

export interface RoomMsg extends Base, RoomState {}

/** A member's room state, or null (the checks of the 2D roomEnter subscription, line 1108). */
export function decodeRoom(ev: NostrEvent, code: string): RoomMsg | null {
  if (!hasTag(ev, 't', roomTag(code).t)) return null;
  const b = parseBase(ev, LIMITS.smallContentChars);
  if (!b) return null;
  const o = b.o;
  const c = o['c'];
  if (!ival(o['g'], 0, 100000) || !ival(c, 0, CHARTS.length - 1) || !ival(o['s'], 0, maxScore(CHARTS[c]!))) return null;
  const st = o['st'];
  if (st !== 'lobby' && st !== 'play' && st !== 'done') return null;
  if (!opt(o['m'], 0, ROOM_TWISTS - 1) || !opt(o['t'], 0, 1) || !opt(o['e'], 0, EMOTES) || !opt(o['ec'], 0, 100000) || !opt(o['h'], 0, 1)) return null;
  const num = (k: string): number => (o[k] as number | undefined) ?? 0;
  return {
    n: b.n, l: b.l, p: b.p, pk: b.pk, at: b.at,
    h: num('h') === 1 ? 1 : 0, g: o['g'], st, c, s: o['s'], m: num('m'), t: num('t'), e: num('e'), ec: num('ec'),
  };
}

/** Room states from the last 45 seconds (the 2D roomEnter filter). */
export const roomFilter = (code: string, nowS: number): Filter => ({ kinds: [KIND], '#t': [roomTag(code).t], since: Math.floor(nowS) - 45 });

// ---------- builds shared by code ----------

export const buildTag = (code: string): { d: string; t: string } => ({ d: `${NS}:b:${code}`, t: `${NS}-b-${code}` });
/** Tiles a 2D build may hold: grass and rubble (something broken), a wooden block and the six coloured blocks. */
export const BUILD_TILES: readonly number[] = [0, 4, 8, 13, 14, 15, 16, 17, 18];
/** The 2D build list holds at most this many tiles. */
export const BUILD_MAX = 600;
/** A plain wooden block: what a VR build's footprint shows as in the 2D game. */
export const WOOD = 4;

export type Cell = [number, number, number];

/**
 * A build: the 2D tile list `m` (what the 2D game shows) and, from VR, the 3D cells `vb` (what VR
 * shows). The 2D game ignores `vb`, as FORMATS.md says receivers ignore fields they do not know.
 */
export interface BuildMsg extends Base {
  d: number;
  m: [number, number][];
  k: string | null;
  vb: Cell[] | null;
}

/**
 * A VR build as a message. `m` is its footprint on the 2D map (every 2 m tile with a block in it
 * becomes a wooden block, at most 600), `vb` the cells themselves, `k` the code. The 2D game's
 * week number, theme and node are optional and not sent.
 */
export function encodeBuild(s: Sender, code: string, district: number, cells: readonly Cell[]): Outgoing {
  const tag = buildTag(code);
  return out(tag.d, tag.t, s, { d: district, m: footprint(cells), k: code, vb: cleanCells(cells) });
}

/** The 2D tiles under a VR build: one wooden block per tile with any cell in it, inside the map's edge. */
export function footprint(cells: readonly Cell[]): [number, number][] {
  const seen = new Set<number>();
  const m: [number, number][] = [];
  for (const [x, , z] of cells) {
    const tx = Math.floor(x / 2);
    const ty = Math.floor(z / 2);
    if (tx < 1 || ty < 1 || tx > MAP_W - 2 || ty > MAP_H - 2) continue;
    const i = ty * MAP_W + tx;
    if (seen.has(i) || m.length >= BUILD_MAX) continue;
    seen.add(i);
    m.push([i, WOOD]);
  }
  return m.sort((a, b) => a[0] - b[0]);
}

/** Whole cells inside the VR grid, no repeats, at most MAX_PLACED. */
function cleanCells(cells: readonly Cell[]): Cell[] {
  const seen = new Set<number>();
  const outCells: Cell[] = [];
  for (const [x, y, z] of cells) {
    if (!ival(x, 0, GRID_X - 1) || !ival(y, 0, GRID_Y - 1) || !ival(z, 0, GRID_Z - 1)) continue;
    const k = (y * GRID_Z + z) * GRID_X + x;
    if (seen.has(k) || outCells.length >= MAX_PLACED) continue;
    seen.add(k);
    outCells.push([x, y, z]);
  }
  return outCells;
}

/**
 * A build found under a code, or null: the 2D validBuild (district, at most 600 tiles inside the
 * map's edge, only build tiles, the optional code, week, theme and node), plus VR's own `vb`
 * (at most 2,000 cells, each inside the grid, no repeats) and a code that must be the one asked for.
 */
export function decodeBuild(ev: NostrEvent, code: string): BuildMsg | null {
  if (!hasTag(ev, 't', buildTag(code).t) || tagValue(ev, 'd') !== buildTag(code).d) return null;
  const b = parseBase(ev, LIMITS.contentChars);
  if (!b) return null;
  const o = b.o;
  const m = o['m'];
  if (!ival(o['d'], 0, 9) || !Array.isArray(m) || m.length < 1 || m.length > BUILD_MAX) return null;
  const tiles: [number, number][] = [];
  for (const p of m) {
    if (!Array.isArray(p) || p.length !== 2 || !ival(p[0], 0, MAP_W * MAP_H - 1)) return null;
    const x = p[0] % MAP_W;
    const y = Math.floor(p[0] / MAP_W);
    if (x < 1 || y < 1 || x > MAP_W - 2 || y > MAP_H - 2) return null;
    if (typeof p[1] !== 'number' || !BUILD_TILES.includes(p[1]) || !Number.isInteger(p[1])) return null;
    tiles.push([p[0], p[1]]);
  }
  const k = o['k'];
  if (k !== undefined && !(typeof k === 'string' && /^[0-9]{5}$/.test(k) && k === code)) return null;
  if (!opt(o['w'], 0, 100000) || !opt(o['th'], 0, 7)) return null;
  const nd = o['nd'];
  if (nd !== undefined && !(Array.isArray(nd) && nd.length === 2 && ival(nd[0], 0, MAP_W * MAP_H - 1) && ival(nd[1], 0, 1000000))) return null;
  let vb: Cell[] | null = null;
  const raw = o['vb'];
  if (raw !== undefined) {
    if (!Array.isArray(raw) || raw.length > MAX_PLACED) return null;
    const seen = new Set<number>();
    vb = [];
    for (const c of raw) {
      if (!Array.isArray(c) || c.length !== 3 || !ival(c[0], 0, GRID_X - 1) || !ival(c[1], 0, GRID_Y - 1) || !ival(c[2], 0, GRID_Z - 1)) return null;
      const key = (c[1] * GRID_Z + c[2]) * GRID_X + c[0];
      if (seen.has(key)) return null;
      seen.add(key);
      vb.push([c[0], c[1], c[2]]);
    }
  }
  return { n: b.n, l: b.l, p: b.p, pk: b.pk, at: b.at, d: o['d'], m: tiles, k: typeof k === 'string' ? k : null, vb };
}

/** At most twelve builds under one code, newest first (the 2D query: limit 12). */
export const buildFilter = (code: string): Filter => ({ kinds: [KIND], '#t': [buildTag(code).t], limit: 12 });

/** A five-digit code from secure random digits (the 2D genCode uses Math.random). */
export function newCode(rand: (n: number) => number[] | null): string | null {
  const b = rand(10);
  if (!b) return null;
  let s = '';
  // Only bytes below 250 keep the ten digits equally likely.
  for (const x of b) if (x < 250 && s.length < 5) s += String(x % 10);
  return s.length === 5 ? s : newCode(rand);
}

export const isCode = (c: string): boolean => /^[0-9]{5}$/.test(c);
