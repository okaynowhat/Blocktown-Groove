import N from './vendor/net.cjs';

/**
 * The cryptography of online play, taken from the 2D game's own module (src/net/vendor/net.cjs, an
 * exact copy of the 2D net.js): SHA-256 and BIP-340 Schnorr signatures over secp256k1, in plain
 * numbers with no BigInt. Nothing here is rewritten. VR adds four rules on top:
 *
 *  - A key comes only from crypto.getRandomValues. The 2D module falls back to timing and input
 *    noise when a browser has no secure random source; VR then has no key and online play stays off.
 *  - Every signature gets 32 fresh secure random bytes as its auxiliary data (never the fallback).
 *  - A received event is checked as a clean copy of its seven fields. Until the 2D game's
 *    1.0.0-rc.14, net.js's verifyEvent trusted an `_ok` field that could arrive in the event's JSON;
 *    that is fixed in 2D, and VR still never calls it and checks a clean copy itself.
 *  - The secret key is used only inside the signing worker (src/net/worker.ts), which is ended when
 *    online play goes off, another player is chosen or play ends. net.js keeps every key it has
 *    signed with in a module cache (keyCache), so the page's own copy of the module must never see
 *    one: on this side keys are only made and range-checked (isSecretKey does no curve maths).
 */
/** A signed Nostr event, as sent and received. */
export interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

/** An event before it is signed. */
export type UnsignedEvent = Omit<NostrEvent, 'id' | 'sig' | 'pubkey'>;

const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;

/** Secure random bytes, or null when the browser has no secure source (then nothing is signed). */
export function secureRandom(n: number): number[] | null {
  const c = typeof crypto !== 'undefined' ? crypto : null;
  if (!c || typeof c.getRandomValues !== 'function') return null;
  const a = new Uint8Array(n);
  c.getRandomValues(a);
  return Array.from(a);
}

/** The order of secp256k1: a secret key is a number from 1 to this minus one. */
const CURVE_N = 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141';

/**
 * Is this a usable secret key: 64 lowercase hex digits for a number from 1 to the curve order
 * minus one? A comparison of digits only, so the key never reaches net.js's key cache here.
 */
export function isSecretKey(sk: unknown): sk is string {
  return typeof sk === 'string' && HEX64.test(sk) && sk < CURVE_N && /[1-9a-f]/.test(sk);
}

/** A new secret key from crypto.getRandomValues, or null if there is no secure random source. */
export function newSecretKey(): string | null {
  for (let i = 0; i < 8; i++) {
    const b = secureRandom(32);
    if (!b) return null;
    const sk = N.toHex(b);
    if (isSecretKey(sk)) return sk;
  }
  return null;
}

/** The public key (uses net.js's key cache: only for the worker and the tests). */
export function publicKey(sk: string): string {
  return N.pubKey(sk);
}

/** The NIP-01 event id: the SHA-256 of the serialised event, as 32 bytes. */
function idBytes(pubkey: string, e: UnsignedEvent): number[] {
  return N.sha256(N.utf8(JSON.stringify([0, pubkey, e.created_at, e.kind, e.tags, e.content])));
}

/** Signs an event. Throws if there is no secure random source. */
export function signEvent(sk: string, e: UnsignedEvent): NostrEvent {
  const aux = secureRandom(32);
  if (!aux) throw new Error('no secure random source');
  const pubkey = N.pubKey(sk);
  const idb = idBytes(pubkey, e);
  return { id: N.toHex(idb), pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: N.toHex(N.schnorrSign(idb, sk, aux)) };
}

/** Signs with given auxiliary bytes (the BIP-340 test vectors and the parity tests only). */
export function signWithAux(msg: number[], sk: string, aux: number[]): number[] {
  return N.schnorrSign(msg, sk, aux);
}

export function schnorrVerify(msg: number[], pubHex: string, sig: number[]): boolean {
  return N.schnorrVerify(msg, pubHex, sig);
}

/**
 * True only if the id is the hash of exactly these fields and the signature over that id is valid
 * for the pubkey. Reads only the seven event fields (anything else on the object is ignored).
 */
export function verifyEvent(ev: NostrEvent): boolean {
  try {
    if (!HEX64.test(ev.id) || !HEX64.test(ev.pubkey) || !HEX128.test(ev.sig)) return false;
    const idb = idBytes(ev.pubkey, { created_at: ev.created_at, kind: ev.kind, tags: ev.tags, content: ev.content });
    if (N.toHex(idb) !== ev.id) return false;
    return N.schnorrVerify(idb, ev.pubkey, N.fromHex(ev.sig));
  } catch {
    return false;
  }
}

export const hex = { to: (b: number[]) => N.toHex(b), from: (h: string) => N.fromHex(h) };
export const sha256 = (b: number[]): number[] => N.sha256(b);
export const utf8 = (s: string): number[] => N.utf8(s);
