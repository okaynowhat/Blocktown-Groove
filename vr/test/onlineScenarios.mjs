// Scripted cases for the online messages, run through the 2D game's own code (online2d() in
// parity2d.mjs). scripts/make-online-fixture.mjs stores the outcomes in
// test/fixtures/online-parity.json; test/unit/messages.test.ts runs the same cases through the VR code
// and compares, and checks the stored outcomes against play.html when it is present.

export const SENDERS = [
  { ni: 0, look: { skin: 0, hair: 1, hairc: 0, shirt: 0, pants: 0 } },
  { ni: 15, look: { skin: 5, hair: 3, hairc: 7, shirt: 7, pants: 5 } },
  { ni: 7, look: { skin: 2, hair: 0, hairc: 4, shirt: 3, pants: 1 } },
  // Out of range everywhere: both games send the defaults instead.
  { ni: 99, look: { skin: -1, hair: 9, hairc: 1.5, shirt: 8, pants: 6 } },
];

export const SCORES = [['r1', 1], ['r1', 1234], ['xboss', 4321], ['s2', 2000]];

export const ROOM_STATES = [
  { h: 1, g: 0, st: 'lobby', c: 0, s: 0, m: 0, t: 0, e: 0, ec: 0 },
  { h: 0, g: 3, st: 'play', c: 39, s: 1500, m: 3, t: 1, e: 6, ec: 12 },
  { h: 1, g: 100000, st: 'done', c: 12, s: 0, m: 2, t: 0, e: 1, ec: 100000 },
];

const base = { v: 1, n: 3, l: [1, 2, 3, 4, 5], p: 0 };

/** Contents for parseMsg: [name, content text]. */
export const PARSE_CASES = [
  ['valid', JSON.stringify(base)],
  ['valid, no companion', JSON.stringify({ v: 1, n: 3, l: [1, 2, 3, 4, 5] })],
  ['companion 6', JSON.stringify({ ...base, p: 6 })],
  ['companion 7', JSON.stringify({ ...base, p: 7 })],
  ['companion as text', JSON.stringify({ ...base, p: '1' })],
  ['version 2', JSON.stringify({ ...base, v: 2 })],
  ['name 16', JSON.stringify({ ...base, n: 16 })],
  ['name -1', JSON.stringify({ ...base, n: -1 })],
  ['name 1.5', JSON.stringify({ ...base, n: 1.5 })],
  ['name as text', JSON.stringify({ ...base, n: '3' })],
  ['name as free text', JSON.stringify({ ...base, n: 'Hello <b>' })],
  ['look of four', JSON.stringify({ ...base, l: [1, 2, 3, 4] })],
  ['look of six', JSON.stringify({ ...base, l: [1, 2, 3, 4, 5, 0] })],
  ['hair style 4', JSON.stringify({ ...base, l: [1, 4, 3, 4, 5] })],
  ['skin 6', JSON.stringify({ ...base, l: [6, 2, 3, 4, 5] })],
  ['pants 6', JSON.stringify({ ...base, l: [1, 2, 3, 4, 6] })],
  ['look as an object with a length', JSON.stringify({ ...base, l: { length: 5, 0: 1, 1: 2, 2: 3, 3: 4, 4: 5 } })],
  ['not JSON', '{v:1'],
  ['null', 'null'],
  ['a list', '[]'],
  ['a number', '5'],
  ['extra fields are kept out', JSON.stringify({ ...base, x: 'text', __proto__: { y: 1 } })],
];

/** [song id, score] for the leaderboard check (a score from 1 to the song's maximum). */
export const SCORE_DECODE_CASES = [['r1', 0], ['r1', 1], ['r1', 'max'], ['r1', 'max+1'], ['r1', 1.5], ['r1', '10'], ['xboss', 'max'], ['xboss', -5]];

/** Builds for validBuild: [name, content fields beyond the base]. */
export const BUILD_CASES = [
  ['one block', { d: 0, m: [[1501, 4]], k: '12345' }],
  ['all block tiles', { d: 3, m: [[61, 0], [62, 4], [63, 8], [64, 13], [65, 14], [66, 15], [67, 16], [68, 17], [69, 18]], k: '12345' }],
  ['tile 12', { d: 0, m: [[1501, 12]] }],
  ['tile 19', { d: 0, m: [[1501, 19]] }],
  ['edge column', { d: 0, m: [[1500, 4]] }],
  ['last row', { d: 0, m: [[43 * 60 + 5, 4]] }],
  ['index past the map', { d: 0, m: [[60 * 44, 4]] }],
  ['empty list', { d: 0, m: [] }],
  ['601 tiles', { d: 0, m: Array.from({ length: 601 }, (_, i) => [61 + (i % 50) + Math.floor(i / 50) * 60, 4]) }],
  ['600 tiles', { d: 0, m: Array.from({ length: 600 }, (_, i) => [61 + (i % 50) + Math.floor(i / 50) * 60, 4]) }],
  ['district 10', { d: 10, m: [[1501, 4]] }],
  ['district 9', { d: 9, m: [[1501, 4]] }],
  ['pair of three', { d: 0, m: [[1501, 4, 1]] }],
  ['code of four', { d: 0, m: [[1501, 4]], k: '1234' }],
  ['code as number', { d: 0, m: [[1501, 4]], k: 12345 }],
  ['theme 8', { d: 0, m: [[1501, 4]], th: 8 }],
  ['theme 7, week 2900', { d: 0, m: [[1501, 4]], th: 7, w: 2900 }],
  ['node', { d: 0, m: [[1501, 4]], nd: [1300, 55] }],
  ['node too high', { d: 0, m: [[1501, 4]], nd: [1300, 1000001] }],
  ['tile as text', { d: 0, m: [[1501, '4']] }],
];

/**
 * A dance room seen by a guest: [description, key, seconds after the start, room fields]. Keys are
 * short names for pubkeys; 'H' is the first host.
 */
export const ROOM_STEPS = [
  ['a member in the lobby', 'A', 1, { h: 0, g: 0, st: 'lobby', c: 0, s: 0 }],
  ['the host picks a song, a twist and the team goal', 'H', 2, { h: 1, g: 0, st: 'lobby', c: 7, s: 0, m: 1, t: 1 }],
  ['the host starts game 1', 'H', 3, { h: 1, g: 1, st: 'play', c: 7, s: 0, m: 1, t: 1 }],
  ['an older message from the host is ignored', 'H', 2, { h: 1, g: 0, st: 'lobby', c: 2, s: 0 }],
  ['a member dances', 'A', 4, { h: 0, g: 1, st: 'play', c: 7, s: 300 }],
  ['a song index out of range is ignored', 'B', 5, { h: 0, g: 1, st: 'play', c: 40, s: 0 }],
  ['a score over the song\'s best is ignored', 'B', 5, { h: 0, g: 1, st: 'play', c: 7, s: 999999 }],
  ['a state that is not lobby, play or done is ignored', 'B', 5, { h: 0, g: 1, st: 'win', c: 7, s: 0 }],
  ['an emote of 7 is ignored', 'B', 5, { h: 0, g: 1, st: 'play', c: 7, s: 0, e: 7 }],
  ['the host jumps more than 50 games: not followed', 'H', 6, { h: 1, g: 60, st: 'play', c: 7, s: 0 }],
  ['a second key says it is host: the guest is warned', 'X', 7, { h: 1, g: 2, st: 'play', c: 7, s: 0 }],
  ['the first host starts game 2: not followed any more', 'H', 8, { h: 1, g: 2, st: 'play', c: 7, s: 0 }],
  ...Array.from({ length: 12 }, (_, i) => [`member ${i + 1} more`, `M${i}`, 9, { h: 0, g: 0, st: 'lobby', c: 0, s: 0 }]),
];

/** The team goal at the end of a game: [description, your score, others' [state, score] in game 1]. */
export const TEAM_CASES = [
  ['everyone done, goal and your share reached', 'max', [['done', 'max'], ['done', 'max']]],
  ['everyone done, goal reached, your share not', 0, [['done', 'max'], ['done', 'max']]],
  ['everyone done, goal missed', 10, [['done', 10]]],
  ['someone still dancing', 'max', [['play', 'max']]],
];

/** The room list's scores and medals: [description, your [state, score], others' [state, score, game]]. */
export const MEDAL_CASES = [
  ['three done, one dancing', ['done', 900], [['done', 1200, 1], ['done', 300, 1], ['play', 2000, 1]]],
  ['one from an older game', ['done', 100], [['done', 500, 0], ['done', 50, 1]]],
  ['ties keep places in order', ['done', 500], [['done', 500, 1], ['done', 500, 1], ['done', 500, 1]]],
];

const hex = (k) => k.padEnd(64, '0').replace(/[^0-9a-f]/g, 'a').slice(0, 64);
export const keyHex = (k) => hex(Buffer.from(k).toString('hex'));
export const T0 = 1_800_000_000;

/** Runs every case through the 2D game's code and returns what it did. */
export function run2dOnline(o) {
  const out = { consts: o.consts, charts: o.CHARTS.map((c) => c.id), maxScores: {}, encode: [], parse: [], scoreDecode: [], build: [], room: [], team: [], medals: [] };
  const s0 = o.make();
  for (const c of o.CHARTS) out.maxScores[c.id] = s0.api.maxScore(c);
  const ev = (content, tags, pk = 'a'.repeat(64), at = T0) => ({ id: 'e', pubkey: pk, created_at: at, kind: 30078, tags, content, sig: 'good' });

  for (const sender of SENDERS) {
    const s = o.make();
    Object.assign(s.scope.save, { ni: sender.ni, look: { ...sender.look }, pet: 0 });
    for (const [id, score] of SCORES) s.api.pub(`${o.consts.NS}:s:${id}`, `${o.consts.NS}-s-${id}`, { s: score });
    for (const r of ROOM_STATES) {
      // pc is the song danced (2D 1.0.0-rc.14): a score is sent beside the song it was earned on.
      s.scope.room = { code: '54321', host: r.h === 1, ...r, pc: r.c, lastSend: 0, dirty: false };
      s.api.roomSend();
    }
    out.encode.push({ sender, sent: s.sent.map((e) => ({ tags: e.tags, content: e.content })) });
  }
  for (const [name, content] of PARSE_CASES) {
    const r = s0.api.parseMsg(ev(content, []));
    out.parse.push({ name, ok: r !== null, n: r ? r.n : null, l: r ? r.l : null, p: r ? (r.p ?? null) : null });
  }
  for (const [id, sv] of SCORE_DECODE_CASES) {
    const chart = o.CHARTS.find((c) => c.id === id);
    const max = s0.api.maxScore(chart);
    const sc = sv === 'max' ? max : sv === 'max+1' ? max + 1 : sv;
    const r = s0.api.parseMsg(ev(JSON.stringify({ ...base, s: sc }), []));
    out.scoreDecode.push({ id, s: sc, ok: !!r && s0.api.ival(r.s, 1, max) });
  }
  for (const [name, extra] of BUILD_CASES) {
    const r = s0.api.parseMsg(ev(JSON.stringify({ ...base, ...extra }), []));
    out.build.push({ name, ok: !!r && s0.api.validBuild(r) });
  }
  // The room, as a guest who has the room page open.
  {
    const s = o.make();
    s.api.roomEnter('54321', false);
    const on = s.subs.room.on;
    const room = () => s.scope.room;
    const keyOf = {};
    for (const [desc, k, sec, fields] of ROOM_STEPS) {
      const pk = keyHex(k);
      keyOf[pk] = k;
      s.scope.clock = (T0 + sec) * 1000;
      s.scope.state = 'room';
      on(ev(JSON.stringify({ ...base, ...fields }), [['d', 'btg1:r:54321'], ['t', 'btg1-r-54321']], pk, T0 + sec));
      const r = room();
      out.room.push({
        desc, members: r.mcount, host: keyOf[r.hostPk] ?? '', twoHosts: r.twoHosts, g: r.g, c: r.c, m: r.m, t: r.t, st: r.st, starts: s.scope.started.length,
      });
    }
  }
  for (const [desc, mine, others] of TEAM_CASES) {
    const s = o.make();
    s.api.roomEnter('54321', true);
    const r = s.scope.room;
    const max = s.api.maxScore(o.CHARTS[0]);
    const v = (x) => (x === 'max' ? max : x);
    Object.assign(r, { g: 1, st: 'done', s: v(mine), t: 1, c: 0, pc: 0 });
    others.forEach(([st, sc], i) => {
      // o is the last checked message, v what is drawn (the 2D game keeps both from 4.0.1).
      const msg = { ...base, n: 1, g: 1, st, s: v(sc), c: 0, at: T0 };
      r.members[`k${i}`] = { o: msg, v: msg, seen: s.scope.clock, eAt: 0 };
      r.mcount++;
    });
    s.api.roomTick();
    out.team.push({ desc, coins: s.scope.save.coins, note: r.note, paid: r.paidG });
  }
  for (const [desc, mine, others] of MEDAL_CASES) {
    const s = o.make();
    s.api.roomEnter('54321', true);
    const r = s.scope.room;
    Object.assign(r, { g: 1, st: mine[0], s: mine[1] });
    others.forEach(([st, sc, g], i) => {
      const msg = { ...base, n: i + 1, g, st, s: sc, c: 0, at: T0 };
      r.members[`k${i}`] = { o: msg, v: msg, seen: s.scope.clock, eAt: 0 };
      r.mcount++;
    });
    const list = s.api.roomList();
    // The medals as drawRoom gives them: the first three in the list who finished this game.
    let rank = 0;
    const rows = list.map((x) => ({ s: x.s, medal: x.st === 'done' && x.g === r.g && rank < 3 ? ++rank : 0 }));
    out.medals.push({ desc, rows });
  }
  return out;
}
