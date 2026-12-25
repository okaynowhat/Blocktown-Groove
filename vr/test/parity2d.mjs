// Reads rules and data straight out of the 2D game (../play.html), so the VR port can be checked
// against it. Used by the unit tests and by scripts/make-parity-fixture.mjs, which stores the
// result in test/fixtures/downtown-parity.json so the checks still run without play.html.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { run2dAcademy } from './academyScenarios.mjs';
import { run2d } from './placeScenarios.mjs';

export const PLAY_PATH = fileURLToPath(new URL('../../play.html', import.meta.url));
export const hasPlay = existsSync(PLAY_PATH);

/** The balanced {...} or [...] that follows `start` in the source, skipping strings. */
function balanced(src, start, open) {
  const i = src.indexOf(start);
  if (i < 0) throw new Error(`not found in play.html: ${start}`);
  const close = open === '{' ? '}' : open === '[' ? ']' : ')';
  const from = src.indexOf(open, i);
  let depth = 0;
  let quote = null;
  for (let j = from; j < src.length; j++) {
    const ch = src[j];
    if (quote) {
      if (ch === '\\') j++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return src.slice(from, j + 1);
  }
  throw new Error(`unbalanced after ${start}`);
}

/** A whole `function name(...) {...}` declaration (the 2D game's parameters contain no braces). */
/** The 2D car rules (loadDistrict, nearCar, exitCar and the car part of update), read as numbers. */
function carRule(src) {
  const need = (re, what) => {
    const m = re.exec(src);
    if (!m) throw new Error(`car rule not found: ${what}`);
    return m;
  };
  const colors = JSON.parse(need(/cols=(\[[^\]]+\])/, 'colours')[1].replace(/'/g, '"'));
  const near = Number(need(/function nearCar\(\)\{var i,c,best=null,bd=(\d+)\*\1/, 'near')[1]);
  const exits = JSON.parse(need(/function exitCar\(\)\{\s*var c=P\.car,o=(\[\[[-\d,\[\]]+\]\])/, 'exits')[1]);
  const drive = need(/c\.vx\+=mx\*\(\(D\.slip\|\|D\.lowg\)\?(\d+):(\d+)\)\*dt;[\s\S]*?var fr=Math\.pow\(\(D\.slip\|\|D\.lowg\)\?([\d.]+):([\d.]+),dt\);[\s\S]*?if\(sp>(\d+)\)[\s\S]*?h=moveEnt\(c,c\.vx\*dt,c\.vy\*dt,(\d+)\)/, 'driving');
  const angle = /ang:\(\(x%10===4\|\|x%10===5\)&&!\(y%9===4\|\|y%9===5\)\)\?Math\.PI\/2:0/.test(src);
  const exitRadius = Number(need(/if\(!boxHits\(c\.x\+o\[i\]\[0\],c\.y\+o\[i\]\[1\],(\d+)\)\)/, 'exit radius')[1]);
  return {
    colors, near, exits, exitRadius, angleRule: angle,
    accelSlip: Number(drive[1]), accel: Number(drive[2]), frictionSlip: Number(drive[3]), friction: Number(drive[4]),
    maxSpeed: Number(drive[5]), radius: Number(drive[6]),
  };
}

function fn(src, name) {
  const i = src.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`not found in play.html: function ${name}`);
  const body = balanced(src.slice(i), `function ${name}(`, '{');
  return src.slice(i, src.indexOf('{', i)) + body;
}

/** The first capture of a pattern, as a number; the pattern documents what is being read. */
function num(src, re) {
  const m = re.exec(src);
  if (!m) throw new Error(`pattern not found in play.html: ${re}`);
  return m.slice(1).map(Number);
}

/**
 * Evaluates an expression from play.html with only the names it needs. Unknown names (the other
 * districts' map generators, for example) become harmless stubs.
 */
function evalWith(expr, scope) {
  const proxy = new Proxy(scope, {
    has: () => true,
    get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : () => null),
  });
  // eslint-disable-next-line no-new-func
  return new Function('scope', `with (scope) { return (${expr}); }`)(proxy);
}

/**
 * The 2D game's six Downtown places (play.html lines 2236 to 2306), run in a sandbox: the real
 * SPOTS table and its helpers, with stand-ins only for drawing, sound and the screen. Random numbers
 * and the clock come from the caller, so scripted visits give the same results every time.
 */
export function places2d(src) {
  const parts = [
    'var sp=null,spSel=0,spMsg=null,spMsgOk=true;',
    ...['isObj', 'isList', 'nni', 'inti', 'fun', 'today', 'num', 'chest', 'hutReward', 'say', 'closeSpot', 'mineSt', 'stampOf', 'boardNew', 'openSpot', 'fSlot'].map((n) => fn(src, n)),
    `var SPOTS=${balanced(src, 'var SPOTS=', '[')};`,
  ];
  const randoms = [];
  let now = 0;
  const math = Object.create(Math);
  math.random = () => {
    if (!randoms.length) throw new Error('the 2D place asked for more random numbers than the script gave');
    return randoms.shift();
  };
  const scope = {
    save: null, store: { cur: 0, slots: [null, null, null] }, state: 'play', menuT: 0, P: {}, DI: 0, tour: false, visiting: false,
    Math: math, Date: { now: () => now },
    // Drawing is not looked at; the kiosk's wait finishes inside its draw function, so it is called.
    ctx: new Proxy({}, { get: () => () => undefined, set: () => true }), rr: () => undefined, text: () => undefined, hz: () => undefined, W: 960,
    tr: (k, ...a) => [k, ...a], sfx: () => undefined, persist: () => undefined, stat: () => undefined,
    nodePend: (k) => { scope.save.node.pend = Math.min(12, scope.save.node.pend + k); },
  };
  const proxy = new Proxy(scope, { has: (t, k) => k in t });
  // eslint-disable-next-line no-new-func
  const api = new Function('scope', `with (scope) { ${parts.join('\n')}
    return { SPOTS: SPOTS, openSpot: openSpot, fSlot: fSlot, stampOf: stampOf, hutReward: hutReward, chest: chest,
      get sp() { return sp; }, get msg() { return spMsg; }, get msgOk() { return spMsgOk; }, clearMsg: function () { spMsg = null; } }; }`)(proxy);
  // Added to the sandbox's own object, so its getters (sp, msg) stay live.
  return Object.assign(api, {
    scope,
    random: (...r) => randoms.push(...r),
    /** Forgets random numbers a step did not use (a roll refused for the day draws none). */
    drain: () => { randoms.length = 0; },
    setNow: (ms) => { now = ms; },
    spot: (id) => api.SPOTS.find((s) => s.id === id),
  });
}

/** The academy string keys: every lesson string and the academy's screens and mini-games. */
export function academyKeys(en) {
  const lesson = /^[abcfjy][1-7](t|s[1-3]|q|o[1-3]|x|g)$/;
  const ui = /^(acad(T|P\d?|Note|Locked|Reward|\d?Done)|course\d(Locked)?|courseN|lessonN|next|tryAgain[BD]?|grown|prAcad|scholar|master|captain|legend|guardian|grandmaster|lockAcad\d?|i_(hoodie|gown|medal|sash|laurel|starcape)|mine(T|Guess|Target|Count|Found|Harder|Done)|fee(T|B\d|R\d|You|Line)|ln(T|Pay|Close|Done|Instant|Chain)|diff(T|Goal|Now|B\d|Ok\d|No)|hash(T|Chg|Done|Fp)|dice(T|N|Done)|halv(T|Done|H|R)|scam(T|B\d|No|M\d|R\d))$/;
  return Object.keys(en).filter((k) => lesson.test(k) || ui.test(k));
}

/**
 * The 2D Block Academy (play.html lines 1647 to 1721: COURSES, the lesson steps in lesNext and
 * the mini-games' choices), run in a sandbox with scripted random numbers, so its lessons can be
 * replayed and compared with the VR rules.
 */
export function academy2d(src) {
  const parts = [
    `var COURSES=${balanced(src, 'var COURSES=', '[')};`,
    `var SCAMS=${balanced(src, 'var SCAMS=', '[')};`,
    `var HWORDS=${balanced(src, 'var HWORDS=', '[')};`,
    'var les=null,acourse=0,asel=0;',
    ...['acadInit', 'courseLocked', 'acadCountOf', 'acadAct', 'lesNext', 'fOpt', 'fFee', 'fScam', 'fDiff'].map((n) => fn(src, n)),
  ];
  const randoms = [];
  const sounds = [];
  let now = 1e9;
  const math = Object.create(Math);
  math.random = () => {
    if (!randoms.length) throw new Error('the 2D lesson asked for more random numbers than the script gave');
    return randoms.shift();
  };
  const scope = {
    save: null, state: 'acad', menuT: 0, P: {}, Math: math,
    // Remain in the Academy for the shared lessons. The optional 2D trip is covered by city-check.
    busy: () => true,
    // Each step is well after the last, so the 2D 250 ms guard never refuses one.
    Date: { now: () => (now += 1000) },
    sfx: (k) => { sounds.push(k); }, persist: () => undefined, confetti: () => undefined, seaPts: () => undefined, toast: () => undefined, tr: (k) => k,
  };
  const proxy = new Proxy(scope, { has: (t, k) => k in t });
  // eslint-disable-next-line no-new-func
  const api = new Function('scope', `with (scope) { ${parts.join('\n')}
    return { COURSES: COURSES, SCAMS: SCAMS, HWORDS: HWORDS, acadInit: acadInit, acadAct: acadAct, lesNext: lesNext, fOpt: fOpt, fFee: fFee, fScam: fScam, fDiff: fDiff,
      courseLocked: courseLocked, setCourse: function (c) { acourse = c; }, get les() { return les; } }; }`)(proxy);
  return Object.assign(api, { scope, random: (...r) => randoms.push(...r), drain: () => { randoms.length = 0; },
    /** The sounds played since the last call, emptied. */
    sounds: () => sounds.splice(0) });
}

/**
 * The 2D event starters (startHunt, startLanterns, startTx), run on a district's real map with
 * scripted random numbers, so where VR puts the shells, lanterns and payments can be compared.
 */
export function hunts2d(src, tiles, name, randoms) {
  const T = 32;
  const q = [...randoms];
  const math = Object.create(Math);
  math.random = () => (q.length ? q.shift() : 0.5);
  const scope = {
    Math: math, T, MW: 60, MH: 44, hunt: null, toast: () => undefined, tr: (k) => k,
    tget: (x, y) => (x < 0 || y < 0 || x >= 60 || y >= 44 ? 3 : tiles[y * 60 + x]),
    corner: (bx, by) => ({ x: (10 * bx - 4) * T + 16, y: (9 * by - 3) * T + 16 }),
  };
  const proxy = new Proxy(scope, { has: (t, k) => k in t });
  // eslint-disable-next-line no-new-func
  new Function('scope', `with (scope) { ${fn(src, name)}; ${name}(); }`)(proxy);
  return scope.hunt.shells.map((s) => (s.k === undefined ? [s.x, s.y] : [s.x, s.y, s.k]));
}

export function load2d() {
  const src = readFileSync(PLAY_PATH, 'utf8');
  const T = 32;
  const corner = (bx, by) => ({ x: (10 * bx - 4) * T + 16, y: (9 * by - 3) * T + 16 });
  const core = new Function(`var MW=60,MH=44,BPM=112,BEAT=60/BPM;
    ${fn(src, 'RNG')}
    ${fn(src, 'genDown')}
    ${fn(src, 'genShore')}
    ${fn(src, 'genFrost')}
    ${fn(src, 'genHills')}
    ${fn(src, 'genNeon')}
    ${fn(src, 'genCloud')}
    ${fn(src, 'genDesert')}
    ${fn(src, 'genVolcano')}
    ${fn(src, 'genCoral')}
    ${fn(src, 'genStar')}
    ${fn(src, 'genNotes')}
    return { genDown: genDown, genShore: genShore, genFrost: genFrost, genHills: genHills, genNeon: genNeon, genCloud: genCloud, genDesert: genDesert,
      genVolcano: genVolcano, genCoral: genCoral, genStar: genStar, genNotes: genNotes, BEAT: BEAT };`)();
  const tpos = (tx, ty) => ({ x: tx * T + 16, y: ty * T + 16 });
  const dist = evalWith(balanced(src, 'var DIST=[', '['), { T, corner, tpos });
  const down = dist[0];
  const npcs = [];
  down.npcs((type, name, pos, look, o) => npcs.push({ type, name, px: pos.x, py: pos.y, look, o }));
  const arr = (name) => evalWith(balanced(src, `var ${name}=`, '['), {});
  const L = evalWith(balanced(src, 'var L={', '{'), {});

  // The 2D synth's step function, run with recording stand-ins for tone() and noise().
  const schedSrc = fn(src, 'schedStep');
  const schedStep = (song, step) => {
    const out = [];
    const f = new Function('D', 'DIST', 'tone', 'noise', `${schedSrc}; return schedStep;`)(
      { song }, [{ song }],
      (wave, f0, f1, t, dur, vol) => out.push({ kind: 'tone', wave, f0, f1, dur, vol }),
      (t, dur, vol, highpass) => out.push({ kind: 'noise', dur, vol, highpass }),
    );
    f(step, 0);
    return out;
  };

  const gens = [core.genDown, core.genShore, core.genFrost, core.genHills, core.genNeon, core.genCloud, core.genDesert, core.genVolcano, core.genCoral, core.genStar];
  // Every district (DIST[0] to DIST[9]): districts one to four from 0.5.0, five to ten from 0.7.0, read as data.
  const districts = dist.map((d, i) => {
    const people = [];
    d.npcs((type, name, pos, look, o) => people.push({ type, name, px: pos.x, py: pos.y, look, o }));
    const { gen, npcs: _n, ...rest } = d;
    return { ...rest, index: i, tiles: gens[i](), npcs: people };
  });
  // The event of each of those districts (startHunt, startLanterns, startTx), with its numbers.
  const hunt = (name) => {
    const body = fn(src, name);
    const m = /hunt=\{t:(\d+),t0:\d+,total:(\d+),((?:\w+:\d+,)*)shells:sh,item:'(\w+)',obj:'(\w+)',win:'(\w+)',win2:'(\w+)',fail:'(\w+)'\};toast\(tr\('(\w+)'\)/.exec(body);
    if (!m) throw new Error(`hunt numbers not found in ${name}`);
    const spots = /spots=(\[\[[\d,\[\]]+\]\])/.exec(body);
    // The flags between total and shells (order:1, fee:1, cap:6, need:38 and so on).
    const flags = Object.fromEntries(m[3].split(',').filter(Boolean).map((kv) => kv.split(':')).map(([k, v]) => [k, +v]));
    return { fn: name, t: +m[1], total: +m[2], flags, item: m[4], obj: m[5], win: m[6], win2: m[7], fail: m[8], start: m[9], spots: spots ? JSON.parse(spots[1]) : null };
  };
  const hunts = {
    shore: { ...hunt('startHunt'), rule: num(src, /while\(sh\.length<(\d+)&&g<(\d+)\)\{g\+\+;x=(\d+)\+Math\.floor\(Math\.random\(\)\*(\d+)\);y=(\d+)\+Math\.floor\(Math\.random\(\)\*(\d+)\);if\(tget\(x,y\)===(11)\)/) },
    frost: hunt('startLanterns'),
    hills: { ...hunt('startTx'), rule: num(/function startTx\(\)\{[^}]*\}/.exec(src)?.[0] ?? '', /while\(sh\.length<(\d+)&&g<(\d+)\)\{g\+\+;x=(\d+)\+Math\.floor\(Math\.random\(\)\*(\d+)\);y=(\d+)\+Math\.floor\(Math\.random\(\)\*(\d+)\);if\(tget\(x,y\)===(6)\)/) },
    // Districts five to ten (0.7.0).
    neon: hunt('startSigns'),
    cloud: hunt('startNodes'),
    desert: hunt('startFlags'),
    volcano: hunt('startConf'),
    coral: hunt('startSeed'),
    star: hunt('startFees'),
    // Walking within this many 2D pixels of a shell, lantern or payment collects it; a win pays these coins.
    radius: num(src, /if\(\(b\.x-P\.x\)\*\(b\.x-P\.x\)\+\(b\.y-P\.y\)\*\(b\.y-P\.y\)<(\d+)\*\d+\)\{if\(hunt\.fee\)/)[0],
    coins: num(src, /else toast\(tr\(b\.win2\),4\);\s*save\.coins\+=(\d+);/)[0],
  };
  // Where the 2D game puts each event's things for a few scripted random sequences.
  const seq = (seed) => Array.from({ length: 6000 }, (_, k) => ((Math.sin(seed * 9301 + k * 49297) + 1) / 2) % 1);
  hunts.runs = [1, 2, 3].flatMap((seed) => [['shore', 'startHunt', 1], ['frost', 'startLanterns', 2], ['hills', 'startTx', 3],
    ['neon', 'startSigns', 4], ['cloud', 'startNodes', 5], ['desert', 'startFlags', 6], ['volcano', 'startConf', 7], ['coral', 'startSeed', 8], ['star', 'startFees', 9]].map(([id, f, i]) => ({
    id, seed, spots: hunts2d(src, gens[i](), f, seq(seed)),
  })));
  const solid = Object.keys(evalWith(balanced(src, 'var SOLID=', '{'), {})).map(Number);
  const mini = evalWith(balanced(src, 'var MINI=', '{'), {});

  const placesSim = places2d(src);
  const acad = academy2d(src);
  const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
  const acadKeys = academyKeys(L.en);
  return {
    src,
    /** Block Academy: the courses (answers and mini-games), the scam and hash lists, and the scripted sessions' outcomes. */
    academy: {
      courses: acad.COURSES.map((c) => ({ p: c.p, key: c.key, L: c.L.map((l) => ({ r: l.r, mini: l.mini ?? null })) })),
      scams: acad.SCAMS,
      hwords: acad.HWORDS,
      // The 2D fpOf(): the first 16 hex digits of the word's SHA-256 (play.html line 1656).
      fingerprints: acad.HWORDS.map((w) => sha(w).slice(0, 16)),
      runs: run2dAcademy(acad),
      // Every academy string in both languages, as a digest (the strings themselves are in src/i18n/academyStrings.ts).
      stringKeys: acadKeys.length,
      stringsDigest: sha(JSON.stringify(acadKeys.map((k) => [k, L.en[k], L.et[k]]))),
    },
    /** The six places: where they stand and who runs them (SPOTS), and the scripted visits' outcomes. */
    spots: placesSim.SPOTS.map((p) => ({ id: p.id, c: p.c, kind: p.kind, name: p.name ?? null, look: p.look ?? null, items: p.items ?? null, any: !!p.any })),
    placeRuns: run2d(placesSim),
    stamps: [0, 1, 103, 256, 509, 510].flatMap((seed) => [-1, 0, 4, 8].map((flip) => ({ seed, flip, bits: placesSim.stampOf(seed, flip) }))),
    placeSim: () => places2d(src),
    L,
    genDown: core.genDown,
    genShore: core.genShore,
    genFrost: core.genFrost,
    genHills: core.genHills,
    districts,
    hunts,
    solid,
    mini,
    distOpenRule: /function distOpen\(i\)\{return i===0\|\|!!save\.done\[DIST\[i-1\]\.bossId\];\}/.test(src),
    cars: carRule(src),
    genNotes: core.genNotes,
    BEAT: core.BEAT,
    down,
    songs: dist.map((d) => d.song),
    npcs,
    SHOP: arr('SHOP'),
    DFEE: arr('DFEE'),
    SKINS: arr('SKINS'),
    HAIRC: arr('HAIRC'),
    SHIRTS: arr('SHIRTS'),
    PANTS: arr('PANTS'),
    NAMES: arr('NAMES'),
    ICOL: evalWith(balanced(src, 'var ICOL=', '{'), {}),
    schedStep,
    // Rules written inline in the 2D code, read with patterns that quote the code.
    coinCap: num(src, /if\(save&&save\.coins>(\d+)\)save\.coins=\d+;/)[0],
    winCoins: num(src, /save\.wear\[n\.item\]=1;save\.coins\+=(\d+);persist\(\);/)[0],
    newSlotBlocks: num(src, /function newSlot\(\)\{return\{name:'Dash',ni:0,look:\{skin:0,hair:1,hairc:0,shirt:0,pants:0\},coins:0,blocks:(\d+),/)[0],
    zone: (() => {
      const [x, y2, r0, dur] = num(src, /zone=\{cx:(\d+)\*T,cy:([\d.]+)\*T,r:(\d+),t:0,dur:(\d+),/);
      const [rA, rB, rEnd] = num(src, /zone\.r=(\d+)-\((\d+)-(\d+)\)\*Math\.min\(1,zone\.t\/zone\.dur\)/);
      const [outGrace] = num(src, /if\(zone\.outT>([\d.]+)\)\{zone=null;sfx\('miss'\);toast\(tr\('leftFloor'\)/);
      const [outAt0, outAtStep] = num(src, /outAt:(\d+)\+i\*([\d.]+),/);
      const [coins] = num(src, /toast\(tr\('zoneWin2'\),4\);\}\s*save\.coins\+=(\d+);persist\(\);qEv\('event',1\)/);
      const names = evalWith(balanced(src, "names=['Bop'", '['), {});
      if (rA !== r0) throw new Error('zone start radius disagrees');
      return { cxTiles: x, cyTiles: y2, r0, rEnd: rEnd, rB, dur, outGrace, outAt0, outAtStep, coins, bots: names, item: down.eventItem };
    })(),
    delivery: (() => {
      const [fastMin, fastDiv, min, div] = num(src, /t:D\.fast\?Math\.max\((\d+),Math\.round\(d\/(\d+)\)\):Math\.max\((\d+),Math\.round\(d\/(\d+)\)\)\}/);
      const [minDist] = num(src, /while\(tries<40&&\(d<(\d+)\|\|tget\(Math\.floor\(c\.x\/T\)\+1,Math\.floor\(c\.y\/T\)\)!==6\)\);/);
      const [radius, coins, blocks] = num(src, /delivery\.y-P\.y\)<(\d+)\*\d+\)\{save\.coins\+=(\d+);save\.blocks\+=(\d+);delivery=null;/);
      return { fastMin, fastDiv, min, div, minDist, radius, coins, blocks, byMax: down.byMax };
    })(),
    /** Which kinds of success send a block to the node (qEv in play.html). */
    nodeTriggers: (() => {
      const m = /if\(type==='win'\|\|type==='event'\|\|type==='del'\)nodePend\(n>0\?1:0\);/.exec(src);
      if (!m) throw new Error('node trigger rule not found');
      return ['win', 'event', 'del'];
    })(),
    /** Freeplay counts as a "win" for the node when its grade is B or better (updateBattle). */
    freeplayNodeGrade: num(src, /if\(b\.mode==='story'\?b\.over\.win:b\.grade>=(\d+)\)qEv\('win',1\);/)[0],
    gradeCuts: num(src, /var r=score\/maxScore\(n\);return r>=([\d.]+)\?3:\(r>=([\d.]+)\?2:\(r>=([\d.]+)\?1:0\)\);/),
  };
}

/** The compact snapshot stored as the committed fixture. */
export function snapshot(o) {
  const half = (notes) => notes.map((n) => [Math.round((n.t * 2) / o.BEAT), n.lane]);
  const map = o.genDown();
  const charts = {};
  for (const n of o.npcs) if (n.type === 'rival' || n.type === 'boss') charts[n.o.id] = half(o.genNotes({ name: n.name, dens: n.o.dens, len: n.o.len }));
  return {
    source: 'play.html (2D game), read by vr/test/parity2d.mjs',
    width: 60,
    height: 44,
    rows: Array.from({ length: 44 }, (_, y) => map.slice(y * 60, y * 60 + 60).join('')),
    samChart: charts.r1,
    charts,
    downtown: {
      spawn: o.down.spawn,
      items: o.down.items,
      rids: o.down.rids,
      bossId: o.down.bossId,
      eventItem: o.down.eventItem,
      song: o.down.song,
      npcs: o.npcs.map((n) => ({ type: n.type, name: n.name, px: n.px, py: n.py, look: n.look, o: n.o })),
    },
    songs: o.songs,
    shop: o.SHOP,
    dfee: o.DFEE,
    palettes: { skins: o.SKINS, hairc: o.HAIRC, shirts: o.SHIRTS, pants: o.PANTS },
    names: o.NAMES,
    itemColors: Object.fromEntries([...o.down.items, ...o.SHOP.map((s) => s[0]), 'hoodie', 'gown', 'medal', 'sash', 'laurel', 'starcape'].map((k) => [k, o.ICOL[k]])),
    coinCap: o.coinCap,
    winCoins: o.winCoins,
    newSlotBlocks: o.newSlotBlocks,
    zone: o.zone,
    delivery: o.delivery,
    nodeTriggers: o.nodeTriggers,
    freeplayNodeGrade: o.freeplayNodeGrade,
    gradeCuts: o.gradeCuts,
    spots: o.spots,
    placeRuns: o.placeRuns,
    stamps: o.stamps,
    academy: o.academy,
    /** Districts one to four, for 0.5.0: maps row by row, people, songs, palettes, items, keys and flags. */
    districts: o.districts.map((d) => {
      const charts2 = {};
      for (const n of d.npcs) {
        if (n.type === 'rival' || n.type === 'boss') charts2[n.o.id] = half(o.genNotes({ name: n.name, dens: n.o.dens, len: n.o.len, dbl: n.o.dbl }));
      }
      const { tiles, ...rest } = d;
      return { ...rest, rows: Array.from({ length: 44 }, (_, y) => tiles.slice(y * 60, y * 60 + 60).map((t) => String.fromCharCode(48 + t)).join('')), charts: charts2 };
    }),
    hunts: o.hunts,
    solid: o.solid,
    mini: o.mini,
    distOpenRule: o.distOpenRule,
    /** The 2D car rules, for 0.6.0. */
    cars: o.cars,
    districtItemColors: Object.fromEntries(o.districts.flatMap((d) => d.items).concat(['stormcape']).map((k) => [k, o.ICOL[k]])),
  };
}

/**
 * The 2D game's online code (play.html: pubTags, parseMsg, validBuild, roomSend, roomEnter, roomTick,
 * roomList, roomTeam, maxScore, genNotes), run in a sandbox with stand-ins only for the relay
 * client, the clock-free parts of the screen and the signature check (which is compared separately,
 * byte for byte, in test/unit/nostr.test.ts). Used by scripts/make-online-fixture.mjs and
 * test/unit/messages.test.ts.
 */
export function online2d() {
  const src = readFileSync(PLAY_PATH, 'utf8');
  const T = 32;
  const corner = (bx, by) => ({ x: (10 * bx - 4) * T + 16, y: (9 * by - 3) * T + 16 });
  const tpos = (tx, ty) => ({ x: tx * T + 16, y: ty * T + 16 });
  const dist = evalWith(balanced(src, 'var DIST=[', '['), { T, corner, tpos });
  const CHARTS = [];
  for (const d of dist) {
    d.npcs((type, name, pos, look, o) => {
      if (type !== 'rival' && type !== 'boss') return;
      CHARTS.push({ type, name, look, ...o });
    });
  }
  const arr = (name) => evalWith(balanced(src, `var ${name}=`, '['), {});
  const names = ['RNG', 'isList', 'nni', 'inti', 'num', 'ival', 'isArr', 'has', 'opt', 'parseMsg', 'lookArr', 'pubTags', 'pub', 'genNotes', 'maxScore',
    'validBuild', 'okTile', 'roomSong', 'roomSend', 'roomDirty', 'roomEnter', 'roomPlay', 'roomList', 'roomTeam', 'roomTick', 'roomEmote', 'roomAct', 'shareBuild'];
  // Read by lines (comments in these functions hold lone quotes, which the brace matcher cannot
  // skip): a top-level function is one line, or runs to the first line that is a lone "}".
  const fnLines = (n) => {
    const i = src.indexOf(`\nfunction ${n}(`);
    if (i < 0) throw new Error(`not found in play.html: function ${n}`);
    const lines = src.slice(i + 1).split('\n');
    const first = lines[0];
    try {
      new Function(first);
      return first;
    } catch {
      const end = lines.findIndex((l) => l === '}');
      return lines.slice(0, end + 1).join('\n');
    }
  };
  const code = names.map(fnLines).join('\n');
  const consts = {
    NS: /return\(m&&LOCAL\)\?m\[1\]:'(\w+)';\}\)\(\);/.exec(src)?.[1],
    RELAY_DEF: JSON.parse((/var RELAY_DEF=(\[[^\]]+\])/.exec(src)?.[1] ?? '[]').replace(/'/g, '"')),
    EMOTES: Number(/var EMOTES=(\d+),ROOM_MAX=(\d+);/.exec(src)?.[1]),
    ROOM_MAX: Number(/var EMOTES=(\d+),ROOM_MAX=(\d+);/.exec(src)?.[2]),
    THEMES: Number(/,THEMES=(\d+);/.exec(src)?.[1]),
    KIND: Number(/BTGNet\.makeEvent\(ident\(\),(\d+),tg,JSON\.stringify\(o\)\)/.exec(src)?.[1]),
    TEAM_SHARE: Number(/target:n\*Math\.round\(([\d.]+)\*maxScore\(CHARTS\[roomSong\(\)\]\)\)/.exec(src)?.[1]),
    TEAM_COINS: Number(/save\.coins\+=(\d+);persist\(\);sfx\('win'\);room\.note='teamWin'/.exec(src)?.[1]),
    RESEND: /if\(now-room\.lastSend>(\d+)\|\|\(room\.dirty&&now-room\.lastSend>(\d+)\)\)roomSend\(\);/.exec(src)?.slice(1).map(Number),
    GONE: Number(/now-room\.members\[k\]\.seen>(\d+)\)\{delete room\.members\[k\];/.exec(src)?.[1]),
  };
  /** A fresh sandbox: the 2D functions with their globals, a recording relay client and a fixed clock. */
  const make = (now = 1_800_000_000_000) => {
    const sent = [];
    const subs = {};
    const scope = {
      NAMES: arr('NAMES'), SKINS: arr('SKINS'), HAIRC: arr('HAIRC'), SHIRTS: arr('SHIRTS'), PANTS: arr('PANTS'),
      CHARTS, DIST: dist, NS: consts.NS, MW: 60, MH: 44, T, THEMES: consts.THEMES, BEAT: 60 / 112, EMOTES: consts.EMOTES, ROOM_MAX: consts.ROOM_MAX,
      save: { ni: 0, look: { skin: 0, hair: 1, hairc: 0, shirt: 0, pants: 0 }, pet: 0, sk: 'k', coins: 0, pubd: [], mods: {}, node: { d: 9, x: 0, y: 0, carry: false, h: 0 } },
      store: { online: true }, P: { look: {} }, state: 'online', menuT: 0, rsel: 0, room: null, battle: null, visiting: null, tour: false, DI: 0, D: { nameK: 'dDown' }, info: null,
      net: { publish: (ev) => sent.push(ev), sub: (id, f, on) => { subs[id] = { f, on }; }, unsub: (id) => { delete subs[id]; } },
      BTGNet: { pubKey: () => 'mine', verifyEvent: (ev) => ev.sig !== 'bad', makeEvent: (sk, kind, tags, content) => ({ kind, tags, content }) },
      ident: () => 'k', persist: () => undefined, sfx: () => undefined, toast: () => undefined, tr: (k) => k,
      showInfo: (o) => { scope.info = o; }, genCode: () => '12345', weekNum: () => 2900, themeNow: () => 4,
      started: [], startBattle: (n, mode) => { scope.started.push({ id: n.id, mode }); },
      Date: { now: () => scope.clock },
      clock: now,
      Math,
    };
    const proxy = new Proxy(scope, {
      has: () => true,
      get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : globalThis[k]),
      set: (t, k, v) => {
        t[k] = v;
        return true;
      },
    });
    const api = new Function('scope', `with (scope) { ${code}; return { ${names.join(', ')} }; }`)(proxy);
    return { scope, api, sent, subs };
  };
  return { CHARTS, consts, make };
}
