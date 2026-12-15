// Scripted visits to the six Downtown places. run2d() plays them through the 2D game's own code
// (places2d in parity2d.mjs); the outcomes are stored in the committed fixture, and
// test/unit/places.test.ts plays the same visits through the VR rules and compares.
//
// A step is { place, act, ... }: `rand` are the random numbers the action uses (in the 2D order),
// `day` is the day number, `open` re-opens the place first with `openRand` (the 2D openSpot draws
// one number for Cody's offer, and the board three more for a new board).

const D = 20000;

export const STEPS = [
  // Miner's hut: quick finds make it harder, slow ones easier; 12 rolls a day; pay halves with height.
  { place: 'hut', act: 'set', day: D, coins: 0, height: 0 },
  { place: 'hut', act: 'roll', day: D, rand: [0.05] },
  { place: 'hut', act: 'roll', day: D, rand: [0.9] },
  { place: 'hut', act: 'roll', day: D, rand: [0.1] },
  ...[0.95, 0.8, 0.7, 0.6, 0.5, 0.45].map((x) => ({ place: 'hut', act: 'roll', day: D, rand: [x] })),
  { place: 'hut', act: 'roll', day: D, rand: [0.12] },
  { place: 'hut', act: 'set', day: D, height: 20 },
  { place: 'hut', act: 'roll', day: D, rand: [0.0] },
  { place: 'hut', act: 'roll', day: D, rand: [0.99] },
  { place: 'hut', act: 'roll', day: D, rand: [0.0] },
  { place: 'hut', act: 'set', day: D + 1, height: 45 },
  { place: 'hut', act: 'roll', day: D + 1, rand: [0.01] },
  { place: 'hut', act: 'set', day: D + 1, height: 61 },
  { place: 'hut', act: 'roll', day: D + 1, rand: [0.02] },
  // Buried chest.
  { place: 'chest', act: 'set', day: D, coins: 19 },
  { place: 'chest', act: 'bury', day: D, rand: [] },
  { place: 'chest', act: 'set', day: D, coins: 45 },
  { place: 'chest', act: 'bury', day: D, rand: [0.1, 0.9, 0.5, 0.3] },
  { place: 'chest', act: 'dig', day: D, entry: [0, 7, 4, 3] },
  { place: 'chest', act: 'dig', day: D, entry: [0, 7, 4, 2] },
  { place: 'chest', act: 'bury', day: D, rand: [0.99, 0.0, 0.25, 0.75] },
  { place: 'chest', act: 'give', day: D },
  { place: 'chest', act: 'bury', day: D, rand: [0.6, 0.6, 0.6, 0.6] },
  // Two-key vault: keys = 1 (you) + companion + node.
  { place: 'vault', act: 'open', day: D, keys: 1 },
  { place: 'vault', act: 'open', day: D, keys: 2 },
  { place: 'vault', act: 'open', day: D, keys: 3 },
  { place: 'vault', act: 'open', day: D + 1, keys: 2 },
  // Lightning kiosk.
  { place: 'kiosk', act: 'set', day: D, coins: 3 },
  { place: 'kiosk', act: 'slow', day: D },
  { place: 'kiosk', act: 'set', day: D, coins: 30 },
  { place: 'kiosk', act: 'slow', day: D },
  { place: 'kiosk', act: 'finish', day: D },
  { place: 'kiosk', act: 'lane', day: D },
  ...[1, 2, 3, 4, 5].map(() => ({ place: 'kiosk', act: 'fast', day: D })),
  { place: 'kiosk', act: 'close', day: D },
  { place: 'kiosk', act: 'set', day: D, coins: 12 },
  { place: 'kiosk', act: 'lane', day: D },
  { place: 'kiosk', act: 'set', day: D, coins: 13 },
  { place: 'kiosk', act: 'lane', day: D },
  { place: 'kiosk', act: 'fast', day: D },
  { place: 'kiosk', act: 'close', day: D },
  // Notice board: a new board on opening and after each right pick; 2 coins three times a day.
  { place: 'board', act: 'open', day: D, openRand: [0.5, 0.2, 0.4, 0.7] },
  { place: 'board', act: 'pick', day: D, note: 0, rand: [] },
  { place: 'board', act: 'pick', day: D, note: 1, rand: [0.3, 0.9, 0.1] },
  { place: 'board', act: 'pick', day: D, note: 2, rand: [0.8, 0.5, 0.5] },
  { place: 'board', act: 'pick', day: D, note: 1, rand: [0.01, 0.0, 0.99] },
  { place: 'board', act: 'pick', day: D, note: 0, rand: [0.6, 0.6, 0.6] },
  { place: 'board', act: 'open', day: D + 1, openRand: [0.1, 0.5, 0.1, 0.1] },
  { place: 'board', act: 'pick', day: D + 1, note: 0, rand: [0.2, 0.2, 0.2] },
  // Copycat Cody: one answer a day; the third no is a badge; yes costs coins or the chest.
  { place: 'cody', act: 'set', day: D, coins: 7 },
  { place: 'cody', act: 'open', day: D, openRand: [0.1] },
  { place: 'cody', act: 'yes', day: D },
  { place: 'cody', act: 'open', day: D + 1, openRand: [0.5] },
  { place: 'cody', act: 'yes', day: D + 1 },
  { place: 'cody', act: 'set', day: D + 2, coins: 40 },
  { place: 'cody', act: 'open', day: D + 2, openRand: [0.9] },
  { place: 'cody', act: 'yes', day: D + 2 },
  { place: 'cody', act: 'open', day: D + 3, openRand: [0.5] },
  { place: 'cody', act: 'yes', day: D + 3 },
  ...[4, 5, 6, 7].flatMap((k) => [
    { place: 'cody', act: 'open', day: D + k, openRand: [0.3] },
    { place: 'cody', act: 'no', day: D + k },
  ]),
];

const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

/** Plays the steps through the 2D game. Returns one outcome per step. */
export function run2d(sim) {
  const save = { coins: 0, blocks: 10, node: { h: 0, pend: 0 }, fun: {} };
  sim.scope.save = save;
  sim.scope.store.chest = null;
  const out = [];
  let open = null;
  const visit = (id, rand) => {
    if (open === id && !rand) return;
    sim.random(...(rand ?? (id === 'board' ? [0.5, 0.5, 0.5, 0.5] : [0.5])));
    sim.openSpot(sim.spot(id));
    open = id;
  };
  const opt = (text, arg) => {
    const o = sim.sp.opts().find((x) => x.t[0] === text && (arg === undefined || x.t[1] === arg));
    if (!o) throw new Error(`no option ${text} at ${sim.sp.id}: ${JSON.stringify(sim.sp.opts().map((x) => x.t))} chest ${JSON.stringify(sim.scope.store.chest)}`);
    o.f();
  };
  for (const s of STEPS) {
    sim.setNow(s.day * 86400000 + 3600000);
    sim.clearMsg();
    if (s.act === 'set') {
      if (s.coins !== undefined) save.coins = s.coins;
      if (s.height !== undefined) save.node.h = s.height;
    } else {
      visit(s.place, s.act === 'open' ? s.openRand : null);
      sim.random(...(s.rand ?? []));
      const sp = sim.sp;
      if (s.act === 'roll') opt('hutRoll');
      else if (s.act === 'bury') {
        opt('chestBury');
        if (sim.sp.show) opt('chestNoted');
      } else if (s.act === 'dig') {
        sp.ent = s.entry.slice();
        opt('chestDig');
      } else if (s.act === 'give') opt('chestGive');
      else if (s.act === 'open' && s.place === 'vault') {
        sim.scope.save.pet = s.keys >= 2 ? 1 : 0;
        sim.scope.save.node.d = s.keys >= 3 ? 0 : 1;
        opt('vaultOpen');
      } else if (s.act === 'slow') opt('laneBuySlow');
      else if (s.act === 'finish') {
        sim.setNow(sp.wait + 1);
        sp.draw(0);
      } else if (s.act === 'lane') opt('laneOpen');
      else if (s.act === 'fast') opt('laneBuyFast');
      else if (s.act === 'close') opt('laneClose');
      else if (s.act === 'pick') opt('boardPick', s.note + 1);
      else if (s.act === 'yes') opt('codyYes');
      else if (s.act === 'no') opt('codyNo');
    }
    sim.drain();
    const msg = sim.msg ? { ok: sim.msgOk, key: sim.msg[0], args: sim.msg.slice(1) } : null;
    out.push({
      msg, coins: save.coins, blocks: save.blocks, pending: save.node.pend, fun: clone(save.fun), chest: clone(sim.scope.store.chest),
      board: s.place === 'board' && sim.sp ? { seed: sim.sp.seed, bad: sim.sp.bad, flip: sim.sp.flip } : null,
      offer: s.place === 'cody' && sim.sp ? sim.sp.offer : null,
    });
  }
  return out;
}
