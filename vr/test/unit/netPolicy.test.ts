/**
 * The network policy of online play and hostile input. The page may connect only to the game's
 * relays (its content security policy), nothing opens a socket unless online play is on for the
 * player being played (one gate, SocketGate), and everything a relay sends is treated as hostile:
 * shape, size, rate, repeats, signatures, ranges, floods.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { RelayClient, SocketGate, repeatKey } from '../../src/net/client';
import { isSecretKey, newSecretKey, signEvent, type NostrEvent } from '../../src/net/crypto';
import { CHARTS, decodeRoom, encodeRoom, footprint, maxScore, roomTag, type Cell, type ScoreMsg } from '../../src/net/messages';
import { LIMITS, RELAYS, cleanEvent, relaysFor } from '../../src/net/protocol';
import { Signer } from '../../src/net/signer';
import { Leaderboard, LB_KEYS, LB_WAITING } from '../../src/game/leaderboard';
import { KeyedChecks } from '../../src/net/checks';
import N from '../../src/net/vendor/net.cjs';
import { Room, ROOM_MAX } from '../../src/game/room';
import { visitCells, brokenTiles } from '../../src/game/visit';
import { DOWNTOWN } from '../../src/game/districts';
import { buildLayout } from '../../src/world/layout';
import { rebuildPlaced } from '../../src/world/blocks';

const src = fileURLToPath(new URL('../../src/', import.meta.url));

/** A WebSocket stand-in that records what is sent and lets the test answer. */
class FakeSocket {
  static made: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.made.push(this);
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  send(s: string): void {
    this.sent.push(s);
  }
  close(): void {
    this.closed = true;
    this.readyState = 3;
  }
  push(data: unknown): void {
    this.onmessage?.({ data });
  }
}

function setup(allowed = true, urls: readonly string[] = ['ws://127.0.0.1:1']) {
  FakeSocket.made = [];
  let on = allowed;
  const make = vi.fn((u: string) => new FakeSocket(u) as unknown as WebSocket);
  const gate = new SocketGate(() => on, () => urls, make);
  let now = Date.now();
  const client = new RelayClient(urls, gate, () => now);
  return { gate, client, make, setOn: (v: boolean) => { on = v; }, tick: (ms: number) => { now += ms; }, now: () => now };
}

const sk = newSecretKey()!;
const nowS = () => Math.floor(Date.now() / 1000);
const roomEv = (o: Record<string, unknown> = {}, key = sk, at = nowS()): NostrEvent => {
  const out = encodeRoom({ ni: 1, look: { skin: 1, hair: 1, hairc: 1, shirt: 1, pants: 1 } }, '12345', { h: 0, g: 0, st: 'lobby', c: 0, s: 0, m: 0, t: 0, e: 0, ec: 0, ...o } as never);
  return signEvent(key, { kind: out.kind, tags: out.tags, content: out.content, created_at: at });
};

describe('the content security policy', () => {
  const html = readFileSync(join(src, 'index.html'), 'utf8');
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
  const dir = (name: string) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `));

  it('lets the page connect to the game\'s relays over wss and nothing else', () => {
    expect(dir('connect-src')).toBe(`connect-src ${RELAYS.join(' ')}`);
    for (const r of RELAYS) expect(r).toMatch(/^wss:\/\/[a-z0-9.-]+$/);
  });

  it('still allows nothing else from anywhere: no other source, no fonts, no frames, no forms', () => {
    expect(dir('default-src')).toBe("default-src 'none'");
    expect(dir('script-src')).toBe("script-src 'self'");
    expect(dir('worker-src')).toBe("worker-src 'self'");
    expect(dir('img-src')).toBe("img-src 'self' data: blob:");
    expect(dir('form-action')).toBe("form-action 'none'");
    expect(csp).not.toMatch(/https?:|font-src|frame-src|\*/);
  });
});

describe('no other network call exists in the app', () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d, { withFileTypes: true })) {
      if (f.isDirectory()) walk(join(d, f.name));
      else if (f.name.endsWith('.ts')) files.push(join(d, f.name));
    }
  };
  walk(src);
  const code = files.map((f) => [f.slice(src.length), readFileSync(f, 'utf8')] as const);

  it('constructs a WebSocket in one place only: the gate in src/net/client.ts', () => {
    expect(code.filter(([, c]) => /new WebSocket\(/.test(c)).map(([f]) => f)).toEqual(['net/client.ts']);
  });

  it('has no fetch, XMLHttpRequest, beacon, event source, peer connection, web transport or remote script', () => {
    for (const [f, c] of code) {
      expect(c, f).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|EventSource|RTCPeerConnection|WebTransport|importScripts|navigator\.connection/);
    }
  });
});

describe('the gate: no socket unless online play is on', () => {
  it('with online play off, connecting constructs nothing', () => {
    const { client, make, gate } = setup(false);
    client.connect();
    client.publish(roomEv());
    client.sub('x', { kinds: [30078], '#t': ['t'] });
    expect(make).not.toHaveBeenCalled();
    expect(gate.opened).toBe(0);
    expect(FakeSocket.made).toHaveLength(0);
    client.close();
  });

  it('refuses an address that is not one of the game\'s relays, even with online play on', () => {
    const { gate, make } = setup(true);
    expect(() => gate.open('wss://example.com')).toThrow();
    expect(() => gate.open('ws://127.0.0.1:2')).toThrow();
    expect(make).not.toHaveBeenCalled();
  });

  it('with online play on, opens one socket per relay; switched off, close() shuts them all at once', () => {
    const urls = ['ws://127.0.0.1:1', 'ws://127.0.0.1:2', 'ws://127.0.0.1:3'];
    const { client, gate } = setup(true, urls);
    client.connect();
    expect(gate.opened).toBe(3);
    FakeSocket.made.forEach((s) => s.open());
    expect(client.openCount()).toBe(3);
    client.close();
    expect(FakeSocket.made.every((s) => s.closed)).toBe(true);
    expect(client.openCount()).toBe(0);
  });

  it('never retries after it was closed (no socket opens later)', () => {
    vi.useFakeTimers();
    try {
      const { client, gate } = setup(true);
      client.connect();
      FakeSocket.made[0]!.onclose?.();
      client.close();
      vi.advanceTimersByTime(60_000);
      expect(gate.opened).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a gate that turns off stops retries from opening anything', () => {
    vi.useFakeTimers();
    try {
      const s = setup(true);
      s.client.connect();
      s.setOn(false);
      FakeSocket.made[0]!.onclose?.();
      vi.advanceTimersByTime(120_000);
      expect(s.gate.opened).toBe(1);
      s.client.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the relays come from the shipped list, except ws:// on localhost in development and tests', () => {
    const at = (protocol: string, hostname: string, search: string) => relaysFor({ protocol, hostname, search });
    expect(at('https:', 'example.org', '?relay=ws://127.0.0.1:7777')).toBe(RELAYS);
    expect(at('https:', 'example.org', '?relay=wss://evil.example')).toBe(RELAYS);
    expect(at('http:', '127.0.0.1', '?relay=ws://127.0.0.1:7777')).toEqual(['ws://127.0.0.1:7777']);
    expect(at('http:', 'localhost', '?relay=wss://relay.example')).toBe(RELAYS);
    expect(at('file:', '', `?relay=${encodeURIComponent('ws://localhost:1,ws://localhost:2,ws://localhost:3,ws://localhost:4,ws://localhost:5')}`)).toHaveLength(4);
    expect(at('http:', 'localhost', '?relay=%E0%A4%A')).toBe(RELAYS);
  });
});

describe('what a relay sends is hostile', () => {
  const connected = () => {
    const s = setup(true);
    s.client.connect();
    const sock = FakeSocket.made[0]!;
    sock.open();
    s.client.sub('room', { kinds: [30078], '#t': [roomTag('12345').t] });
    return { ...s, sock };
  };
  const frame = (ev: unknown, sub = 'room') => JSON.stringify(['EVENT', sub, ev]);

  it('takes a good event into the queue once (a repeat is dropped)', () => {
    const { client, sock } = connected();
    const ev = roomEv();
    sock.push(frame(ev));
    sock.push(frame(ev));
    expect(client.take(10)).toHaveLength(1);
  });

  it.each([
    ['a frame over 100,000 characters', () => JSON.stringify(['EVENT', 'room', { ...roomEv(), content: 'x'.repeat(100_001) }])],
    ['content over 60,000 characters', () => frame({ ...roomEv(), content: 'x'.repeat(60_001) })],
    ['not JSON', () => '["EVENT","room",{'],
    ['binary data', () => new ArrayBuffer(8)],
    ['an unknown subscription', () => frame(roomEv(), 'other')],
    ['an id that is not 64 hex digits', () => frame({ ...roomEv(), id: 'Z'.repeat(64) })],
    ['a signature that is not 128 hex digits', () => frame({ ...roomEv(), sig: 'ab' })],
    ['a pubkey in capitals', () => frame({ ...roomEv(), pubkey: 'A'.repeat(64) })],
    ['a time far in the future', () => frame({ ...roomEv(), created_at: nowS() + 3600 })],
    ['a time that is not whole', () => frame({ ...roomEv(), created_at: 1.5 })],
    ['41 tags', () => frame({ ...roomEv(), tags: Array.from({ length: 41 }, () => ['t', 'x']) })],
    ['a tag of seven items', () => frame({ ...roomEv(), tags: [['t', '1', '2', '3', '4', '5', '6']] })],
    ['a tag item over 200 characters', () => frame({ ...roomEv(), tags: [['t', 'x'.repeat(201)]] })],
    ['a tag item that is a number', () => frame({ ...roomEv(), tags: [['t', 5]] })],
    ['tags as an object', () => frame({ ...roomEv(), tags: { length: 1 } })],
    ['content as an object', () => frame({ ...roomEv(), content: { v: 1 } })],
    ['an event that is a list', () => frame([1, 2, 3])],
  ])('drops %s before anything else looks at it', (_name, make) => {
    const { client, sock } = connected();
    sock.push(make());
    expect(client.take(10)).toHaveLength(0);
  });

  it('keeps only the seven event fields (an "_ok" or any other field is gone)', () => {
    const e = cleanEvent({ ...roomEv(), _ok: true, extra: '<b>' }, nowS())!;
    expect(Object.keys(e).sort()).toEqual(['content', 'created_at', 'id', 'kind', 'pubkey', 'sig', 'tags']);
  });

  it('a forged event that copies a real id cannot make the real one look like a repeat', () => {
    const { client, sock } = connected();
    const real = roomEv();
    const forged = { ...real, content: real.content.replace('"n":1', '"n":2') };
    expect(repeatKey(forged)).not.toBe(repeatKey(real));
    sock.push(frame(forged));
    sock.push(frame(real));
    expect(client.take(10)).toHaveLength(2);
  });

  it('a flood: at most 300 events a second from one relay, the queue never past 256, the rest dropped', () => {
    const { client, sock, tick } = connected();
    const ev = roomEv();
    for (let i = 0; i < 5000; i++) sock.push(frame({ ...ev, id: i.toString(16).padStart(64, '0') }));
    expect(client.waiting).toBe(LIMITS.inboxQueue);
    expect(client.dropped).toBe(5000 - LIMITS.inboxQueue);
    client.take(1000);
    tick(1001);
    for (let i = 0; i < 400; i++) sock.push(frame({ ...ev, id: (10000 + i).toString(16).padStart(64, '0') }));
    expect(client.waiting).toBe(LIMITS.inboxQueue);
    client.take(1000);
    tick(1001);
    for (let i = 0; i < 400; i++) sock.push(frame({ ...ev, id: (20000 + i).toString(16).padStart(64, '0') }));
    expect(client.take(1000).length).toBeLessThanOrEqual(LIMITS.perRelayPerSecond);
  });

  it('a flood of big frames: at most 2 MB a second is even parsed', () => {
    const { client, sock } = connected();
    const big = frame({ ...roomEv(), content: 'x'.repeat(59_000) });
    for (let i = 0; i < 100; i++) sock.push(big);
    expect(client.dropped).toBeGreaterThan(60);
  });

  it('pauses writing for 30 s on "rate-limited", and stops after five refusals', () => {
    const { client, sock, tick } = connected();
    sock.push(JSON.stringify(['OK', 'x', false, 'rate-limited: slow down']));
    const before = sock.sent.length;
    client.publish(roomEv());
    expect(sock.sent.length).toBe(before);
    tick(30_001);
    client.publish(roomEv());
    expect(sock.sent.length).toBe(before + 1);
    for (let i = 0; i < 5; i++) sock.push(JSON.stringify(['OK', 'x', false, 'blocked']));
    client.publish(roomEv());
    expect(sock.sent.length).toBe(before + 1);
  });

  it('keeps at most 20 messages while no relay is open', () => {
    const { client } = setup(true);
    client.connect();
    for (let i = 0; i < 30; i++) client.publish(roomEv({ s: 0, ec: i }));
    const sock = FakeSocket.made[0]!;
    sock.open();
    expect(sock.sent.filter((s) => s.startsWith('["EVENT"')).length).toBe(LIMITS.outQueue);
  });
});

describe('a room refuses what it must', () => {
  const msg = (o: Record<string, unknown>, key: string, at = 100) => decodeRoom(
    { id: 'e'.repeat(64), pubkey: key, created_at: at, kind: 30078, tags: [['t', roomTag('12345').t]], content: JSON.stringify({ v: 1, n: 2, l: [0, 0, 0, 0, 0], h: 0, g: 0, st: 'lobby', c: 0, s: 0, ...o }), sig: 'f'.repeat(128) },
    '12345',
  )!;
  const k = (i: number) => i.toString(16).padStart(64, '0');

  it('holds twelve others at most, and a thirteenth is not even checked', () => {
    const room = new Room('12345', true, 'mine');
    for (let i = 0; i < 20; i++) {
      const o = msg({}, k(i));
      if (room.wants(o)) room.apply(o, 0, true);
    }
    expect(room.members.size).toBe(ROOM_MAX);
    expect(room.wants(msg({}, k(99)))).toBe(false);
  });

  it('never takes its own messages back, nor an older state, and a replay changes nothing', () => {
    const room = new Room('12345', false, 'mine');
    expect(room.wants(msg({}, 'mine'))).toBe(false);
    room.apply(msg({ s: 0, e: 2, ec: 1 }, k(1), 200), 0, true);
    expect(room.wants(msg({ e: 3, ec: 2 }, k(1), 150))).toBe(false);
    expect(room.apply(msg({ e: 3, ec: 2 }, k(1), 150), 0, true)).toBeNull();
    expect(room.members.get(k(1))!.o.e).toBe(2);
  });

  it('a guest whose room page is closed never starts a song (it waits for the next start)', () => {
    const room = new Room('12345', false, 'mine');
    expect(room.apply(msg({ h: 1, g: 1, st: 'play' }, k(1)), 0, false)).toBeNull();
    expect(room.g).toBe(0);
    expect(room.apply(msg({ h: 1, g: 2, st: 'play' }, k(1), 101), 0, true)).toBe('start');
  });

  it('a host is warned of a second host and keeps the room', () => {
    const room = new Room('12345', true, 'mine');
    room.apply(msg({ h: 1 }, k(5)), 0, true);
    expect(room.twoHosts).toBe(true);
    expect(room.note).toBe('roomTwoHosts');
    expect(room.hostPk).toBe('mine');
  });

  it('scores sent are always within the song\'s range', () => {
    const room = new Room('12345', true, 'mine');
    room.setScore(1e9);
    expect(room.s).toBe(maxScore(CHARTS[0]!));
    room.finish(-5);
    expect(room.s).toBe(0);
  });

  it('sends at most every 2.5 s when something changed, and every 9 s anyway', () => {
    const room = new Room('12345', true, 'mine');
    expect(room.tick(10_000).send).toBe(true);
    room.emote(10_100);
    expect(room.tick(11_000).send).toBe(false);
    expect(room.tick(12_600).send).toBe(true);
    expect(room.tick(20_000).send).toBe(false);
    expect(room.tick(21_700).send).toBe(true);
  });
});

describe('a leaderboard shows only checked rows', () => {
  const score = (pk: string, s: number, at = 1): ScoreMsg => ({ n: 1, l: [0, 0, 0, 0, 0], p: 0, pk, at, s });
  let k = 0;
  const cand = (o: ScoreMsg, relay = 0) => {
    const id = (k++).toString(16).padStart(64, '0');
    return { item: o, ev: { id, pubkey: o.pk, created_at: o.at, kind: 30078, tags: [], content: String(k), sig: 'f'.repeat(128) }, relay, same: id };
  };
  const none = () => 0;

  it('holds checked scores only: a key whose only score failed is never stored, so forgeries cannot fill the 400 (M1 a)', () => {
    const lb = new Leaderboard('r1');
    const q = new KeyedChecks<ScoreMsg>(LB_WAITING);
    for (let i = 0; i < 1000; i++) {
      const o = score(`f${i}`, 999);
      if (lb.wants(o)) q.offer(o.pk, cand(o));
    }
    for (let round = 0; round < 50; round++) for (const c of q.next(100, none, none)) q.done(c.item.pk, c, false);
    expect(lb.size).toBe(0);
    const real = score('real', 10);
    expect(lb.wants(real)).toBe(true);
    lb.accept(real);
    expect(lb.rows()).toEqual([real]);
  });

  it('a forgery under a shown key never hides its row; only a newer good score replaces it', () => {
    const lb = new Leaderboard('r1');
    const real = score('a', 500, 10);
    lb.accept(real);
    expect(lb.wants(score('a', 1, 9))).toBe(false);
    expect(lb.wants(score('a', 1, 11))).toBe(true);
    expect(lb.rows()).toEqual([real]);
    const later = score('a', 700, 20);
    lb.accept(later);
    expect(lb.rows()).toEqual([later]);
    for (let i = 0; i < 500; i++) lb.accept(score(`k${i}`, i));
    expect(lb.size).toBe(LB_KEYS);
  });
});

describe('signature checks are fair and bounded (KeyedChecks)', () => {
  const ev = (pk: string, at: number, id: string): NostrEvent => ({ id: id.padStart(64, '0'), pubkey: pk, created_at: at, kind: 30078, tags: [], content: id, sig: 'f'.repeat(128) });
  const c = (pk: string, at: number, id: string, relay: number) => ({ item: id, ev: ev(pk, at, id), relay, same: id });
  const none = () => 0;

  it('one check at a time per key; the real event from an honest relay is checked next, whatever the other relay sends (M1 b, N3)', () => {
    const q = new KeyedChecks<string>(10);
    q.offer('host', c('host', 100, 'f1', 0));
    const [first] = q.next(5, none, none);
    expect(first!.item).toBe('f1');
    // While the forgery is checked: relay 1 delivers the real start, relay 0 floods newer forgeries.
    q.offer('host', c('host', 101, 'real', 1));
    for (let i = 0; i < 50; i++) q.offer('host', c('host', 200 + i, `f${i + 2}`, 0));
    expect(q.next(5, none, none)).toEqual([]);
    q.done('host', first!, false);
    const strikes = (r: number) => (r === 0 ? 1 : 0);
    const [second] = q.next(5, none, strikes);
    expect(second!.item).toBe('real');
  });

  it('checks keys in arrival order, not by what they claim (M1 c), with the ranked keys (host, members) first', () => {
    const q = new KeyedChecks<string>(10);
    q.offer('a', c('a', 1, 'a1', 0));
    q.offer('b', c('b', 1, 'b1', 0));
    q.offer('host', c('host', 1, 'h1', 0));
    expect(q.next(1, none, none)[0]!.item).toBe('a1');
    expect(q.next(1, (k) => (k === 'host' ? 2 : 0), none)[0]!.item).toBe('h1');
  });

  it('refuses new keys past its limit, an event it already passed, and forgets a dropped relay\'s events', () => {
    const q = new KeyedChecks<string>(2);
    expect(q.offer('a', c('a', 1, 'a1', 0))).toBe(true);
    expect(q.offer('b', c('b', 1, 'b1', 1))).toBe(true);
    expect(q.offer('x', c('x', 1, 'x1', 0))).toBe(false);
    const [a] = q.next(1, none, none);
    q.done('a', a!, true);
    expect(q.offer('a', c('a', 1, 'a1', 2))).toBe(false);
    q.dropRelay(1);
    expect(q.busy).toBe(0);
  });

  it('a check that could not start goes back in the queue', () => {
    const q = new KeyedChecks<string>(2);
    q.offer('a', c('a', 1, 'a1', 0));
    const [a] = q.next(1, none, none);
    q.done('a', a!, null);
    expect(q.next(1, none, none)[0]!.item).toBe('a1');
  });
});

describe('a relay that delivers forgeries is no longer read (N3)', () => {
  it('after three bad signatures it is closed for the session and not reopened; the last relay is never dropped', () => {
    vi.useFakeTimers();
    try {
      const { client, gate } = setup(true, ['ws://127.0.0.1:1', 'ws://127.0.0.1:2', 'ws://127.0.0.1:3']);
      client.connect();
      FakeSocket.made.forEach((x) => x.open());
      expect(client.strike(0)).toBe(false);
      expect(client.strike(0)).toBe(false);
      expect(client.strike(0)).toBe(true);
      expect(FakeSocket.made[0]!.closed).toBe(true);
      expect(client.openCount()).toBe(2);
      vi.advanceTimersByTime(120_000);
      expect(gate.opened).toBe(3);
      for (let i = 0; i < 3; i++) client.strike(1);
      expect(client.distrustedCount).toBe(2);
      for (let i = 0; i < 10; i++) expect(client.strike(2)).toBe(false);
      expect(client.openCount()).toBe(1);
      expect(client.strikes(2)).toBe(10);
      client.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it('what a dropped relay had queued is forgotten', () => {
    const { client } = setup(true, ['ws://127.0.0.1:1', 'ws://127.0.0.1:2']);
    client.connect();
    const [a, b] = FakeSocket.made;
    a!.open();
    b!.open();
    client.sub('room', { kinds: [30078], '#t': [roomTag('12345').t] });
    a!.push(JSON.stringify(['EVENT', 'room', roomEv()]));
    b!.push(JSON.stringify(['EVENT', 'room', roomEv()]));
    for (let i = 0; i < 3; i++) client.strike(0);
    const left = client.take(10);
    expect(left.map((x) => x.relay)).toEqual([1]);
  });

  it('the same event from a second relay is still taken (repeats are counted per relay)', () => {
    const { client } = setup(true, ['ws://127.0.0.1:1', 'ws://127.0.0.1:2']);
    client.connect();
    const [a, b] = FakeSocket.made;
    a!.open();
    b!.open();
    client.sub('room', { kinds: [30078], '#t': [roomTag('12345').t] });
    const e = roomEv();
    a!.push(JSON.stringify(['EVENT', 'room', e]));
    a!.push(JSON.stringify(['EVENT', 'room', e]));
    b!.push(JSON.stringify(['EVENT', 'room', e]));
    const got = client.take(10);
    expect(got.map((x) => x.relay)).toEqual([0, 1]);
    expect(got[0]!.same).toBe(got[1]!.same);
  });

  it('a search is not settled while a relay is still connecting (M2)', () => {
    const { client } = setup(true, ['ws://127.0.0.1:1', 'ws://127.0.0.1:2']);
    client.connect();
    const [a] = FakeSocket.made;
    a!.open();
    client.sub('q1', { kinds: [30078], '#t': ['x'] });
    a!.push(JSON.stringify(['EOSE', 'q1']));
    expect(client.ended('q1')).toBe(false);
    FakeSocket.made[1]!.readyState = 3;
    expect(client.ended('q1')).toBe(true);
    // A late answer to an earlier request never counts for the next one (each has its own id).
    client.sub('q2', { kinds: [30078], '#t': ['x'] });
    a!.push(JSON.stringify(['EOSE', 'q1']));
    expect(client.ended('q2')).toBe(false);
  });
});

describe('signature checks waiting are bounded', () => {
  it('past the limit a check is refused at once (its event is dropped), and clear() forgets the rest', async () => {
    const s = new Signer(false);
    const ev = roomEv();
    const answers: Promise<boolean | null>[] = [];
    for (let i = 0; i < LIMITS.verifyQueue + 5; i++) answers.push(s.verify(ev));
    expect(s.pending).toBe(LIMITS.verifyQueue);
    expect(await answers[LIMITS.verifyQueue]).toBeNull();
    s.pump();
    expect(await answers[0]).toBe(true);
    s.clear();
    expect(s.pending).toBe(0);
  });

  it('without a worker nothing is signed and no public key is worked out: the secret key stays out of this side\'s net.js (L3)', async () => {
    const spy = vi.spyOn(N, 'pubKey');
    const sign = vi.spyOn(N, 'schnorrSign');
    try {
      const s = new Signer(false);
      const signed = s.sign(sk, { kind: 30078, created_at: nowS(), tags: [], content: 'x' });
      const pk = s.pub(sk);
      s.pump();
      s.pump();
      expect(await signed).toBeNull();
      expect(await pk).toBeNull();
      expect(isSecretKey(sk)).toBe(true);
      expect(spy).not.toHaveBeenCalled();
      expect(sign).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      sign.mockRestore();
    }
  });

  it('only the worker uses the key: no other app file signs or works out a public key', () => {
    const files = ['app/onlineFeature.ts', 'net/signer.ts', 'net/client.ts', 'save/schema.ts', 'app/game.ts'];
    for (const f of files) expect(readFileSync(join(src, f), 'utf8'), f).not.toMatch(/\b(signEvent|publicKey|signWithAux|schnorrSign|pubKey)\b/);
    const worker = readFileSync(join(src, 'net/worker.ts'), 'utf8');
    expect(worker).toMatch(/signEvent/);
    expect(worker).toMatch(/publicKey/);
  });
});

describe('a visited build is loaded with strict limits', () => {
  const b = (o: Partial<{ m: [number, number][]; vb: Cell[] | null }>) => ({ n: 0, l: [0, 0, 0, 0, 0] as [number, number, number, number, number], p: 0, pk: 'a', at: 1, d: 0, k: '12345', m: [], vb: null, ...o });

  it('a VR build shows its own cells; a 2D build one layer of four cells per block tile', () => {
    expect(visitCells(b({ vb: [[1, 2, 3]], m: [[1501, 4]] }))).toEqual([[1, 2, 3]]);
    expect(visitCells(b({ m: [[61, 4], [62, 0], [63, 8], [64, 13]] }))).toEqual([[2, 0, 2], [3, 0, 2], [2, 0, 3], [3, 0, 3], [8, 0, 2], [9, 0, 2], [8, 0, 3], [9, 0, 3]]);
    expect(brokenTiles(b({ m: [[61, 4], [62, 0], [63, 8]] }))).toBe(2);
  });

  it('never more than 2,000 cells', () => {
    const m: [number, number][] = Array.from({ length: 600 }, (_, i) => [61 + (i % 50) + Math.floor(i / 50) * 60, 4]);
    expect(visitCells(b({ m }))).toHaveLength(2000);
  });

  it('the district\'s placement rules then drop cells inside buildings, on kept-clear tiles or floating', () => {
    const layout = buildLayout(DOWNTOWN, null);
    // Tile (30, 25) is a building; (30, 21) is the spawn; (30, 23) is road; a lone block up in the air.
    const cells: Cell[] = [[60, 0, 50], [60, 0, 42], [60, 0, 46], [61, 3, 46]];
    const { grid, dropped } = rebuildPlaced(layout, cells, layout.reserved);
    expect(grid.cells()).toEqual([[60, 0, 46]]);
    expect(dropped).toBe(3);
  });
});

describe('the room lists always show the player', () => {
  it('your own row takes the last place shown when you are further down, with its true place', async () => {
    const { withMe } = await import('../../src/app/onlinePanels');
    const rows = Array.from({ length: 13 }, (_, i) => ({ me: i === 12, n: 1, look: [0, 0, 0, 0, 0] as [number, number, number, number, number], st: 'play' as const, s: 1000 - i, host: false, g: 1, e: 0, medal: 0 }));
    const top = withMe(rows, 5);
    expect(top.map((r) => r.rank)).toEqual([1, 2, 3, 4, 13]);
    expect(top[4]!.me).toBe(true);
    expect(withMe(rows.slice(0, 3), 5).map((r) => r.rank)).toEqual([1, 2, 3]);
  });
});

describe('review fixes (0.8.0)', () => {
  const k = (i: number) => i.toString(16).padStart(64, '0');
  const msg = (o: Record<string, unknown>, key: string, at = 100) => decodeRoom(
    { id: 'e'.repeat(64), pubkey: key, created_at: at, kind: 30078, tags: [['t', roomTag('12345').t]], content: JSON.stringify({ v: 1, n: 2, l: [0, 0, 0, 0, 0], h: 0, g: 0, st: 'lobby', c: 0, s: 0, ...o }), sig: 'f'.repeat(128) },
    '12345',
  )!;

  it('H1: a guest dancing game 1 is never moved to the host\'s game 2, even with the room page open', () => {
    const room = new Room('12345', false, 'mine');
    expect(room.apply(msg({ h: 1, g: 1, st: 'play', c: 7 }, k(1), 100), 0, true)).toBe('start');
    room.play();
    room.setScore(300);
    // The reviewer's case: the pause menu turned to the room page while the song of game 1 plays.
    expect(room.apply(msg({ h: 1, g: 2, st: 'play', c: 3 }, k(1), 101), 0, true)).toBeNull();
    expect({ g: room.g, c: room.c, st: room.st, playedC: room.playedC }).toEqual({ g: 1, c: 7, st: 'play', playedC: 7 });
    expect(room.state().c).toBe(7);
    room.finish(300);
    expect(room.state()).toMatchObject({ g: 1, st: 'done', c: 7, s: 300 });
    // Finished, with the page open, it follows the next game.
    expect(room.apply(msg({ h: 1, g: 2, st: 'play', c: 3 }, k(1), 102), 0, true)).toBe('start');
  });

  it('H1 and L5: not viewing (in a battle, paused, or the headset off) starts nothing', () => {
    const room = new Room('12345', false, 'mine');
    expect(room.apply(msg({ h: 1, g: 1, st: 'play' }, k(1)), 0, false)).toBeNull();
    expect(room.g).toBe(0);
  });

  it('L6: the team goal uses the song that was danced, not the host\'s next choice', () => {
    const room = new Room('12345', false, 'mine');
    room.apply(msg({ h: 1, g: 1, st: 'play', c: 0, t: 1 }, k(1), 100), 0, true);
    room.play();
    room.finish(maxScore(CHARTS[0]!));
    room.apply(msg({ h: 1, g: 1, st: 'done', c: 0, s: maxScore(CHARTS[0]!), t: 1 }, k(1), 101), 1e12, true);
    // The host picks a long song for next time: its target must not count for game 1.
    room.apply(msg({ h: 1, g: 1, st: 'done', c: 39, s: maxScore(CHARTS[0]!), t: 1 }, k(1), 102), 1e12, true);
    expect(room.c).toBe(39);
    expect(room.team().target).toBe(2 * Math.round(0.62 * maxScore(CHARTS[0]!)));
    expect(room.tick(1e12).teamCoins).toBe(true);
  });

  it('M4: a room of one never pays the team goal, and a song the player has not opened pays nothing', () => {
    const solo = new Room('12345', true, 'mine');
    Object.assign(solo, { g: 1, t: 1 });
    solo.play();
    solo.finish(maxScore(CHARTS[0]!));
    expect(solo.tick(1e12).teamCoins).toBe(false);
    expect(solo.note).toBe('teamMiss');
    const shut = new Room('12345', true, 'mine');
    shut.pays = () => false;
    Object.assign(shut, { g: 1, t: 1 });
    shut.play();
    shut.finish(maxScore(CHARTS[0]!));
    const o = msg({ g: 1, st: 'done', c: 0, s: maxScore(CHARTS[0]!) }, k(2));
    shut.members.set(o.pk, { o, seen: 1e12, eAt: 0 });
    expect(shut.tick(1e12).teamCoins).toBe(false);
  });

  it('M4: a room song on a song not yet beaten gives no node block and no best score', async () => {
    const { applyBattleResult } = await import('../../src/game/progress');
    const { newProfile } = await import('../../src/save/schema');
    const p = newProfile();
    const r = CHARTS[5]!;
    expect(applyBattleResult(p, r, 'room', true, 5000, 'S')).toEqual({ coins: 0, item: null, newBest: false, nodeBlock: false });
    expect(p.node.pending).toBe(0);
    p.done[r.id] = true;
    expect(applyBattleResult(p, r, 'room', true, 5000, 'S').nodeBlock).toBe(true);
  });

  it('M2: a search is settled only when every open relay has sent what it had', () => {
    const { client } = setup(true, ['ws://127.0.0.1:1', 'ws://127.0.0.1:2']);
    client.connect();
    const [a, b] = FakeSocket.made;
    a!.open();
    b!.open();
    client.sub('q', { kinds: [30078], '#t': ['x'] });
    a!.push(JSON.stringify(['EOSE', 'q']));
    expect(client.ended('q')).toBe(false);
    b!.push(JSON.stringify(['EOSE', 'q']));
    expect(client.ended('q')).toBe(true);
  });

  it('M3: an oversized room or leaderboard frame is dropped before any JSON parse; only a build search reads long frames', () => {
    const { client } = setup(true);
    client.connect();
    const sock = FakeSocket.made[0]!;
    sock.open();
    client.sub('room', { kinds: [30078], '#t': ['x'] });
    client.sub('q', { kinds: [30078], '#t': ['y'] }, LIMITS.frameChars);
    const parse = vi.spyOn(JSON, 'parse');
    try {
      const big = JSON.stringify(['EVENT', 'room', { ...roomEv(), content: 'x'.repeat(3000) }]);
      expect(big.length).toBeGreaterThan(LIMITS.smallFrameChars);
      sock.push(big);
      sock.push(`[ "EVENT" , "room" , ${'x'.repeat(5000)}`);
      sock.push(`["NOTICE","${'x'.repeat(5000)}"]`);
      expect(parse).not.toHaveBeenCalled();
      expect(client.parsed).toBe(0);
      sock.push(JSON.stringify(['EVENT', 'q', { ...roomEv(), content: 'x'.repeat(3000) }]));
      expect(parse).toHaveBeenCalledTimes(1);
    } finally {
      parse.mockRestore();
    }
  });

  it('M3: a frame whose head names one subscription and body another is dropped', () => {
    const { client } = setup(true);
    client.connect();
    const sock = FakeSocket.made[0]!;
    sock.open();
    client.sub('room', { kinds: [30078], '#t': ['x'] });
    client.sub('q', { kinds: [30078], '#t': ['y'] }, LIMITS.frameChars);
    // The head cannot be read (an escaped name), so the small limit applies and the parsed name must match: dropped.
    sock.push(`["EVENT","r\\u006fom",${JSON.stringify(roomEv())}]`);
    expect(client.take(5)).toHaveLength(0);
    sock.push(`["EVENT","room",${JSON.stringify(roomEv())}]`);
    expect(client.take(5)).toHaveLength(1);
  });

  it('M3: small subscriptions get at most 300 kB a second from one relay', () => {
    const { client } = setup(true);
    client.connect();
    const sock = FakeSocket.made[0]!;
    sock.open();
    client.sub('room', { kinds: [30078], '#t': [roomTag('12345').t] });
    const ev = roomEv();
    for (let i = 0; i < 1000; i++) sock.push(JSON.stringify(['EVENT', 'room', { ...ev, id: i.toString(16).padStart(64, '0') }]));
    expect(client.parsed).toBeLessThan(1000);
    expect(client.parsed * JSON.stringify(['EVENT', 'room', ev]).length).toBeLessThanOrEqual(310_000);
  });

  it('L4: a build entirely at the map\'s edge has no 2D footprint (so it is not shared)', () => {
    expect(footprint([[0, 0, 0], [1, 0, 1], [119, 0, 87]])).toEqual([]);
  });
});

describe('L7: the network scan covers every source file, the vendored module included', () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d, { withFileTypes: true })) {
      if (f.isDirectory()) walk(join(d, f.name));
      else if (/\.(ts|cjs|js|mjs)$/.test(f.name)) files.push(join(d, f.name));
    }
  };
  walk(src);
  const rel = (f: string) => f.slice(src.length);
  const NET = /\bfetch\(|XMLHttpRequest|sendBeacon|EventSource|RTCPeerConnection|WebTransport|importScripts|new WebSocket\(|\.WebSocket\b|new this\.WS\(/;
  /** Lines allowed to name a network API, each for a stated reason. */
  const ALLOW: Record<string, RegExp[]> = {
    // The gate's own constructor (the only socket the app opens).
    'net/client.ts': [/\(url\) => new WebSocket\(url\)/],
    // The 2D client inside the vendored copy of net.js: never imported or called by VR (checked below).
    'net/vendor/net.cjs': [/this\.WS=WS\|\|root\.WebSocket/, /ws=new this\.WS\(s\.url\)/],
  };

  it('finds the vendored module and the worker', () => {
    expect(files.map(rel)).toEqual(expect.arrayContaining(['net/vendor/net.cjs', 'net/worker.ts', 'net/crypto.ts']));
  });

  it.each(files.map((f) => [rel(f), f] as const))('%s names no network API outside the allow list', (name, f) => {
    const bad = readFileSync(f, 'utf8').split('\n').filter((l) => NET.test(l) && !(ALLOW[name] ?? []).some((re) => re.test(l)));
    expect(bad).toEqual([]);
  });

  it('the vendored net.js is imported only by crypto.ts, which uses only its hashing and signature functions, never its Client', () => {
    const importers = files.filter((f) => /vendor\/net\.cjs/.test(readFileSync(f, 'utf8'))).map(rel);
    expect(importers).toEqual(['net/crypto.ts']);
    const crypto = readFileSync(join(src, 'net/crypto.ts'), 'utf8');
    const used = new Set([...crypto.matchAll(/\bN\.(\w+)/g)].map((m) => m[1]));
    expect([...used].sort()).toEqual(['fromHex', 'pubKey', 'schnorrSign', 'schnorrVerify', 'sha256', 'toHex', 'utf8']);
    for (const f of files) {
      if (rel(f) === 'net/vendor/net.cjs') continue;
      expect(readFileSync(f, 'utf8'), rel(f)).not.toMatch(/\bN\.Client\b|\bN\.makeEvent\b|\bBTGNet\b/);
    }
  });

  it('the worker and everything it imports name no network API (the vendored Client is never called there)', () => {
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const code = readFileSync(file, 'utf8');
      for (const m of code.matchAll(/from '(\.[^']+)'/g)) {
        const target = join(file, '..', m[1]!);
        visit(/\.cjs$/.test(target) ? target : `${target}.ts`);
      }
    };
    visit(join(src, 'net/worker.ts'));
    const names = [...seen].map(rel).sort();
    expect(names).toEqual(['net/crypto.ts', 'net/protocol.ts', 'net/signer.ts', 'net/vendor/net.cjs', 'net/worker.ts']);
    for (const f of seen) {
      const bad = readFileSync(f, 'utf8').split('\n').filter((l) => NET.test(l) && !(ALLOW[rel(f)] ?? []).some((re) => re.test(l)));
      expect(bad, rel(f)).toEqual([]);
    }
    expect(readFileSync(join(src, 'net/worker.ts'), 'utf8')).not.toMatch(/Client/);
  });
});

describe('second review fixes (0.8.0)', () => {
  const byMax = [...CHARTS.keys()].sort((a, b) => maxScore(CHARTS[a]!) - maxScore(CHARTS[b]!));
  const short = byMax[0]!;
  const long = byMax[byMax.length - 1]!;
  const send = (room: Room) => {
    const out = encodeRoom({ ni: 1, look: { skin: 1, hair: 1, hairc: 1, shirt: 1, pants: 1 } }, '12345', room.state());
    return decodeRoom({ id: 'e'.repeat(64), pubkey: 'b'.repeat(64), created_at: 1, kind: 30078, tags: out.tags, content: out.content, sig: 'f'.repeat(128) }, '12345');
  };

  it('N1: after a long song the host picks a shorter one: the done state still names the song danced, so its score stays valid', () => {
    expect(maxScore(CHARTS[long]!)).toBeGreaterThan(maxScore(CHARTS[short]!));
    const host = new Room('12345', true, 'mine');
    host.c = long;
    host.hostStart();
    host.finish(maxScore(CHARTS[long]!));
    host.hostSong(1);
    host.c = short;
    const seen = send(host);
    expect(seen).not.toBeNull();
    expect(seen).toMatchObject({ st: 'done', c: long, s: maxScore(CHARTS[long]!) });
    // The next song is announced with the start of the next game.
    host.hostStart();
    expect(send(host)).toMatchObject({ st: 'play', c: short, s: 0, g: 2 });
  });

  it('N1: a guest\'s done state names the song it danced too, whatever the host picks next', () => {
    const guest = new Room('12345', false, 'mine');
    const hostMsg = (o: Record<string, unknown>, at: number) => decodeRoom(
      { id: 'e'.repeat(64), pubkey: 'h'.repeat(64).replace(/h/g, 'a'), created_at: at, kind: 30078, tags: [['t', roomTag('12345').t]], content: JSON.stringify({ v: 1, n: 2, l: [0, 0, 0, 0, 0], h: 1, g: 0, st: 'lobby', c: 0, s: 0, ...o }), sig: 'f'.repeat(128) },
      '12345',
    )!;
    expect(guest.apply(hostMsg({ g: 1, st: 'play', c: long }, 1), 0, true)).toBe('start');
    guest.play();
    guest.finish(maxScore(CHARTS[long]!));
    guest.apply(hostMsg({ g: 1, st: 'lobby', c: short }, 2), 0, true);
    expect(guest.c).toBe(short);
    expect(send(guest)).toMatchObject({ st: 'done', c: long, s: maxScore(CHARTS[long]!) });
  });

  it('M4: at most five team payouts a player and day, and setting the clock back does not reset the count', async () => {
    const { TEAM_DAILY, teamPaid, teamPayLeft } = await import('../../src/game/room');
    const pay = { day: -1, n: 0 };
    const fun = { maxDay: -1 };
    let paid = 0;
    for (let i = 0; i < 9; i++) if (teamPayLeft(pay, fun, 20000)) {
      teamPaid(pay);
      paid++;
    }
    expect(paid).toBe(TEAM_DAILY);
    expect(teamPayLeft(pay, fun, 19999)).toBe(false);
    expect(teamPayLeft(pay, fun, 20001)).toBe(true);
  });
});
