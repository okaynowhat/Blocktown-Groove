/**
 * Online messages: VR encodes and decodes exactly as the 2D game does. Every case in
 * test/onlineScenarios.mjs was run through the 2D game's own code (pubTags, parseMsg, validBuild,
 * roomEnter, roomTick, roomList) and stored in test/fixtures/online-parity.json; here the same cases
 * run through VR's code and must agree. With play.html present, the stored outcomes are checked
 * against it too (node scripts/make-online-fixture.mjs regenerates them).
 */
import { describe, expect, it } from 'vitest';
import {
  CHARTS, decodeBuild, decodeRoom, decodeScore, encodeBuild, encodeRoom, encodeScore, footprint, maxScore, newCode, parseBase, roomTag,
} from '../../src/net/messages';
import { KIND, LIMITS, NS, RELAYS } from '../../src/net/protocol';
import { Room, RESEND_MS, CHANGE_MS, MEMBER_GONE_MS, ROOM_MAX, TEAM_COINS, TEAM_SHARE } from '../../src/game/room';
import { rivalById, type RivalId } from '../../src/game/rivals';
import type { NostrEvent } from '../../src/net/crypto';
import { hasPlay, online2d } from '../parity2d.mjs';
import {
  BUILD_CASES, MEDAL_CASES, PARSE_CASES, ROOM_STATES, ROOM_STEPS, SCORES, SCORE_DECODE_CASES, SENDERS, T0, TEAM_CASES, keyHex, run2dOnline,
  type Online2dRun,
} from '../onlineScenarios.mjs';
import stored from '../fixtures/online-parity.json';

const fx = stored as unknown as Online2dRun;
const ev = (content: string, tags: string[][], pubkey = 'a'.repeat(64), at = T0): NostrEvent => ({ id: 'e'.repeat(64), pubkey, created_at: at, kind: KIND, tags, content, sig: 'f'.repeat(128) });
const base = { v: 1, n: 3, l: [1, 2, 3, 4, 5], p: 0 };

describe('the stored 2D outcomes', () => {
  it.runIf(hasPlay)('still equal what play.html does now', () => {
    const live = run2dOnline(online2d());
    expect(JSON.parse(JSON.stringify(live))).toEqual(JSON.parse(JSON.stringify({ ...fx, source: undefined })));
  });

  it('name the same namespace, kind, relays, limits and rates as VR', () => {
    expect(fx.consts.NS).toBe(NS);
    expect(fx.consts.KIND).toBe(KIND);
    expect(fx.consts.RELAY_DEF).toEqual([...RELAYS]);
    expect(fx.consts.ROOM_MAX).toBe(ROOM_MAX);
    expect(fx.consts.EMOTES).toBe(6);
    expect(fx.consts.TEAM_SHARE).toBe(TEAM_SHARE);
    expect(fx.consts.TEAM_COINS).toBe(TEAM_COINS);
    expect(fx.consts.RESEND).toEqual([RESEND_MS, CHANGE_MS]);
    expect(fx.consts.GONE).toBe(MEMBER_GONE_MS);
  });

  it('list the songs in the same order as VR, with the same best possible score each', () => {
    expect(fx.charts).toEqual(CHARTS.map((r) => r.id));
    for (const r of CHARTS) expect(maxScore(r), r.id).toBe(fx.maxScores[r.id]);
  });
});

describe('every message VR sends is the 2D message, character for character', () => {
  it.each(SENDERS.map((s, i) => [i, s] as const))('sender %i: scores and room states', (i, sender) => {
    const sent = fx.encode[i]!.sent;
    const mine = [
      ...SCORES.map(([id, s]) => encodeScore(sender, rivalById(id as RivalId), s)),
      ...ROOM_STATES.map((r) => encodeRoom(sender, '54321', r)),
    ];
    expect(mine.map((m) => ({ tags: m.tags, content: m.content }))).toEqual(sent);
    for (const m of mine) expect(m.kind).toBe(KIND);
  });

  it('a VR build carries the 2D footprint, which the 2D game accepts, and the 3D cells it ignores', () => {
    const cells: [number, number, number][] = [[60, 0, 46], [61, 0, 46], [60, 1, 46], [62, 0, 47], [0, 0, 0], [119, 7, 87]];
    const out = encodeBuild(SENDERS[0]!, '12345', 0, cells);
    const o = JSON.parse(out.content) as Record<string, unknown>;
    expect(Object.keys(o)).toEqual(['v', 'n', 'l', 'p', 'd', 'm', 'k', 'vb']);
    // Cells at the map's edge have no 2D tile inside the edge: they are left out of the footprint only.
    expect(o['m']).toEqual([[23 * 60 + 30, 4], [23 * 60 + 31, 4]]);
    expect(o['vb']).toEqual(cells);
    expect(out.tags).toEqual([['d', 'btg1:b:12345'], ['t', 'btg1-b-12345']]);
    expect(decodeBuild(ev(out.content, out.tags), '12345')).not.toBeNull();
    if (hasPlay) {
      const s = online2d().make();
      const parsed = s.api.parseMsg!(ev(out.content, out.tags));
      expect(s.api.validBuild!(parsed)).toBe(true);
    }
  });

  it('a footprint never holds more than 600 tiles, and only tiles inside the edge', () => {
    const many: [number, number, number][] = [];
    for (let x = 0; x < 120; x++) for (let z = 0; z < 88; z += 2) many.push([x, 0, z]);
    const m = footprint(many);
    expect(m.length).toBe(600);
    for (const [i] of m) {
      const x = i % 60;
      const y = Math.floor(i / 60);
      expect(x >= 1 && y >= 1 && x <= 58 && y <= 42).toBe(true);
    }
  });
});

describe('decoding agrees with the 2D game, case by case', () => {
  it.each(PARSE_CASES.map(([name, content], i) => [name, content, i] as const))('message: %s', (_name, content, i) => {
    const want = fx.parse[i]!;
    const got = parseBase(ev(content, []), LIMITS.smallContentChars);
    expect(got !== null).toBe(want.ok);
    if (got && want.ok) {
      expect(got.n).toBe(want.n);
      expect(got.l).toEqual(want.l);
      if (want.p !== null) expect(got.p).toBe(want.p);
    }
  });

  it.each(SCORE_DECODE_CASES.map(([id, s], i) => [`${id} ${String(s)}`, id, i] as const))('leaderboard score: %s', (_n, id, i) => {
    const want = fx.scoreDecode[i]!;
    const r = rivalById(id as RivalId);
    const got = decodeScore(ev(JSON.stringify({ ...base, s: want.s }), [['d', `btg1:s:${id}`], ['t', `btg1-s-${id}`]]), r);
    expect(got !== null).toBe(want.ok);
  });

  it.each(BUILD_CASES.map(([name, extra], i) => [name, extra, i] as const))('build: %s', (_name, extra, i) => {
    const got = decodeBuild(ev(JSON.stringify({ ...base, ...extra }), [['d', 'btg1:b:12345'], ['t', 'btg1-b-12345']]), '12345');
    expect(got !== null).toBe(fx.build[i]!.ok);
  });

  it('VR is stricter in three ways, on purpose: the right tags, a code that matches, and VR\'s own cells checked', () => {
    const c = JSON.stringify({ ...base, d: 0, m: [[1501, 4]], k: '12345' });
    expect(decodeBuild(ev(c, [['d', 'btg1:b:12345'], ['t', 'btg1-b-99999']]), '12345')).toBeNull();
    expect(decodeBuild(ev(c, [['d', 'btg1:b:99999'], ['t', 'btg1-b-12345']]), '12345')).toBeNull();
    expect(decodeBuild(ev(c, [['d', 'btg1:b:54321'], ['t', 'btg1-b-54321']]), '54321')).toBeNull();
    const vb = (cells: unknown) => decodeBuild(ev(JSON.stringify({ ...base, d: 0, m: [[1501, 4]], vb: cells }), [['d', 'btg1:b:12345'], ['t', 'btg1-b-12345']]), '12345');
    expect(vb([[1, 2, 3]])?.vb).toEqual([[1, 2, 3]]);
    expect(vb([[120, 0, 0]])).toBeNull();
    expect(vb([[0, 8, 0]])).toBeNull();
    expect(vb([[0, 0, 88]])).toBeNull();
    expect(vb([[0, 0, 0], [0, 0, 0]])).toBeNull();
    expect(vb([[0.5, 0, 0]])).toBeNull();
    expect(vb(Array.from({ length: 2001 }, (_, i) => [i % 120, 0, Math.floor(i / 120)]))).toBeNull();
    expect(vb({ length: 1, 0: [1, 1, 1] })).toBeNull();
  });
});

describe('a dance room, step by step, as the 2D guest sees it', () => {
  it('follows the host, refuses what the 2D game refuses, warns of two hosts and holds twelve', () => {
    const room = new Room('54321', false, 'mine');
    const keyOf = new Map<string, string>();
    let starts = 0;
    ROOM_STEPS.forEach(([desc, k, sec, fields], i) => {
      const pk = keyHex(k);
      keyOf.set(pk, k);
      const o = decodeRoom(ev(JSON.stringify({ ...base, ...fields }), [['d', roomTag('54321').d], ['t', roomTag('54321').t]], pk, T0 + sec), '54321');
      if (o && room.wants(o) && room.apply(o, (T0 + sec) * 1000, true) === 'start') {
        room.play();
        starts++;
      }
      const want = fx.room[i]!;
      const got = { desc, members: room.members.size, host: keyOf.get(room.hostPk) ?? '', twoHosts: room.twoHosts, g: room.g, c: room.c, m: room.m, t: room.t, st: room.st, starts };
      expect(got, desc).toEqual(want);
    });
  });

  it.each(TEAM_CASES.map(([desc, mine, others], i) => [desc, mine, others, i] as const))('team goal: %s', (_d, mine, others, i) => {
    const room = new Room('54321', true, 'mine');
    const max = maxScore(CHARTS[0]!);
    const v = (x: number | 'max') => (x === 'max' ? max : x);
    Object.assign(room, { g: 1, st: 'done', s: v(mine), t: 1, c: 0, lastSend: 1e15 });
    others.forEach(([st, sc], k) => {
      const o = decodeRoom(ev(JSON.stringify({ ...base, n: 1, g: 1, st, s: v(sc), c: 0 }), [['t', roomTag('54321').t]], keyHex(`k${k}`), T0), '54321')!;
      room.members.set(o.pk, { o, seen: 1e15, eAt: 0 });
    });
    const r = room.tick(1e15);
    const want = fx.team[i]!;
    expect({ coins: r.teamCoins ? TEAM_COINS : 0, note: room.note, paid: room.paidG }).toEqual({ coins: want.coins, note: want.note, paid: want.paid });
  });

  it.each(MEDAL_CASES.map(([desc, mine, others], i) => [desc, mine, others, i] as const))('scores and medals: %s', (_d, mine, others, i) => {
    const room = new Room('54321', true, 'mine');
    Object.assign(room, { g: 1, st: mine[0], s: mine[1] });
    others.forEach(([st, sc, g], k) => {
      const o = decodeRoom(ev(JSON.stringify({ ...base, n: k + 1, g, st, s: sc, c: 0 }), [['t', roomTag('54321').t]], keyHex(`k${k}`), T0), '54321')!;
      room.members.set(o.pk, { o, seen: 0, eAt: 0 });
    });
    expect(room.list(0, { n: 0, look: [0, 0, 0, 0, 0] }).map((r) => ({ s: r.s, medal: r.medal }))).toEqual(fx.medals[i]!.rows);
  });
});

describe('codes', () => {
  it('are five digits from the secure random source, each digit equally likely (bytes over 249 skipped)', () => {
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < 2000; i++) {
      const c = newCode((n) => Array.from(crypto.getRandomValues(new Uint8Array(n))))!;
      expect(c).toMatch(/^[0-9]{5}$/);
      for (const d of c) counts[Number(d)]!++;
    }
    for (const n of counts) expect(n).toBeGreaterThan(800);
    expect(newCode(() => null)).toBeNull();
    expect(newCode((n) => new Array<number>(n).fill(250).map((x, i) => (i < 5 ? x : 3)))).toBe('33333');
  });
});
