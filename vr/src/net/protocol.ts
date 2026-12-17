import type { NostrEvent } from './crypto';

/**
 * What VR online play shares with the 2D game (docs/ONLINE.md and docs/FORMATS.md): the same
 * namespace, event kind, tags and relays, so a VR player and a 2D player meet in the same rooms
 * and leaderboards. These numbers are read from play.html by test/online2d.mjs and compared.
 */
export const NS = 'btg1';
/** NIP-78 addressable application data: the only kind the game sends or reads. */
export const KIND = 30078;

/**
 * The public relays: exactly the 2D game's defaults (RELAY_DEF in play.html). The page's content
 * security policy (src/index.html, connect-src) names these hosts and nothing else;
 * test/unit/netPolicy.test.ts checks the two lists are the same.
 */
export const RELAYS: readonly string[] = ['wss://relay.primal.net', 'wss://relay.ditto.pub', 'wss://relay.coinos.io'];

/**
 * The relays to use. On this machine or a file page (development and tests) `?relay=` may name up
 * to four plain `ws://` relays on localhost; anywhere else the list is always RELAYS. The content
 * security policy blocks any other host either way.
 */
export function relaysFor(loc: { protocol: string; hostname: string; search: string }): readonly string[] {
  const local = loc.protocol === 'file:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1';
  const m = /[?&]relay=([^&]+)/.exec(loc.search);
  if (!local || !m?.[1]) return RELAYS;
  let parts: string[];
  try {
    parts = decodeURIComponent(m[1]).split(',');
  } catch {
    return RELAYS;
  }
  const out = parts.filter((u) => /^ws:\/\/(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$/.test(u)).slice(0, 4);
  return out.length ? out : RELAYS;
}

/** Limits on what is read from a relay (the 2D validShape, with VR's own tighter ones on top). */
export const LIMITS = {
  /** A relay frame longer than this is dropped before it is parsed (2D: 200,000); only build searches read frames this long. */
  frameChars: 100_000,
  /**
   * Rooms, leaderboards and anything that is not an event: frames longer than this are dropped
   * unparsed (a room state or a score is about 600 characters as a whole frame).
   */
  smallFrameChars: 2_500,
  /** Event content (2D validShape: 60,000). */
  contentChars: 60_000,
  /** Content of every message but a build (a score or a room state is about 150 characters). */
  smallContentChars: 1_000,
  tags: 40,
  tagItems: 6,
  tagChars: 200,
  /** Events a second taken from one relay (2D: 300); the rest are dropped. */
  perRelayPerSecond: 300,
  /** Events waiting to be looked at; when full, new ones are dropped (a flood never grows memory). */
  inboxQueue: 256,
  /** Events looked at per frame, and the time they may take (milliseconds). */
  perFrame: 24,
  frameBudgetMs: 1.5,
  /** Signatures waiting to be checked; when full, new ones are dropped. */
  verifyQueue: 48,
  /** Event ids remembered per subscription to drop repeats (2D: 4,000, then forgotten). */
  seenIds: 4_000,
  /** Messages kept waiting while no relay is open (2D: 20). */
  outQueue: 20,
} as const;

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;

/**
 * The 2D validShape (net.js), field by field, on a value straight from JSON.parse. Returns a clean
 * copy with only the seven event fields, or null. `nowS` is the device clock in seconds.
 */
export function cleanEvent(v: unknown, nowS: number): NostrEvent | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const e = v as Record<string, unknown>;
  const { id, pubkey, sig, content, kind, created_at: at, tags } = e;
  if (typeof id !== 'string' || !HEX64.test(id) || typeof pubkey !== 'string' || !HEX64.test(pubkey)) return null;
  if (typeof sig !== 'string' || !HEX128.test(sig) || typeof content !== 'string' || content.length > LIMITS.contentChars) return null;
  if (typeof kind !== 'number' || !Number.isInteger(kind) || typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at > nowS + 900) return null;
  if (!Array.isArray(tags) || tags.length > LIMITS.tags) return null;
  const copy: string[][] = [];
  for (const t of tags) {
    if (!Array.isArray(t) || t.length > LIMITS.tagItems) return null;
    const row: string[] = [];
    for (const s of t) {
      if (typeof s !== 'string' || s.length > LIMITS.tagChars) return null;
      row.push(s);
    }
    copy.push(row);
  }
  return { id, pubkey, sig, content, kind, created_at: at, tags: copy };
}

/** The value of the first tag with this name, or null. */
export function tagValue(e: NostrEvent, name: string): string | null {
  for (const t of e.tags) if (t[0] === name && typeof t[1] === 'string') return t[1];
  return null;
}

/** True when the event carries the `t` tag (the game's subscriptions ask relays for exactly one). */
export function hasTag(e: NostrEvent, name: string, value: string): boolean {
  return e.tags.some((t) => t[0] === name && t[1] === value);
}

export type Filter = { kinds: number[]; '#t': string[]; limit?: number; since?: number };
