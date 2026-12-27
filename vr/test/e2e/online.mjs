// End-to-end checks for 0.8.0 "Online": online play is off by default and opens no socket while off;
// the content security policy names only the game's relays; switching it on needs the notice for
// grown-ups; two players (and a 2D player) share a dance room through a LOCAL test relay; scores,
// medals, a rematch, leaving; leaderboards; a build shared and visited by code; a relay that drops
// mid-song; hostile input; the keypad and the room scoreboard in emulated VR, with the budgets.
// Nothing here ever reaches a public relay: run.mjs wraps every page's WebSocket so that only
// 127.0.0.1 can be reached, and the app under /online/ has its policy pointed at the local relay.
// Run alone: E2E_ONLY=online (E2E_PART=off|migrate|room|mixed|lb|drop|hostile|vr picks one part).

import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The 2D game's own net.js signs the fake members and the hostile input (Node has the secure random source it needs).
const N = createRequire(import.meta.url)('../../src/net/vendor/net.cjs');
const LOOK = [1, 2, 3, 4, 5];
/** A signed room state from a fake member, as the 2D roomSend writes it. */
function roomEvent(sk, code, o, at = Math.floor(Date.now() / 1000)) {
  return N.makeEvent(sk, 30078, [['d', `btg1:r:${code}`], ['t', `btg1-r-${code}`]], JSON.stringify({ v: 1, n: 5, l: LOOK, p: 0, h: 0, g: 0, st: 'lobby', c: 0, s: 0, m: 0, t: 0, e: 0, ec: 0, ...o }), at);
}

const RELAYS = ['wss://relay.primal.net', 'wss://relay.ditto.pub', 'wss://relay.coinos.io'];
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src wss://relay.primal.net wss://relay.ditto.pub wss://relay.coinos.io; base-uri 'none'; form-action 'none'";

export async function onlineTests(h) {
  const { newPage, play, snap, shot, check, sleep, waitFor, aim, base, onlineBase, relay, BUDGET, iwerBundle, vrDoneCreator } = h;
  const on = (page) => page.evaluate(() => window.__btg.online());
  const act = (page, id) => page.evaluate((i) => window.__btg.act(i), id);
  const sockets = (page) => page.evaluate(() => window.__ws.slice());

  /** Desktop: the menu, then the Online page. */
  const openOnline = async (page) => {
    await page.keyboard.press('Escape');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
    await page.click('[data-id="menu:online"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'online');
  };

  /** Desktop: switches online play on through the notice (the only way it can be switched on). */
  const switchOn = async (page) => {
    await openOnline(page);
    await page.click('[data-id="on:on"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'onlineNotice');
    await page.click('[data-id="on:yes"]');
    await waitFor(page, () => window.__btg.online().connected > 0, undefined, 15000);
  };

  /** Desktop: types a code on the keypad and presses OK. */
  const typeCode = async (page, code) => {
    for (const d of code) await page.click(`[data-id="key:${d}"]`);
    await page.click('[data-id="key:ok"]');
  };

  /** Desktop: plays the room's song with the arrow keys (hitting every `every`-th note). */
  const autoKeys = (page, every = 1) => page.evaluate((k) => {
    const codes = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
    const done = new Set();
    const tick = () => {
      const s = window.__btg.snapshot();
      if (!s.battle || s.battleResult) return;
      const { time, notes } = window.__btg.battleNotes();
      notes.forEach((n, i) => {
        if (n.state !== 0 || done.has(i) || n.t - time > 0.25) return;
        done.add(i);
        if (i % k !== 0) return;
        setTimeout(() => {
          const code = codes[n.lane];
          window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
        }, Math.max(0, (n.t - window.__btg.battleNotes().time) * 1000));
      });
      setTimeout(tick, 15);
    };
    tick();
  }, every);

  // ---------- off by default: no socket, and the policy names only the relays ----------
  async function offTest() {
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await page.goto(base);
    await page.waitForSelector('.start-box h1');
    const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'));
    check('the shipped page allows connections only to the three game relays over wss', csp === CSP, csp);
    await play(page);
    await sleep(800);
    const s0 = await on(page);
    check('online play is off for a new player', s0.on === false && s0.hasKey === false);
    await openOnline(page);
    await shot(page, 'o1-online-off');
    await page.click('[data-id="on:roomNew"]').catch(() => undefined);
    await page.click('[data-id="nav:back"]');
    await page.click('[data-id="menu:freeplay"]');
    await page.click('[data-id="nav:back"]');
    await page.click('[data-id="menu:resume"]');
    await page.keyboard.down('KeyW');
    await sleep(800);
    await page.keyboard.up('KeyW');
    // Buttons that need online play refuse while it is off.
    for (const id of ['on:roomNew', 'on:lb', 'on:share', 'on:visit', 'lb:send', 'room:start']) await act(page, id);
    await sleep(500);
    const ws = await sockets(page);
    const s1 = await on(page);
    check('with online play off, not one WebSocket is constructed (WebSocket instrumented)', ws.length === 0 && s1.opened === 0 && s1.sockets === 0, `${ws.length} constructed`);
    // The policy itself blocks any other address, even localhost.
    const blocked = await page.evaluate(() => new Promise((resolve) => {
      let seen = false;
      document.addEventListener('securitypolicyviolation', (e) => {
        if (e.violatedDirective.startsWith('connect-src')) seen = true;
      });
      try {
        const w = new WebSocket('ws://127.0.0.1:9');
        w.onerror = () => setTimeout(() => resolve(seen), 200);
      } catch {
        resolve(true);
      }
      setTimeout(() => resolve(seen), 1500);
    }));
    check('the page\'s policy blocks a socket to any other address (localhost tried)', blocked === true);
    // That refusal is the browser's own console error, expected here.
    for (let i = errors.length - 1; i >= 0; i--) if (errors[i].includes('ws://127.0.0.1:9')) errors.splice(i, 1);
    // With online play on in the shipped build, it would open exactly the three relays (the wrapper
    // stops these before any connection is made: no test reaches a public relay).
    await page.evaluate(() => {
      window.__ws.length = 0;
    });
    await openOnline(page);
    await page.click('[data-id="on:on"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === 'onlineNotice');
    await shot(page, 'o2-notice');
    const notice = await page.textContent('#dialogs');
    check('the notice says what is sent, that anyone can read it, and to ask a grown-up', notice.includes('anyone can read') && notice.includes('grown-up') && notice.includes('Never your voice'));
    await page.click('[data-id="on:no"]');
    await sleep(300);
    check('"Not now" leaves online play off, with no socket', !(await on(page)).on && (await sockets(page)).length === 0);
    await page.click('[data-id="on:on"]');
    await page.click('[data-id="on:yes"]');
    await sleep(1500);
    const urls = [...new Set(await sockets(page))].sort();
    check('switched on in the shipped build it would open exactly the three relays, nothing else', JSON.stringify(urls) === JSON.stringify([...RELAYS].sort()), urls.join(' '));
    const key = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
      return s.slots[s.cur].sk;
    });
    check('a signing key is made when online play is switched on, and kept in the save', /^[0-9a-f]{64}$/.test(key ?? ''));
    await page.click('[data-id="on:off"]');
    await sleep(300);
    const s2 = await on(page);
    check('switching off closes every connection at once', !s2.on && s2.sockets === 0 && s2.connected === 0);
    check('no console errors (off test)', errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // ---------- two players in one room, through the local relay ----------
  async function roomTest() {
    const A = await newPage(undefined, { noPointerLock: true });
    const B = await newPage(undefined, { noPointerLock: true });
    for (const x of [A, B]) {
      await x.page.goto(onlineBase);
      await play(x.page);
    }
    await switchOn(A.page);
    await switchOn(B.page);
    check('both players connect to the local relay only', (await sockets(A.page)).every((u) => u === relay.url) && (await sockets(B.page)).every((u) => u === relay.url));
    await A.page.click('[data-id="on:roomNew"]');
    await waitFor(A.page, () => window.__btg.online().room !== null);
    const code = (await on(A.page)).room.code;
    check('creating a room gives a five-digit code', /^[0-9]{5}$/.test(code), code);
    await B.page.click('[data-id="on:roomJoin"]');
    await waitFor(B.page, () => window.__btg.snapshot().overlay === 'keypad');
    await shot(B.page, 'o3-keypad');
    await typeCode(B.page, code);
    await waitFor(B.page, () => window.__btg.online().room?.members === 1, undefined, 15000);
    await waitFor(A.page, () => window.__btg.online().room?.members === 1, undefined, 15000);
    await sleep(400);
    await shot(A.page, 'o4-room-host');
    const ra = (await on(A.page)).room;
    const rb = (await on(B.page)).room;
    check('the host sees the guest, and the guest sees the host marked as host', ra.rows.length === 2 && rb.rows.some((r) => r.host && !r.me));
    // The host chooses a twist (mirror) and the team goal; the guest follows the host's choices.
    await A.page.click('[data-id="room:twist"]');
    await A.page.click('[data-id="room:twist"]');
    await A.page.click('[data-id="room:team"]');
    await waitFor(B.page, () => window.__btg.online().room?.m === 2 && window.__btg.online().room?.t === 1, undefined, 15000);
    check('the guest follows the host\'s twist and team goal', true);
    await B.page.click('[data-id="room:emote"]');
    await waitFor(A.page, () => window.__btg.online().room?.rows.some((r) => !r.me && r.e === 1), undefined, 15000);
    check('a preset emote shows beside the sender\'s name', true);
    // N4: with no room to dance, pressing Start announces nothing and the game number goes back.
    await A.page.evaluate(() => window.__btg.refuseBattles(true));
    const pkA = relay.events().find((e) => e.tags.some((t) => t[1] === `btg1-r-${code}`) && JSON.parse(e.content).h === 1)?.pubkey;
    await A.page.click('[data-id="room:start"]');
    await sleep(3000);
    const hostState = JSON.parse(relay.events().find((e) => e.pubkey === pkA && e.tags.some((t) => t[1] === `btg1-r-${code}`))?.content ?? '{}');
    check('N4: with no room to dance nothing is announced: still the lobby, game 0, and the guest stays put',
      (await on(A.page)).room.g === 0 && (await on(A.page)).room.st === 'lobby' && hostState.st === 'lobby' && hostState.g === 0 && !(await snap(B.page)).battle, JSON.stringify(hostState));
    await A.page.evaluate(() => window.__btg.refuseBattles(false));
    if ((await snap(A.page)).overlay !== 'room') await act(A.page, 'on:room');
    // Start: the host's song starts, the guest follows on the host's game number.
    await A.page.click('[data-id="room:start"]');
    await waitFor(A.page, () => window.__btg.snapshot().battle);
    await waitFor(B.page, () => window.__btg.snapshot().battle, undefined, 15000);
    check('the host starts the song and the guest\'s song starts too', true);
    await autoKeys(A.page, 1);
    await autoKeys(B.page, 2);
    await waitFor(A.page, () => window.__btg.online().room?.rows.some((r) => !r.me && r.s > 0), undefined, 30000).catch(() => null);
    const live = (await on(A.page)).room;
    check('live-ish scores: the host sees the guest\'s score during the song', live.rows.some((r) => !r.me && r.s > 0 && r.st === 'play'));
    check('the room scoreboard stands beside the battle board', (await on(A.page)).board === true);
    await shot(A.page, 'o5-room-battle');
    await waitFor(A.page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await waitFor(B.page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await waitFor(A.page, () => window.__btg.online().room?.rows.every((r) => r.st === 'done'), undefined, 20000);
    const done = (await on(A.page)).room;
    check('results: both finished, gold for the higher score and silver for the other', done.rows[0].medal === 1 && done.rows[1].medal === 2 && done.rows[0].s >= done.rows[1].s, JSON.stringify(done.rows.map((r) => [r.name, r.s, r.medal])));
    await A.page.keyboard.press('Enter');
    await waitFor(A.page, () => window.__btg.snapshot().overlay === 'room');
    await B.page.keyboard.press('Enter');
    await waitFor(B.page, () => window.__btg.snapshot().overlay === 'room');
    await shot(A.page, 'o6-room-results');
    check('Continue goes back to the room page', true);
    // Rematch.
    await A.page.click('[data-id="room:start"]');
    await waitFor(B.page, () => window.__btg.snapshot().battle && window.__btg.online().room?.g === 2, undefined, 15000);
    check('a rematch starts the next game for both', (await on(A.page)).room.g === 2);
    await waitFor(A.page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await waitFor(B.page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await A.page.keyboard.press('Enter');
    await B.page.keyboard.press('Enter');
    await waitFor(B.page, () => window.__btg.snapshot().overlay === 'room');
    // Leave: two presses from the menu (Go offline) or the room's own button.
    await B.page.click('[data-id="room:leave"]');
    await waitFor(B.page, () => window.__btg.online().room === null && window.__btg.snapshot().activity === 'none');
    check('the guest leaves the room and can do other things again', true);
    await A.page.click('[data-id="room:leave"]');
    // N5: the signing worker failing closes every connection and says why, never "connected".
    await act(A.page, 'menu:online');
    await A.page.evaluate(() => window.__btg.breakWorker());
    await sleep(500);
    const broken = await on(A.page);
    check('N5: if the signing worker fails, every connection closes and the page says online play cannot send from here',
      broken.noWorker && broken.connected === 0 && broken.sockets === 0 && broken.status === 'Online play needs the game to be opened from a web address, not from a file.', JSON.stringify({ noWorker: broken.noWorker, status: broken.status, sockets: broken.sockets }));
    check('no console errors (room)', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].slice(0, 2).join(' | '));
    await A.context.close();
    await B.context.close();
  }

  // ---------- a 2D player and a VR player in one room, scores both ways, builds both ways ----------
  const twoDUrl = `${base}2d/play.html?relay=${encodeURIComponent(relay.url)}`;
  const hasPlay = existsSync(join(h.root, '..', 'play.html'));

  /** Runs code inside the 2D game (its own functions and state), as a string. */
  const d2 = (page, code) => page.evaluate((c) => window.__2d.e(c), code);
  const wait2d = (page, code, timeout = 15000) => page.waitForFunction((c) => window.__2d && window.__2d.e(c), code, { timeout, polling: 100 });

  /** Opens the 2D game as a fresh player with online play on (its own code, driven from inside it). */
  async function open2d() {
    const x = await newPage();
    await x.page.goto(twoDUrl);
    await x.page.waitForFunction(() => window.__2d && typeof window.BTGNet === 'object');
    await d2(x.page, 'menuT=0;pickProfile(0);save.ni=9;cDone();closePage();save.online=true;save.oc=1;persist();netStart();true');
    await wait2d(x.page, 'netN>0');
    return x;
  }

  /** The 2D game plays its battle by pressing each lane as its note comes (its own lanePress). */
  const auto2d = (page) => d2(page, `window.__auto2d=setInterval(function(){if(!battle)return;var t=clock()-battle.t0,i,n;for(i=0;i<battle.notes.length;i++){n=battle.notes[i];if(!n.hit&&Math.abs(n.t-t)<0.03)lanePress(n.lane);}},8);true`);

  async function mixedTest() {
    if (!hasPlay) {
      console.log('SKIP  mixed 2D and VR room: play.html is not next to the VR app');
      return;
    }
    const V = await newPage(undefined, { noPointerLock: true });
    await V.page.goto(onlineBase);
    await play(V.page);
    await switchOn(V.page);
    const D = await open2d();
    // The 2D player hosts; the VR player joins with the code.
    const code = '24680';
    await d2(D.page, `roomEnter('${code}',true);true`);
    await V.page.click('[data-id="on:roomJoin"]');
    await typeCode(V.page, code);
    await waitFor(V.page, () => window.__btg.online().room?.rows.some((r) => r.host && !r.me), undefined, 15000);
    await wait2d(D.page, 'room&&room.mcount===1');
    check('a VR player joins a 2D player\'s room: each sees the other, the 2D host as host', true);
    // The 2D host picks a song and the mirror twist, then starts; VR follows its game number.
    await d2(D.page, 'room.c=4;room.m=2;roomDirty();true');
    await waitFor(V.page, () => window.__btg.online().room?.c === 4 && window.__btg.online().room?.m === 2, undefined, 15000);
    await d2(D.page, 'roomAct(0);true');
    await waitFor(V.page, () => window.__btg.snapshot().battle, undefined, 15000);
    const vs = await snap(V.page);
    check('the 2D host\'s start starts the VR song, on the 2D song index (Shore\'s first rival)', vs.rival === 's1', String(vs.rival));
    await auto2d(D.page);
    await autoKeys(V.page, 1);
    await waitFor(V.page, () => window.__btg.snapshot().battleResult, undefined, 90000);
    // The 2D result screen waits for its player; Continue is its endBattle(), which sends 'done'.
    await wait2d(D.page, 'battle&&battle.over', 90000);
    await d2(D.page, 'endBattle();true');
    await wait2d(D.page, "room&&room.st==='done'", 20000);
    await waitFor(V.page, () => window.__btg.online().room?.rows.every((r) => r.st === 'done'), undefined, 20000);
    const vr = (await on(V.page)).room;
    const dl = JSON.parse(await d2(D.page, 'JSON.stringify(roomList().map(function(r){return{me:!!r.me,s:r.s,st:r.st};}))'));
    const vMe = vr.rows.find((r) => r.me);
    const v2d = vr.rows.find((r) => !r.me);
    check('scores both ways: VR shows the 2D score and the 2D game shows the VR score', dl.some((r) => !r.me && r.s === vMe.s) && dl.some((r) => r.me && r.s === v2d.s), JSON.stringify({ vr: vr.rows.map((r) => r.s), dl }));
    check('the mirror twist kept the scores comparable (both played the same mirrored chart)', vMe.s > 0 && v2d.s > 0);
    await V.page.keyboard.press('Enter');
    await waitFor(V.page, () => window.__btg.snapshot().overlay === 'room');

    /** Both play the room's song to the end; returns both sides' rows for game g. */
    const playBoth = async (g) => {
      await autoKeys(V.page, 1);
      await waitFor(V.page, () => window.__btg.snapshot().battleResult, undefined, 90000);
      await wait2d(D.page, 'battle&&battle.over', 90000);
      await d2(D.page, 'endBattle();true');
      await waitFor(V.page, (gg) => window.__btg.online().room?.rows.every((r) => r.st === 'done' && r.g === gg), g, 20000).catch(() => null);
      await wait2d(D.page, `roomList().every(function(r){return r.st==='done'&&r.g===${g};})`, 20000).catch(() => null);
      const vrRows = (await on(V.page)).room.rows;
      const dRows = JSON.parse(await d2(D.page, 'JSON.stringify(roomList().map(function(r){return{me:!!r.me,s:r.s,st:r.st,g:r.g};}))'));
      await V.page.keyboard.press('Enter');
      await waitFor(V.page, () => window.__btg.snapshot().overlay === 'room');
      return { vrRows, dRows };
    };
    const bothWays = ({ vrRows, dRows }, g) => {
      const vm = vrRows.find((r) => r.me);
      const vo = vrRows.find((r) => !r.me);
      return vm && vo && vm.g === g && vo.g === g && dRows.some((r) => !r.me && r.s === vm.s && r.g === g) && dRows.some((r) => r.me && r.s === vo.s);
    };

    // N1: a rematch on a shorter song, the 2D player hosting (Sideways Sam's song is shorter than Wavy Wes's).
    await d2(D.page, 'room.c=0;room.m=0;roomAct(0);true');
    await waitFor(V.page, () => window.__btg.snapshot().battle, undefined, 15000);
    check('2D hosting, a rematch on a shorter song starts the VR guest\'s game 2 on that song', (await snap(V.page)).rival === 'r1' && (await on(V.page)).room.g === 2);
    const r2 = await playBoth(2);
    check('2D hosting, after the rematch on the shorter song both sides see both scores of game 2', bothWays(r2, 2), JSON.stringify(r2));
    await V.page.click('[data-id="room:leave"]');
    await d2(D.page, 'clearInterval(window.__auto2d);roomLeave();true');

    // VR hosts, 2D joins: a long song first, then a rematch on a shorter one.
    await V.page.click('[data-id="on:roomNew"]');
    await waitFor(V.page, () => window.__btg.online().room !== null);
    const code2 = (await on(V.page)).room.code;
    for (let i = 0; i < 4; i++) await V.page.click('[data-id="room:song:1"]');
    await d2(D.page, `roomEnter('${code2}',false);true`);
    await wait2d(D.page, 'room&&room.hostPk&&room.mcount===1&&room.c===4');
    await V.page.click('[data-id="room:start"]');
    await wait2d(D.page, "battle&&battle.mode==='room'&&room.c===4");
    check('a 2D player joins a VR player\'s room and follows the VR host\'s start', true);
    await auto2d(D.page);
    const r3 = await playBoth(1);
    const vrScore = r3.vrRows.find((r) => r.me).s;
    // The VR host picks the shorter song while its long song's score stands: what it sends must stay valid.
    const pickedAt = Number(await d2(D.page, 'Date.now()'));
    for (let i = 0; i < 4; i++) await V.page.click('[data-id="room:song:-1"]');
    // The pick itself changes nothing that is sent, so wait for the host's next message after it
    // (the 9 s resend at the latest); the 2D game only records a message it accepted.
    await wait2d(D.page, `room.members[room.hostPk].seen>${pickedAt}`, 20000);
    const seen = JSON.parse(await d2(D.page, `var k=room.hostPk,m=room.members[k];JSON.stringify({c:m.o.c,s:m.o.s,st:m.o.st,age:m.seen-${pickedAt}})`));
    check('N1: the VR host\'s done state after picking a shorter song still names the song danced, and the 2D game accepts it', seen.c === 4 && seen.s === vrScore && seen.st === 'done' && seen.age > 0 && vrScore > 2280, JSON.stringify({ seen, vrScore }));
    await V.page.click('[data-id="room:start"]');
    await wait2d(D.page, "battle&&battle.mode==='room'&&room.c===0&&room.g===2");
    check('VR hosting, the rematch on the shorter song starts the 2D guest on that song', true);
    const r4 = await playBoth(2);
    check('VR hosting, after the rematch on the shorter song both sides see both scores of game 2', bothWays(r4, 2), JSON.stringify(r4));
    await d2(D.page, 'clearInterval(window.__auto2d);roomLeave();true');
    await V.page.click('[data-id="room:leave"]');
    await V.page.keyboard.press('Escape');
    await sleep(300);

    // Leaderboards both ways: the VR best on the 2D board, the 2D best on the VR board.
    await d2(D.page, "pub(NS+':s:r1',NS+'-s-r1',{s:777});true");
    await V.page.evaluate(() => window.__btg.act('menu:online')).catch(() => undefined);
    await waitFor(V.page, () => window.__btg.snapshot().overlay !== null).catch(() => undefined);
    await act(V.page, 'on:lb');
    await waitFor(V.page, () => window.__btg.online().lb?.rows.some((r) => r.s === 777), undefined, 15000).catch(() => null);
    const lbv = (await on(V.page)).lb;
    check('the 2D player\'s best shows on the VR leaderboard (signature checked first)', lbv?.rows.some((r) => r.s === 777 && r.name === 'Jazz'), JSON.stringify(lbv?.rows));
    await shot(V.page, 'o7-leaderboard');
    const scoresBefore = relay.events().filter((e) => e.tags.some((t) => t[1] === 'btg1-s-r1')).length;
    await act(V.page, 'lb:send');
    await sleep(800);
    const scoresAfter = relay.events().filter((e) => e.tags.some((t) => t[1] === 'btg1-s-r1')).length;
    check('a VR player with no best is told to play first, and nothing is sent', (await on(V.page)).note === 'Play the song first to set a score.' && scoresAfter === scoresBefore);
    await V.context.close();
    await D.context.close();
  }

  /** Writes a best score and placed blocks into the VR save (before the page reads it). */
  const seedSave = (page, best, cells) => page.evaluate(({ best, cells }) => {
    const s = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
    const p = s.slots[s.cur];
    p.best.r1 = best;
    p.done.r1 = true;
    p.placed.down = cells;
    localStorage.setItem('blocktown-groove-vr-v1', JSON.stringify(s));
  }, { best, cells });

  async function lbBuildTest() {
    const A = await newPage(undefined, { noPointerLock: true });
    await A.page.goto(onlineBase);
    await play(A.page);
    await A.page.keyboard.press('Escape');
    await waitFor(A.page, () => window.__btg.snapshot().overlay === 'menu');
    await A.page.click('[data-id="menu:exit"]');
    await sleep(500);
    // A small tower on the road south of the spawn (tiles 30 and 31 of row 23), and a best score on Sam's song.
    const cells = [[60, 0, 46], [61, 0, 46], [60, 1, 46], [62, 0, 47]];
    await seedSave(A.page, 1234, cells);
    await A.page.reload();
    await play(A.page);
    await switchOn(A.page);
    await A.page.click('[data-id="on:lb"]');
    await waitFor(A.page, () => window.__btg.snapshot().overlay === 'leaderboard');
    await A.page.click('[data-id="lb:send"]');
    await waitFor(A.page, () => window.__btg.online().lb?.rows.some((r) => r.s === 1234), undefined, 15000).catch(() => null);
    check('a VR best score is sent and comes back on the leaderboard, checked', (await on(A.page)).lb?.rows.some((r) => r.s === 1234));
    const sent = relay.events().filter((e) => e.tags.some((t) => t[1] === 'btg1-s-r1'));
    const fields = sent.map((e) => Object.keys(JSON.parse(e.content)).join(',')).sort();
    check('a score message carries exactly v, n, l, p and s', fields.length > 0 && fields.every((f) => f === 'v,n,l,p,s'), fields.join(' | '));
    if (hasPlay) {
      const D = await open2d();
      await d2(D.page, 'lbI=0;lbLoad();true');
      await wait2d(D.page, 'lbAt=0;lbDirty=true;lbRebuild();lbRows.some(function(r){return r.s===1234;})').catch(() => null);
      check('the VR best shows on the 2D leaderboard (the 2D game checks its signature too)', await d2(D.page, 'lbRows.some(function(r){return r.s===1234&&r.okd===1;})'));
      await D.context.close();
    }
    // Share the build, then visit it from a second VR player.
    await A.page.click('[data-id="on:back"]');
    await A.page.click('[data-id="on:share"]');
    await waitFor(A.page, () => window.__btg.online().shared !== null);
    const code = (await on(A.page)).shared;
    await shot(A.page, 'o8-build-code');
    const build = relay.events().find((e) => e.tags.some((t) => t[1] === `btg1-b-${code}`));
    const content = build ? JSON.parse(build.content) : {};
    check('a build message carries v, n, l, p, d, m (the 2D footprint), k and vb (the 3D cells)', build && Object.keys(content).join(',') === 'v,n,l,p,d,m,k,vb' && content.vb.length === 4 && content.m.every(([, t]) => t === 4), build?.content);
    const B = await newPage(undefined, { noPointerLock: true });
    await B.page.goto(onlineBase);
    await play(B.page);
    await switchOn(B.page);
    const before = await snap(B.page);
    await B.page.click('[data-id="on:visit"]');
    await typeCode(B.page, code);
    // M5: always asked first, with who shared it and the caution; Go back is the button in focus.
    await waitFor(B.page, () => window.__btg.snapshot().overlay === 'visitAsk', undefined, 15000);
    const ask = await B.page.evaluate(() => ({ text: document.querySelector('#dialogs').textContent, focus: document.activeElement?.getAttribute('data-id') }));
    await shot(B.page, 'o8b-visit-ask');
    check('before a visit the maker\'s preset name and the 2D caution are shown, with Go back in focus', ask.text.includes('Dash') && ask.text.includes('If you are not sure, go back.') && ask.focus === 'visit:no', JSON.stringify(ask));
    await B.page.click('[data-id="visit:no"]');
    await sleep(400);
    check('Go back stays home: no visit, no tour', (await on(B.page)).visit === null && !(await snap(B.page)).tour);
    await B.page.click('[data-id="on:visit"]');
    await typeCode(B.page, code);
    await waitFor(B.page, () => window.__btg.snapshot().overlay === 'visitAsk', undefined, 15000);
    await B.page.click('[data-id="visit:yes"]');
    await waitFor(B.page, () => window.__btg.online().visit !== null, undefined, 15000);
    await sleep(500);
    const v = await snap(B.page);
    check('visiting by code shows the build look-only, in its district, as a tour', v.placed === 4 && v.tour === true);
    await shot(B.page, 'o9-visit');
    // Look only: placing and breaking do nothing, and nothing is earned or saved.
    await B.page.evaluate(() => window.__btg.look(Math.PI, -0.6));
    await B.page.mouse.click(640, 360);
    await B.page.mouse.click(640, 360, { button: 'right' });
    await sleep(500);
    const v2 = await snap(B.page);
    const stored = await B.page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'));
      return s.slots[s.cur].placed.down.length;
    });
    check('a visited build can never be edited and earns nothing; the save keeps the player\'s own blocks', v2.placed === 4 && v2.blocks === before.blocks && v2.coins === before.coins && stored === 0);
    await openOnline(B.page);
    await B.page.click('[data-id="on:leave"]');
    await waitFor(B.page, () => window.__btg.online().visit === null && !window.__btg.snapshot().tour, undefined, 10000);
    check('Return to my own city ends the visit', (await snap(B.page)).placed === 0);
    if (hasPlay) {
      // The VR build in the 2D game (its footprint), and a 2D build in VR (one layer per tile).
      const D = await open2d();
      await d2(D.page, `codeFor='visit';code='${code}'.split('').map(Number);codeOk();true`);
      // A VR code has five digits, so the 2D game shows its short-code page first, with Back chosen. Choose the other button.
      await wait2d(D.page, 'visiting!==null||(state==="info"&&!!info&&!info.wait&&!!info.act)');
      await d2(D.page, 'if(!visiting){info.sel=1;info.act();}true');
      await wait2d(D.page, 'visiting!==null');
      check('the 2D game visits the VR build (its footprint, as wooden blocks)', await d2(D.page, 'visiting.m.length>0&&visiting.m.every(function(x){return x[1]===4;})'));
      // Two block tiles on the pavement (row 24) south of the spawn in the 2D save, shared from the 2D game.
      const c2 = await d2(D.page, 'leaveVisit();save.mods={0:{}};save.mods[0][24*60+31]=13;save.mods[0][24*60+32]=4;shareBuild();info.code');
      await openOnline(B.page);
      await B.page.click('[data-id="on:visit"]');
      await typeCode(B.page, c2);
      await waitFor(B.page, () => window.__btg.snapshot().overlay === 'visitAsk', undefined, 15000);
      await B.page.click('[data-id="visit:yes"]');
      await waitFor(B.page, () => window.__btg.online().visit !== null, undefined, 15000);
      await sleep(400);
      check('a 2D build is visited in VR: each block tile as one layer of four cells', (await snap(B.page)).placed === 8, String((await snap(B.page)).placed));
      await D.context.close();
    }
    await A.context.close();
    await B.context.close();
  }

  // ---------- the relay drops in the middle of a song ----------
  async function dropTest() {
    const A = await newPage(undefined, { noPointerLock: true });
    const B = await newPage(undefined, { noPointerLock: true });
    for (const x of [A, B]) {
      await x.page.goto(onlineBase);
      await play(x.page);
      await switchOn(x.page);
    }
    await A.page.click('[data-id="on:roomNew"]');
    await waitFor(A.page, () => window.__btg.online().room !== null);
    const code = (await on(A.page)).room.code;
    await B.page.click('[data-id="on:roomJoin"]');
    await typeCode(B.page, code);
    await waitFor(A.page, () => window.__btg.online().room?.members === 1, undefined, 15000);
    await A.page.click('[data-id="room:start"]');
    await waitFor(B.page, () => window.__btg.snapshot().battle, undefined, 15000);
    await autoKeys(A.page);
    await sleep(2500);
    const head0 = (await snap(A.page)).head;
    relay.refuseFor(8000);
    relay.dropAll();
    await waitFor(A.page, () => window.__btg.online().lost, undefined, 10000);
    await sleep(2700);
    await shot(A.page, 'o10-relay-lost');
    const mid = await snap(A.page);
    check('a dropped relay is shown calmly and the song goes on (still dancing, nobody moved, no menu)', mid.battle && !mid.battleResult && mid.overlay === null && Math.hypot(mid.head.x - head0.x, mid.head.z - head0.z) < 0.01);
    await waitFor(A.page, () => window.__btg.snapshot().battleResult, undefined, 60000);
    await waitFor(A.page, () => window.__btg.online().connected > 0, undefined, 30000).catch(() => null);
    check('the relay comes back by itself after its pause (retries 1.5 s, 3 s, ...)', (await on(A.page)).connected > 0);
    await A.context.close();
    await B.context.close();
  }

  // ---------- hostile input from the relay ----------
  async function hostileTest() {
    const A = await newPage(undefined, { noPointerLock: true });
    await A.page.goto(onlineBase);
    await play(A.page);
    await switchOn(A.page);
    await A.page.click('[data-id="on:roomNew"]');
    await waitFor(A.page, () => window.__btg.online().room !== null);
    const code = (await on(A.page)).room.code;
    const t = `btg1-r-${code}`;
    const good = N.randomKeyHex();
    const ev = roomEvent(good, code, { s: 0 });
    const tamper = { ...ev, content: ev.content.replace('"n":5', '"n":6'), _ok: true };
    // The frame loop's own rate with nothing arriving, then during the flood: in software rendering
    // only the ratio means anything (it shows the flood does not take the frame loop's time).
    const q0 = (await snap(A.page)).frames;
    await sleep(4000);
    const quiet = (await snap(A.page)).frames - q0;
    const frames0 = (await snap(A.page)).frames;
    // A flood: 3,000 events with bad signatures from 3,000 keys, oversized frames, wrong kinds, wrong
    // ranges, text where numbers go, a forged event claiming to be checked, and replays.
    const fakeSig = 'ab'.repeat(64);
    const junk = (sid, i) => JSON.stringify(['EVENT', sid, { ...ev, id: N.toHex(N.sha256(N.utf8(`x${i}`))), pubkey: N.toHex(N.sha256(N.utf8(`k${i}`))), sig: fakeSig }]);
    for (let i = 0; i < 3000; i++) relay.inject(t, (sid) => junk(sid, i));
    await sleep(4000);
    const s = await on(A.page);
    const frames1 = (await snap(A.page)).frames;
    check('a flood of 3,000 forged events: none joins the room, nothing is shown', s.room.members === 0 && s.room.rows.length === 1, JSON.stringify(s.counts));
    check('during the flood the frame loop keeps at least 70 percent of its quiet frame rate (bounded queue, budget per frame, checks in the worker)',
      frames1 - frames0 >= 0.7 * quiet && s.waiting <= 256, `${frames1 - frames0} frames in 4 s of flood against ${quiet} in 4 quiet s (software rendering), queue ${s.waiting}, dropped ${s.dropped}`);
    // Then one of each: an oversized frame, a score out of range, text where a name index goes, the
    // wrong kind, and a forged event that copies a real id and says it was checked ("_ok": true).
    const before = s.counts;
    const dropped0 = s.dropped;
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, { ...ev, content: 'x'.repeat(150000) }]));
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, roomEvent(N.randomKeyHex(), code, { s: 99999999 })]));
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, roomEvent(N.randomKeyHex(), code, { n: 'Hello <b>', st: 'lobby' })]));
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, { ...roomEvent(N.randomKeyHex(), code, {}), kind: 1 }]));
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, tamper]));
    await sleep(2000);
    const s1 = await on(A.page);
    check('oversized, out of range, text for a number and the wrong kind are dropped before any signature check; the forged "_ok" event fails its check',
      s1.dropped - dropped0 >= 1 && s1.counts.malformed - before.malformed >= 3 && s1.counts.badSig - before.badSig >= 1 && s1.room.members === 0,
      JSON.stringify({ dropped: s1.dropped - dropped0, malformed: s1.counts.malformed - before.malformed, badSig: s1.counts.badSig - before.badSig }));
    // A real member, then the same event replayed and an older one: one member, newest state.
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, ev]));
    await waitFor(A.page, () => window.__btg.online().room?.members === 1, undefined, 10000).catch(() => null);
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, ev]));
    relay.inject(t, (sid) => JSON.stringify(['EVENT', sid, roomEvent(good, code, { s: 0, e: 3, ec: 1 }, Math.floor(Date.now() / 1000) - 30)]));
    await sleep(1500);
    const s2 = await on(A.page);
    check('a correctly signed member joins once; a replay and an older state change nothing', s2.room.members === 1 && s2.room.rows.find((r) => !r.me)?.e === 0);
    // Two keys claiming to be host: the guest is warned and nothing starts.
    await A.page.click('[data-id="room:leave"]');
    await A.page.click('[data-id="on:roomJoin"]');
    await typeCode(A.page, '13579');
    await waitFor(A.page, () => window.__btg.online().room !== null);
    relay.inject('btg1-r-13579', (sid) => JSON.stringify(['EVENT', sid, roomEvent(N.randomKeyHex(), '13579', { h: 1 })]));
    relay.inject('btg1-r-13579', (sid) => JSON.stringify(['EVENT', sid, roomEvent(N.randomKeyHex(), '13579', { h: 1 })]));
    await waitFor(A.page, () => window.__btg.online().room?.twoHosts, undefined, 10000).catch(() => null);
    relay.inject('btg1-r-13579', (sid) => JSON.stringify(['EVENT', sid, roomEvent(N.randomKeyHex(), '13579', { h: 1, st: 'play', g: 1 })]));
    await sleep(1500);
    check('two hosts: the guest is warned and no song starts', (await on(A.page)).room.twoHosts && !(await snap(A.page)).battle);
    // L1: a real host is still followed while fresh keys flood the room.
    await A.page.click('[data-id="room:leave"]');
    await A.page.click('[data-id="on:roomJoin"]');
    await typeCode(A.page, '24242');
    await waitFor(A.page, () => window.__btg.online().room !== null);
    const hostKey = N.randomKeyHex();
    relay.inject('btg1-r-24242', (sid) => JSON.stringify(['EVENT', sid, roomEvent(hostKey, '24242', { h: 1 })]));
    await waitFor(A.page, () => window.__btg.online().room?.members === 1, undefined, 10000).catch(() => null);
    // Forged events (bad signatures) from fresh keys, half of them claiming to be host: each must be
    // checked before it could matter, so they compete with the host for the signature checks.
    const forged = roomEvent(N.randomKeyHex(), '24242', { h: 1 });
    let n = 0;
    const floodOnce = () => {
      for (let i = 0; i < 400; i++, n++) {
        const e = { ...forged, id: N.toHex(N.sha256(N.utf8(`f${n}`))), pubkey: N.toHex(N.sha256(N.utf8(`p${n}`))), sig: 'ab'.repeat(64) };
        relay.inject('btg1-r-24242', (sid) => JSON.stringify(['EVENT', sid, e]));
      }
    };
    let started = false;
    for (let round = 0; round < 6 && !started; round++) {
      floodOnce();
      await sleep(1100);
      // The host sends its start between bursts, as a real host republishes.
      relay.inject('btg1-r-24242', (sid) => JSON.stringify(['EVENT', sid, roomEvent(hostKey, '24242', { h: 1, g: 1, st: 'play' }, Math.floor(Date.now() / 1000))]));
      await sleep(900);
      started = (await snap(A.page)).battle;
    }
    const fl = await on(A.page);
    check('during a flood of fresh keys the real host\'s start is still followed (new keys are checked a few at a time, the host always)', started, JSON.stringify(fl.counts));
    check('no console errors (hostile)', A.errors.length === 0, A.errors.slice(0, 2).join(' | '));
    await A.context.close();
  }

  // ---------- emulated VR: switching on, the keypad, a full room, the scoreboard, the budgets ----------
  async function vrTest() {
    const { context, page, errors } = await newPage(iwerBundle());
    await page.goto(onlineBase);
    const vrButton = await page.waitForSelector('[data-act="vr"]', { timeout: 10000 }).catch(() => null);
    if (!vrButton) {
      check('emulated VR is offered', false);
      return;
    }
    await page.click('[data-act="vr"]');
    await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
    await sleep(800);
    await vrDoneCreator(page);
    await sleep(1000);
    check('in the headset with online play off, not one WebSocket is constructed', (await sockets(page)).length === 0 && (await on(page)).opened === 0);
    // A full room: a fake host and eleven more members, each a real signed state from its own key.
    const code = '11223';
    const keys = Array.from({ length: 12 }, () => N.randomKeyHex());
    let g = 0;
    let st = 'lobby';
    const publish = () => keys.forEach((k, i) => relay.plant(roomEvent(k, code, { h: i === 0 ? 1 : 0, g, st, s: st === 'play' ? 100 * i : 0, c: 0 })));
    publish();
    const timer = setInterval(publish, 4000);
    try {
      await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('b-button', 1));
      await sleep(250);
      await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('b-button', 0));
      await waitFor(page, () => window.__btg.snapshot().overlay === 'menu');
      const steps = ['menu:online', 'on:on', 'on:yes'];
      let ok = true;
      for (const id of steps) {
        ok = ok && (await aim(page, 'right', 'vrDialog', id));
        await sleep(300);
      }
      await waitFor(page, () => window.__btg.online().connected > 0, undefined, 15000).catch(() => null);
      check('in the headset, online play is switched on with the controller through the notice', ok && (await on(page)).on);
      ok = await aim(page, 'right', 'vrDialog', 'on:roomJoin');
      await sleep(300);
      await shot(page, 'o11-vr-keypad');
      for (const d of code) ok = ok && (await aim(page, 'right', 'vrDialog', `key:${d}`));
      ok = ok && (await aim(page, 'right', 'vrDialog', 'key:ok'));
      check('the room code is typed on the panel\'s keypad with the controller ray', ok && (await on(page)).room?.code === code);
      await waitFor(page, () => window.__btg.online().room?.members === 12, undefined, 20000).catch(() => null);
      await sleep(1600);
      await shot(page, 'o12-vr-room-full');
      check('a full room: twelve other members listed (the 2D limit), the first host followed', (await on(page)).room.members === 12);
      // The host starts: the VR guest's song starts from the open room page.
      g = 1;
      st = 'play';
      publish();
      await waitFor(page, () => window.__btg.snapshot().battle, undefined, 15000);
      await sleep(3500);
      const view = await page.evaluate(() => window.__btg.inView('roomBoard'));
      check('the room scoreboard hangs beside the battle board, at reading distance and in view', (await on(page)).board && view.visible && view.dist > 1.8 && view.dist < 2.8 && view.off < 50, JSON.stringify(view));
      await shot(page, 'o13-vr-room-battle');
      const st0 = await page.evaluate(() => window.__btg.stats());
      const meshes = await page.evaluate(() => window.__btg.drawList());
      check(`a full room's song in VR within ${BUDGET.vrDrawCalls} draw calls, ${BUDGET.vrTriangles} triangles and ${BUDGET.cpuMsPerFrame} ms of our CPU time`,
        st0.calls <= BUDGET.vrDrawCalls && st0.triangles <= BUDGET.vrTriangles && st0.cpuMs <= BUDGET.cpuMsPerFrame,
        `${st0.calls} calls, ${st0.triangles} triangles, cpu ${st0.cpuMs.toFixed(2)} ms (software GL); visible meshes ${JSON.stringify(meshes)}`);
      // H1: with the room page opened from the menu during the song, the host's next game does not move this guest.
      await page.evaluate(() => {
        window.__btg.act('wrist:menu');
        window.__btg.act('menu:online');
        window.__btg.act('on:room');
      });
      await waitFor(page, () => window.__btg.snapshot().overlay === 'room');
      g = 2;
      publish();
      await sleep(2500);
      const mid = await on(page);
      check('a guest dancing game 1 with the room page open is not moved to the host\'s game 2', mid.room.g === 1 && mid.room.st === 'play' && (await snap(page)).battle, JSON.stringify({ g: mid.room.g, st: mid.room.st }));
      await page.evaluate(() => window.__btg.act('menu:resume'));
      await sleep(300);
      // Two presses from the wrist: Menu, then Go offline. The song goes on alone.
      ok = await aim(page, 'right', 'wrist', 'wrist:menu');
      ok = ok && (await aim(page, 'right', 'vrDialog', 'menu:offline'));
      await sleep(300);
      const off = await on(page);
      check('two presses from the wrist (Menu, Go offline) leave the room and close every connection', ok && !off.on && off.room === null && off.sockets === 0);
      ok = await aim(page, 'right', 'vrDialog', 'menu:resume');
      await sleep(500);
      check('the song goes on alone after going offline', (await snap(page)).battle);
      check('no console errors (VR online)', errors.length === 0, errors.slice(0, 2).join(' | '));
    } finally {
      clearInterval(timer);
      await context.close();
    }
  }

  // ---------- a real 0.7.0 save is converted once, with a backup, online play off ----------
  async function migrateTest() {
    const real = readFileSync(join(h.root, 'test/fixtures/save-0.7.0.json'), 'utf8').trim();
    const { context, page, errors } = await newPage(undefined, { noPointerLock: true });
    await page.goto(`${base}blank`);
    await page.evaluate((t) => localStorage.setItem('blocktown-groove-vr-v1', t), real);
    await page.goto(base);
    await page.waitForSelector('.start-box h1');
    await sleep(500);
    const st = await page.evaluate(() => {
      const keys = Object.keys(localStorage);
      const backup = keys.find((k) => k.startsWith('blocktown-groove-vr-v1-backup-'));
      return { save: JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')), backup: backup ? localStorage.getItem(backup) : null };
    });
    const old = JSON.parse(real);
    check('a real 0.7.0 save is converted to format 7 once, its original text backed up first, online play off and no key',
      st.save.fmt === 7 && st.backup === real && st.save.slots[0].settings.online === false && st.save.slots[0].sk === null
      && JSON.stringify(st.save.slots[0].placed) === JSON.stringify(old.slots[0].placed) && st.save.slots[0].settings.turn === old.slots[0].settings.turn);
    await play(page);
    check('the converted player plays with no socket', (await sockets(page)).length === 0 && errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  const part = process.env.E2E_PART;
  const want = (p) => !part || part === p;
  if (want('off')) await offTest();
  if (want('migrate')) await migrateTest();
  if (want('room')) await roomTest();
  if (want('mixed')) await mixedTest();
  if (want('lb')) await lbBuildTest();
  if (want('drop')) await dropTest();
  if (want('hostile')) await hostileTest();
  if (want('vr')) await vrTest();
}
