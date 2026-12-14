// Reads rules and data straight out of the 2D game (../play.html), so the VR port can be checked
// against it. Used by the unit tests and by scripts/make-parity-fixture.mjs, which stores the
// result in test/fixtures/downtown-parity.json so the checks still run without play.html.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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

export function load2d() {
  const src = readFileSync(PLAY_PATH, 'utf8');
  const T = 32;
  const corner = (bx, by) => ({ x: (10 * bx - 4) * T + 16, y: (9 * by - 3) * T + 16 });
  const core = new Function(`var MW=60,MH=44,BPM=112,BEAT=60/BPM;
    ${fn(src, 'RNG')}
    ${fn(src, 'genDown')}
    ${fn(src, 'genNotes')}
    return { genDown: genDown, genNotes: genNotes, BEAT: BEAT };`)();
  const dist = evalWith(balanced(src, 'var DIST=[', '['), { T, corner });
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

  return {
    src,
    L,
    genDown: core.genDown,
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
    itemColors: Object.fromEntries([...o.down.items, ...o.SHOP.map((s) => s[0])].map((k) => [k, o.ICOL[k]])),
    coinCap: o.coinCap,
    winCoins: o.winCoins,
    newSlotBlocks: o.newSlotBlocks,
    zone: o.zone,
    delivery: o.delivery,
    nodeTriggers: o.nodeTriggers,
    freeplayNodeGrade: o.freeplayNodeGrade,
    gradeCuts: o.gradeCuts,
  };
}
