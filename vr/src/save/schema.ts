import { GRID_X, GRID_Y, GRID_Z, MAX_PLACED } from '../world/blocks';
import { MAX_PENDING, type NodeState } from '../game/node';

export const SAVE_KEY = 'blocktown-groove-vr-v1';
export const SAVE_FORMAT = 1;
export const START_BLOCKS = 20;
const MAX_COUNT = 1_000_000;

export type Lang = 'en' | 'et';
export type Posture = 'standing' | 'seated';
export type MoveMode = 'teleport' | 'smooth';
export type TurnStep = 30 | 45;
export type Hand = 'right' | 'left';

export interface Settings {
  posture: Posture;
  move: MoveMode;
  turn: TurnStep;
  vignette: boolean;
  hand: Hand;
}

export interface SaveData {
  fmt: typeof SAVE_FORMAT;
  lang: Lang;
  settings: Settings;
  coins: number;
  blocks: number;
  placed: [number, number, number][];
  items: { neonCap: boolean };
  wins: { r1: number };
  best: { r1: number };
  node: NodeState;
}

export function defaultSettings(): Settings {
  return { posture: 'standing', move: 'teleport', turn: 30, vignette: true, hand: 'right' };
}

export function defaultSave(lang: Lang): SaveData {
  return {
    fmt: SAVE_FORMAT,
    lang,
    settings: defaultSettings(),
    coins: 0,
    blocks: START_BLOCKS,
    placed: [],
    items: { neonCap: false },
    wins: { r1: 0 },
    best: { r1: 0 },
    node: { height: 0, pending: 0, rejected: 0 },
  };
}

/** Problems found while reading a save. Each one names the field that was reset. */
export type Issue = string;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function count(v: unknown, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
}

function oneOf<T extends string | number>(v: unknown, options: readonly T[]): v is T {
  return options.includes(v as T);
}

/** Reads one field, keeping the default (and noting it) when the stored value has the wrong type. */
function field<T>(src: Record<string, unknown>, key: string, ok: (v: unknown) => v is T, fallback: T, issues: Issue[]): T {
  if (!(key in src)) return fallback;
  if (ok(src[key])) return src[key];
  issues.push(key);
  return fallback;
}

function readSettings(v: unknown, issues: Issue[]): Settings {
  const d = defaultSettings();
  if (v === undefined) return d;
  if (!isRecord(v)) {
    issues.push('settings');
    return d;
  }
  const sub: Issue[] = [];
  const s: Settings = {
    posture: field(v, 'posture', (x): x is Posture => oneOf(x, ['standing', 'seated'] as const), d.posture, sub),
    move: field(v, 'move', (x): x is MoveMode => oneOf(x, ['teleport', 'smooth'] as const), d.move, sub),
    turn: field(v, 'turn', (x): x is TurnStep => oneOf(x, [30, 45] as const), d.turn, sub),
    vignette: field(v, 'vignette', (x): x is boolean => typeof x === 'boolean', d.vignette, sub),
    hand: field(v, 'hand', (x): x is Hand => oneOf(x, ['right', 'left'] as const), d.hand, sub),
  };
  for (const k of sub) issues.push(`settings.${k}`);
  return s;
}

function readPlaced(v: unknown, issues: Issue[]): [number, number, number][] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) {
    issues.push('placed');
    return [];
  }
  const seen = new Set<string>();
  const out: [number, number, number][] = [];
  let dropped = false;
  for (const c of v) {
    const ok = Array.isArray(c) && c.length === 3
      && count(c[0], GRID_X - 1) && count(c[1], GRID_Y - 1) && count(c[2], GRID_Z - 1);
    const key = ok ? `${c[0]},${c[1]},${c[2]}` : '';
    if (!ok || seen.has(key) || out.length >= MAX_PLACED) {
      dropped = true;
      continue;
    }
    seen.add(key);
    out.push([c[0], c[1], c[2]]);
  }
  if (dropped) issues.push('placed');
  return out;
}

function readNode(v: unknown, issues: Issue[]): NodeState {
  const d: NodeState = { height: 0, pending: 0, rejected: 0 };
  if (v === undefined) return d;
  if (!isRecord(v)) {
    issues.push('node');
    return d;
  }
  const sub: Issue[] = [];
  const n: NodeState = {
    height: field(v, 'height', (x): x is number => count(x, MAX_COUNT), 0, sub),
    pending: field(v, 'pending', (x): x is number => count(x, MAX_PENDING), 0, sub),
    rejected: field(v, 'rejected', (x): x is number => count(x, MAX_COUNT), 0, sub),
  };
  for (const k of sub) issues.push(`node.${k}`);
  return n;
}

function readFlags<K extends string, T>(v: unknown, name: string, keys: readonly K[], ok: (x: unknown) => x is T, d: Record<K, T>, issues: Issue[]): Record<K, T> {
  if (v === undefined) return d;
  if (!isRecord(v)) {
    issues.push(name);
    return d;
  }
  const out = { ...d };
  const sub: Issue[] = [];
  for (const k of keys) out[k] = field(v, k, ok, d[k], sub);
  for (const k of sub) issues.push(`${name}.${k}`);
  return out;
}

const isBool = (x: unknown): x is boolean => typeof x === 'boolean';
const isCount = (x: unknown): x is number => count(x, MAX_COUNT);

/**
 * Turns parsed JSON of format 1 into valid save data. Every field is type checked;
 * a bad field falls back to its default and is listed in issues, the rest is kept.
 */
export function validateSave(raw: Record<string, unknown>, fallbackLang: Lang): { data: SaveData; issues: Issue[] } {
  const issues: Issue[] = [];
  const d = defaultSave(fallbackLang);
  const data: SaveData = {
    fmt: SAVE_FORMAT,
    lang: field(raw, 'lang', (x): x is Lang => oneOf(x, ['en', 'et'] as const), d.lang, issues),
    settings: readSettings(raw['settings'], issues),
    coins: field(raw, 'coins', isCount, d.coins, issues),
    blocks: field(raw, 'blocks', isCount, d.blocks, issues),
    placed: readPlaced(raw['placed'], issues),
    items: readFlags(raw['items'], 'items', ['neonCap'] as const, isBool, d.items, issues),
    wins: readFlags(raw['wins'], 'wins', ['r1'] as const, isCount, d.wins, issues),
    best: readFlags(raw['best'], 'best', ['r1'] as const, isCount, d.best, issues),
    node: readNode(raw['node'], issues),
  };
  return { data, issues };
}

export type ParseResult =
  | { kind: 'empty' }
  | { kind: 'ok'; data: SaveData; issues: Issue[] }
  | { kind: 'unreadable'; reason: 'json' | 'shape' | 'newer' };

/** Parses stored text. Anything that cannot be understood is reported, never silently replaced. */
export function parseSave(text: string | null, fallbackLang: Lang): ParseResult {
  if (text === null) return { kind: 'empty' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'unreadable', reason: 'json' };
  }
  if (!isRecord(raw) || typeof raw['fmt'] !== 'number' || !Number.isInteger(raw['fmt']) || raw['fmt'] < 1) {
    return { kind: 'unreadable', reason: 'shape' };
  }
  if (raw['fmt'] > SAVE_FORMAT) return { kind: 'unreadable', reason: 'newer' };
  return { kind: 'ok', ...validateSave(raw, fallbackLang) };
}
