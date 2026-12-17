/**
 * The cryptography of online play: the 2D game's own net.js (kept as an exact copy), checked with
 * the official BIP-340 vectors and with tampered events, and the VR rules on top of it (keys only
 * from crypto.getRandomValues, fresh auxiliary bytes, events checked as clean copies).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import N from '../../src/net/vendor/net.cjs';
import { hex, isSecretKey, newSecretKey, publicKey, schnorrVerify, sha256, signEvent, signWithAux, utf8, verifyEvent, type NostrEvent } from '../../src/net/crypto';
import { isStoredKey } from '../../src/save/schema';
import vectors from '../fixtures/bip340-vectors.json';

const twoD = fileURLToPath(new URL('../../../net.js', import.meta.url));
const vendored = fileURLToPath(new URL('../../src/net/vendor/net.cjs', import.meta.url));

describe('the 2D net.js, kept as an exact copy', () => {
  it.runIf(existsSync(twoD))('src/net/vendor/net.cjs is byte for byte the 2D game\'s net.js', () => {
    expect(readFileSync(vendored, 'utf8')).toBe(readFileSync(twoD, 'utf8'));
  });

  it('SHA-256 agrees with Node for ASCII, Estonian letters, a note emoji and a long text', () => {
    for (const s of ['', 'abc', 'õäöü 🎵', 'x'.repeat(1000)]) {
      expect(hex.to(sha256(utf8(s)))).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
  });
});

describe('BIP-340 test vectors', () => {
  const rows = vectors.vectors;
  // Vectors 15 to 18 sign messages that are not 32 bytes long; neither game ever signs those.
  const sized = rows.filter((r) => r.msg.length === 64);

  it('has the vectors (19, of which 15 have 32-byte messages)', () => {
    expect(rows).toHaveLength(19);
    expect(sized).toHaveLength(15);
  });

  it.each(sized.filter((r) => r.sk).map((r) => [r.index, r] as const))('signing vector %i: the public key and signature', (_i, r) => {
    expect(publicKey(r.sk.toLowerCase()).toUpperCase()).toBe(r.pk);
    expect(hex.to(signWithAux(hex.from(r.msg.toLowerCase()), r.sk.toLowerCase(), hex.from(r.aux.toLowerCase()))).toUpperCase()).toBe(r.sig);
  });

  it.each(sized.map((r) => [r.index, r.ok, r] as const))('verification vector %i is %s', (_i, ok, r) => {
    expect(schnorrVerify(hex.from(r.msg.toLowerCase()), r.pk.toLowerCase(), hex.from(r.sig.toLowerCase()))).toBe(ok);
  });
});

describe('signed events', () => {
  const sk = 'b7e151628aed2a6abf7158809cf4f3c762e7160f38b4da56a784d9045190cfef';
  // Now, because the 2D validShape refuses an event more than 15 minutes in the future.
  const ev = signEvent(sk, { kind: 30078, created_at: Math.floor(Date.now() / 1000), tags: [['d', 'btg1:s:r1'], ['t', 'btg1-s-r1']], content: '{"v":1,"n":3,"l":[1,2,3,4,5],"p":0,"s":10}' });

  it('a VR event passes the 2D game\'s own check, and a 2D event passes VR\'s', () => {
    expect(verifyEvent(ev)).toBe(true);
    expect(N.verifyEvent({ ...ev })).toBe(true);
    const twoDEvent = N.makeEvent(sk, 30078, [['d', 'x'], ['t', 'y']], '{"v":1}');
    expect(verifyEvent(twoDEvent)).toBe(true);
  });

  it('the id is the SHA-256 of the NIP-01 serialisation (checked with Node)', () => {
    const id = createHash('sha256').update(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]), 'utf8').digest('hex');
    expect(ev.id).toBe(id);
  });

  const flip = (s: string, i: number) => s.slice(0, i) + (s[i] === '0' ? '1' : '0') + s.slice(i + 1);
  const tampered: [string, NostrEvent][] = [
    ['one digit of the id', { ...ev, id: flip(ev.id, 5) }],
    ['one digit of the signature', { ...ev, sig: flip(ev.sig, 70) }],
    ['the content', { ...ev, content: ev.content.replace('"s":10', '"s":99') }],
    ['the time', { ...ev, created_at: ev.created_at + 1 }],
    ['the kind', { ...ev, kind: 1 }],
    ['a tag', { ...ev, tags: [['d', 'btg1:s:r2'], ['t', 'btg1-s-r1']] }],
    ['another key', { ...ev, pubkey: publicKey('0000000000000000000000000000000000000000000000000000000000000003') }],
    ['a signature from another key over the same id', { ...ev, sig: signEvent('0000000000000000000000000000000000000000000000000000000000000003', ev).sig }],
    ['an uppercase id', { ...ev, id: ev.id.toUpperCase() }],
    ['a short signature', { ...ev, sig: ev.sig.slice(0, 120) }],
  ];

  it.each(tampered)('fails when %s is changed', (_name, bad) => {
    expect(verifyEvent(bad)).toBe(false);
  });

  it('ignores an "_ok": true field (the 2D verifyEvent trusted it before 1.0.0-rc.14; VR never reads it)', () => {
    const forged = { ...ev, content: ev.content.replace('"s":10', '"s":99'), _ok: true } as NostrEvent & { _ok: boolean };
    expect(verifyEvent(forged)).toBe(false);
    // The 2D check no longer trusts a cached answer that arrived with the message either.
    expect(N.verifyEvent({ ...forged })).toBe(false);
  });

  it('never throws on rubbish', () => {
    for (const v of [{}, { id: 5 }, { ...ev, tags: 'x' }, { ...ev, content: null }]) expect(verifyEvent(v as unknown as NostrEvent)).toBe(false);
  });
});

describe('keys', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('come from crypto.getRandomValues, 32 bytes, as 64 lowercase hex digits', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    const sk = newSecretKey();
    expect(spy).toHaveBeenCalled();
    expect(sk).toMatch(/^[0-9a-f]{64}$/);
    expect(isSecretKey(sk)).toBe(true);
    expect(isStoredKey(sk)).toBe(true);
  });

  it('are not made at all without a secure random source (no weak fallback, unlike the 2D module)', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newSecretKey()).toBeNull();
    expect(() => signEvent('b7e151628aed2a6abf7158809cf4f3c762e7160f38b4da56a784d9045190cfef', { kind: 1, created_at: 1, tags: [], content: '' })).toThrow();
  });

  it('must be from 1 to the curve order minus one', () => {
    const n = 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141';
    const n1 = 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140';
    expect(isSecretKey('0'.repeat(64))).toBe(false);
    expect(isSecretKey(n)).toBe(false);
    expect(isSecretKey(n1)).toBe(true);
    expect(isStoredKey('0'.repeat(64))).toBe(false);
    expect(isStoredKey(n)).toBe(false);
    expect(isStoredKey(n1)).toBe(true);
    expect(isStoredKey('F'.repeat(64))).toBe(false);
    expect(isStoredKey('ab')).toBe(false);
  });

  it('two signatures of the same event differ (fresh auxiliary bytes) and both check', () => {
    const sk = newSecretKey()!;
    const e = { kind: 30078, created_at: 1_800_000_000, tags: [], content: 'x' };
    const a = signEvent(sk, e);
    const b = signEvent(sk, e);
    expect(a.id).toBe(b.id);
    expect(a.sig).not.toBe(b.sig);
    expect(verifyEvent(a) && verifyEvent(b)).toBe(true);
  });
});
