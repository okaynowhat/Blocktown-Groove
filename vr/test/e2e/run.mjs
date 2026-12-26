// End-to-end checks in headless Chromium: desktop play and saving, a full dance battle and the
// node, and an emulated VR session (IWER). Screenshots go to test-results/ (or $E2E_OUT).
// Run after a build: npm run e2e
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { downtownTests } from './downtown.mjs';
import { placesTests } from './places.mjs';
import { academyTests } from './academy.mjs';
import { vehicleTests } from './vehicles.mjs';
import { districtTests } from './districts.mjs';
import { district7Tests } from './districts7.mjs';
import { onlineTests } from './online.mjs';
import { accessTests } from './access.mjs';
import { startRelay } from '../relay.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = join(root, 'dist');
const out = process.env.E2E_OUT ?? join(root, 'test-results');
await mkdir(out, { recursive: true });

// Playwright is used from the machine's global install (it is not a project dependency).
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// Online play is tested against this relay on 127.0.0.1 only (test/relay.mjs), never a public one.
const relay = await startRelay(0);
const twoD = join(root, '..');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  // /online/ is the built app with its content security policy pointed at the local test relay
  // instead of the public relays (a meta policy cannot be widened at run time, so the test serves
  // its own copy); / is the build exactly as it ships.
  const online = path.startsWith('/online/');
  if (online) path = path.slice('/online'.length);
  // /2d/ serves the 2D game (play.html and net.js only) for the mixed 2D and VR room.
  const is2d = path === '/2d/play.html' || path === '/2d/net.js';
  const file = is2d ? join(twoD, path.slice(4)) : join(dist, path.endsWith('/') ? `${path}index.html` : path);
  try {
    let body = await readFile(file);
    // The 2D game's code runs inside one function; the test reaches into it with a direct eval added
    // at its end (only in this test server's copy), so the mixed tests drive the real 2D code.
    if (is2d && file.endsWith('play.html')) {
      const src = body.toString('utf8');
      const at = src.lastIndexOf('})();');
      body = Buffer.from(`${src.slice(0, at)}window.__2d={e:function(s){return eval(s);}};\n${src.slice(at)}`);
    }
    if (online && file.endsWith('index.html')) {
      body = Buffer.from(body.toString('utf8').replace(/connect-src [^;]+;/, `connect-src ${relay.url};`));
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const onlineBase = `${base}online/?relay=${encodeURIComponent(relay.url)}`;
const VERSION = readFileSync(join(root, 'VERSION'), 'utf8').trim();

/**
 * Budgets the checks enforce. Draw calls and triangles are what three.js reports for one frame
 * (both eyes in VR). cpuMsPerFrame is our own JavaScript and draw submission per frame, measured in
 * this headless browser. Tightened in 0.9.0 to just above the most any check measured (VR 50 draw
 * calls and 51,080 triangles, the Coral Deep event; desktop 21 calls and 25,534 triangles, the
 * same event; before: 60, 80,000, 30 and 40,000). The CPU budget stays at 4 ms (the most measured is
 * 2.1 ms, but software rendering here sometimes stalls a single reading past 3 ms).
 */
const BUDGET = {
  vrDrawCalls: 54,
  vrTriangles: 56_000,
  desktopDrawCalls: 24,
  desktopTriangles: 28_000,
  cpuMsPerFrame: 4,
  /** Texture bytes uploaded per judged note during a battle (the old score board re-uploaded 2.35 MB; 216 kB measured in 0.9.0, 400 kB before). */
  battleUploadBytesPerNote: 300_000,
  /** Texture bytes uploaded while the pointer sweeps across menu buttons (hover must not redraw). */
  hoverUploadBytes: 0,
  /** Texture bytes uploaded per GO press in a lesson: at most one board upload (893 x 788 x 4). */
  academyUploadBytesPerPress: 2_820_000,
  /** JavaScript heap left behind per frame on a screen (0.9.0; measured 4 to 9 kB, the middle of five readings counts). */
  allocBytesPerFrame: 20_000,
};

/** Counts texture uploads (bytes as width x height x 4) by wrapping the WebGL upload calls. */
function countUploads() {
  window.__up = { n: 0, bytes: 0 };
  for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
    for (const name of ['texImage2D', 'texSubImage2D']) {
      const orig = P[name];
      P[name] = function (...a) {
        const src = a[a.length - 1];
        if (src && src.width) {
          window.__up.n++;
          window.__up.bytes += src.width * src.height * 4;
        }
        return orig.apply(this, a);
      };
    }
  }
}

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function waitFor(page, fn, arg, timeout = 10000) {
  return page.waitForFunction(fn, arg, { timeout, polling: 50 });
}

// The repeatable software path is the default. Hardware qualification must opt
// in and verify the actual renderer, since a GPU request can still fall back.
const accelerated = process.env.E2E_GPU === '1';
const launchBrowser = (extra = []) => chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--autoplay-policy=no-user-gesture-required', ...(accelerated
    ? ['--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), ...extra],
});
const browser = await launchBrowser();

async function verifyRenderer(instance, label) {
  const probe = await instance.newPage();
  const renderer = await probe.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  });
  await probe.close();
  console.log(`Chromium ${instance.version()} · ${renderer || 'unidentified renderer'} · ${label}`);
  if (accelerated && (!renderer || /swiftshader|llvmpipe|softpipe|software|basic render|warp/i.test(renderer))) {
    throw Error('Accelerated run requires an identified hardware WebGL2 renderer');
  }
}

/**
 * Every page's WebSocket is wrapped: each construction is recorded in window.__ws, and an address
 * that is not this machine never connects (it fails at once, as a blocked relay would), so no test
 * can reach a public relay even by mistake.
 */
function guardSockets() {
  const Real = window.WebSocket;
  window.__ws = [];
  function Guarded(url, protocols) {
    const u = String(url);
    window.__ws.push(u);
    if (!/^ws:\/\/127\.0\.0\.1:\d+$/.test(u)) {
      const fake = { url: u, readyState: 3, send() {}, close() {}, onopen: null, onmessage: null, onclose: null, onerror: null };
      setTimeout(() => {
        fake.onerror?.(new Event('error'));
        fake.onclose?.(new Event('close'));
      }, 0);
      return fake;
    }
    return protocols === undefined ? new Real(u) : new Real(u, protocols);
  }
  Guarded.prototype = Real.prototype;
  Object.assign(Guarded, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
  window.WebSocket = Guarded;
}

/** A fresh page that records console errors and network requests to other origins. */
async function newPage(init, { noPointerLock = false, uploads = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(guardSockets);
  const page = await context.newPage();
  const errors = [];
  const foreign = [];
  const watch = (p) => {
    p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => { if (!r.url().startsWith(base)) foreign.push(r.url()); });
  };
  context.on('page', watch);
  watch(page);
  if (uploads) await page.addInitScript(countUploads);
  if (init) await page.addInitScript({ path: init });
  // Headless Chromium renders very slowly while the pointer is locked, which would spoil the
  // battle timing. These pages behave like a browser that refuses pointer lock, which also
  // exercises the free-mouse fallback (drag to look, click to build).
  if (noPointerLock) await page.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); });
  return { context, page, errors, foreign };
}

const snap = (page) => page.evaluate(() => window.__btg.snapshot());
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });

async function play(page) {
  await page.waitForSelector('[data-act="screen"]');
  await page.click('[data-act="screen"]');
  await waitFor(page, () => window.__btg.snapshot().mode === 'play');
  await sleep(300);
  // A new player starts in the look creator; accept the look it offers.
  if ((await snap(page)).overlay === 'creator') {
    await page.click('[data-id="look:done"]');
    await waitFor(page, () => window.__btg.snapshot().overlay === null);
  }
}

/** In VR, a new player starts in the look creator: press Done on it with the controller. */
async function vrDoneCreator(page) {
  if ((await snap(page)).overlay !== 'creator') return true;
  const ok = await aim(page, 'right', 'vrDialog', 'look:done');
  await page.evaluate(() => window.__iwer.controllers.right.quaternion.set(0, 0, 0, 1));
  await sleep(200);
  return ok && (await snap(page)).overlay === null;
}

/** Presses a button on an emulated controller ('a-button', 'b-button', 'y-button', 'trigger' ...). */
async function press(page, hand, button) {
  await page.evaluate(({ hand, button }) => window.__iwer.controllers[hand].updateButtonValue(button, 1), { hand, button });
  await sleep(250);
  await page.evaluate(({ hand, button }) => window.__iwer.controllers[hand].updateButtonValue(button, 0), { hand, button });
  await sleep(250);
}

/**
 * Points an emulated controller at a button on a VR panel: aims from the hand to the button's
 * centre, then searches a little around that aim until the game reports the button as hovered.
 * With pull set, pulls the trigger. `at` holds the hand somewhere else than the default (rig space).
 * Returns false if the button could not be hovered.
 */
async function aim(page, hand, panel, id, pull = true, at = null) {
  return page.evaluate(async ({ hand, panel, id, pull, at }) => {
    const c = window.__iwer.controllers[hand];
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const from = at ?? { x: hand === 'left' ? -0.15 : 0.15, y: 1.35, z: -0.15 };
    c.position.set(from.x, from.y, from.z);
    const target = window.__btg.buttonInRig(panel, id);
    if (!target) return false;
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const dz = target.z - from.z;
    const yaw0 = Math.atan2(-dx, -dz);
    const pitch0 = Math.atan2(dy, Math.hypot(dx, dz));
    const offsets = [[0, 0]];
    for (const r of [0.04, 0.08, 0.12, 0.18]) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) offsets.push([a, b]);
    for (const [oy, op] of offsets) {
      const y = yaw0 + oy;
      const p = pitch0 + op;
      c.quaternion.set(Math.cos(y / 2) * Math.sin(p / 2), Math.sin(y / 2) * Math.cos(p / 2), -Math.sin(y / 2) * Math.sin(p / 2), Math.cos(y / 2) * Math.cos(p / 2));
      await wait(120);
      if (window.__btg.snapshot().hover === id) {
        if (pull) {
          c.updateButtonValue('trigger', 1);
          await wait(200);
          c.updateButtonValue('trigger', 0);
          await wait(250);
        }
        return true;
      }
    }
    return false;
  }, { hand, panel, id, pull, at });
}

async function enterVr(page) {
  await page.goto(base);
  const vrButton = await page.waitForSelector('[data-act="vr"]', { timeout: 10000 }).catch(() => null);
  if (!vrButton) return false;
  await page.click('[data-act="vr"]');
  await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
  await sleep(800);
  return vrDoneCreator(page);
}

/** Is the start screen visible with its "Play on this screen" button on top and clickable? */
async function startScreenClickable(page) {
  return page.evaluate(() => {
    const b = document.querySelector('[data-act="screen"]');
    if (!b || document.getElementById('start').hidden) return false;
    const r = b.getBoundingClientRect();
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b;
  });
}

let iwerBundle = '';

// ---------- (a) desktop: load, start, move, build, reload ----------
async function desktopTest() {
  const { context, page, errors, foreign } = await newPage();
  await page.goto(base);
  await page.waitForSelector('.start-box h1');
  const originalViewport = page.viewportSize();
  await page.setViewportSize({ width: 980, height: 660 });
  const checkEntry = async lang => {
    const ready = await page.evaluate(() => {
      const start = document.querySelector('#start');
      const note = document.querySelector('#save-note');
      const play = document.querySelector('[data-act="screen"]');
      const guidance = document.querySelector('.safety');
      const box = play.getBoundingClientRect();
      return start.scrollTop === 0 && start.scrollWidth <= start.clientWidth &&
        !document.querySelector('details.comfort').open && guidance.querySelectorAll('li').length === 5 &&
        guidance.getBoundingClientRect().top >= 0 && guidance.getBoundingClientRect().bottom <= note.getBoundingClientRect().top &&
        note.textContent.includes('2D') && note.getBoundingClientRect().bottom <= box.top &&
        play.getAttribute('aria-describedby') === note.id && box.bottom <= innerHeight;
    });
    check(`guidance, separate save and play fit at 980 × 660 (${lang})`, ready && await startScreenClickable(page));
    const title = lang === 'et' ? 'Viimane praam' : 'The Last Ferry';
    check(`the travel ticket begins with ten empty windows (${lang})`, await page.evaluate(expected =>
      !document.querySelector('details.travel').open && document.querySelector('#ticket-title').textContent === expected &&
      document.querySelector('.ticket strong').textContent.includes('0/10') &&
      document.querySelectorAll('.ticket .windows span:not(.lit)').length === 10, title));
  };
  await sleep(800);
  await checkEntry('en');
  await shot(page, 'a1-start-en');
  await page.click('[data-lang="et"]');
  check('start screen switches to Estonian', (await page.textContent('h1')) !== null && (await page.textContent('.safety h2')) === 'Enne mängimist');
  await checkEntry('et');
  await shot(page, 'a2-start-et');
  await page.setViewportSize(originalViewport);
  await page.click('[data-lang="en"]');
  check('start screen shows the version', (await page.textContent('.version')).includes(VERSION), VERSION);

  await play(page);
  const s0 = await snap(page);
  check('desktop play starts at the spawn', s0.mode === 'play' && Math.abs(s0.head.x - 61) < 0.01 && Math.abs(s0.head.z - 43) < 0.01, `pointer lock: ${s0.pointerLocked}`);
  await shot(page, 'a3-city');

  await page.keyboard.down('KeyW');
  await sleep(1000);
  await page.keyboard.up('KeyW');
  const s1 = await snap(page);
  const moved = Math.hypot(s1.head.x - s0.head.x, s1.head.z - s0.head.z);
  check('W walks forward', moved > 0.5 && moved < 4, `${moved.toFixed(2)} m`);

  // Face south (the road; the dance stage north of the spawn is kept clear) and place two blocks.
  // The mouse is parked at the centre first, so the clicks themselves do not turn the view.
  await page.mouse.move(640, 360);
  await sleep(100);
  await page.evaluate(() => window.__btg.warp(30, 21, 30, 25));
  await page.evaluate(() => window.__btg.look(Math.PI, -0.75));
  await sleep(300);
  await page.mouse.click(640, 360);
  await sleep(300);
  await page.evaluate(() => window.__btg.look(Math.PI + 1.0, -0.75));
  await sleep(300);
  await page.mouse.click(640, 360);
  await sleep(400);
  const s2 = await snap(page);
  check('left click places blocks', s2.placed === 2 && s2.blocks === 8, `placed ${s2.placed}, blocks ${s2.blocks}`);
  await page.evaluate(() => window.__btg.look(Math.PI + 0.25, -0.45));
  await sleep(300);
  await shot(page, 'a4-blocks');

  await page.keyboard.press('Escape');
  await sleep(400);
  const s3 = await snap(page);
  check('Esc opens the pause menu', s3.overlay === 'menu');
  await shot(page, 'a5-menu');
  await page.click('[data-id="menu:settings"]');
  await page.click('[data-id="set:move:smooth"]');
  check('settings change from the menu and are saved', (await sleep(400), await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('blocktown-groove-vr-v1') ?? '{}');
    return s.slots?.[s.cur]?.settings?.move;
  })) === 'smooth');
  await shot(page, 'a5b-settings');
  await page.click('[data-id="set:move:teleport"]');
  await page.click('[data-id="nav:back"]');
  await page.click('[data-id="menu:resume"]');
  await sleep(300);
  check('Resume closes the menu', (await snap(page)).overlay === null);

  await sleep(500);
  await page.reload();
  await play(page);
  const s4 = await snap(page);
  check('placed blocks survive a reload', s4.placed === 2 && s4.blocks === 8, `placed ${s4.placed}`);
  await page.evaluate(() => window.__btg.look(Math.PI + 0.25, -0.35));
  await sleep(300);
  await shot(page, 'a6-after-reload');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')));
  check('save is versioned, with three player slots', stored.fmt === 7 && stored.slots.length === 3 && Array.isArray(stored.slots[stored.cur].placed.down));

  // A corrupt save is backed up, never overwritten silently. Close the game first so it
  // cannot save over the test data, then corrupt the save from a blank page on the same origin.
  await page.close();
  const fresh = await context.newPage();
  await fresh.goto(`${base}blank`);
  await fresh.evaluate(() => localStorage.setItem('blocktown-groove-vr-v1', '{oops'));
  await fresh.goto(base);
  return corruptCheck(fresh, context, errors, foreign);
}

async function corruptCheck(page, context, errors, foreign) {
  await page.waitForSelector('.start-box .warn');
  const keys = await page.evaluate(() => Object.keys(localStorage));
  const backup = keys.find((k) => k.startsWith('blocktown-groove-vr-v1-backup-'));
  check('corrupt save is copied to a backup key and the player is told', !!backup
    && (await page.evaluate((k) => localStorage.getItem(k), backup)) === '{oops');
  await shot(page, 'a7-corrupt-save-warning');

  check('no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('no requests to other origins (desktop)', foreign.length === 0, foreign.slice(0, 3).join(' '));
  await context.close();
}

// ---------- (b) desktop: a full dance battle, then the node ----------
async function battleTest() {
  const { context, page, errors } = await newPage(undefined, { noPointerLock: true, uploads: true });
  await page.goto(base);
  await play(page);
  // With pointer lock refused, a click builds straight away (the free-mouse fallback).
  await page.evaluate(() => { window.__btg.warp(30, 21, 30, 25); window.__btg.look(Math.PI, -0.75); });
  await sleep(300);
  await page.mouse.click(640, 360);
  await sleep(400);
  check('without pointer lock a click builds at once', (await snap(page)).placed === 1);
  await page.evaluate(() => window.__btg.warp(18, 15, 16, 15));
  await sleep(400);
  check('Sam offers a battle when the player is near', (await snap(page)).samPanel === true);
  await shot(page, 'b1-near-sam');
  await page.keyboard.press('KeyE');
  await waitFor(page, () => window.__btg.snapshot().battle);

  // The player: reads the upcoming notes from the test hook and presses the matching arrow key
  // when each note is due. It runs inside the page, because a round trip from the test process
  // takes longer than the timing window when the browser renders in software.
  await page.evaluate(() => {
    const codes = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
    const done = new Set();
    const tick = () => {
      const { time, notes } = window.__btg.battleNotes();
      if (!window.__btg.snapshot().battle || window.__btg.snapshot().battleResult) return;
      notes.forEach((n, i) => {
        if (n.state !== 0 || done.has(i) || n.t - time > 0.25) return;
        done.add(i);
        setTimeout(() => {
          const code = codes[n.lane];
          window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
        }, Math.max(0, (n.t - window.__btg.battleNotes().time) * 1000));
      });
      setTimeout(tick, 15);
    };
    tick();
  });
  await waitFor(page, () => window.__btg.battleNotes().notes.filter((n) => n.state !== 0).length >= 4, undefined, 30000);
  // Texture uploads while notes are being judged (M7).
  const judged = () => page.evaluate(() => window.__btg.battleNotes().notes.filter((n) => n.state !== 0).length);
  const j0 = await judged();
  await page.evaluate(() => { window.__up.n = 0; window.__up.bytes = 0; });
  await sleep(6000);
  const up = await page.evaluate(() => window.__up);
  const notesJudged = (await judged()) - j0;
  const perNote = up.bytes / Math.max(1, notesJudged);
  check(`battle score board uploads at most ${BUDGET.battleUploadBytesPerNote / 1000} kB per judged note`, notesJudged > 2 && perNote <= BUDGET.battleUploadBytesPerNote,
    `${(up.bytes / 1e6).toFixed(2)} MB in ${up.n} uploads for ${notesJudged} notes = ${(perNote / 1000).toFixed(0)} kB per note`);
  await shot(page, 'b2-battle');
  await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 40000);
  const after = await page.evaluate(() => window.__btg.battleNotes());
  const hits = after.notes.filter((n) => n.state === 1).length;
  const s = await snap(page);
  check('battle is played to a win (+20 coins and the Neon Cap, worn at once; no build blocks, as in 2D)', s.wins === 1 && s.cap === true && s.wear.cap && s.coins === 20 && s.blocks === 9, `hit ${hits} of ${after.notes.length} notes`);
  check('a win sends a block to the node', s.node.pending === 1);
  await shot(page, 'b3-result');
  await page.keyboard.press('Enter');
  await waitFor(page, () => window.__btg.snapshot().mode === 'play');

  await page.evaluate(() => window.__btg.warp(31, 21, 32, 21));
  await waitFor(page, () => window.__btg.snapshot().nodePanel);
  await sleep(200);
  await shot(page, 'b4-node');
  const n0 = await snap(page);
  const bad = n0.nodeFlaw !== 0;
  // First a wrong call: the game explains and lets the player try again.
  await page.keyboard.press(bad ? 'Digit1' : 'Digit2');
  await sleep(200);
  const n1 = await snap(page);
  check('a wrong call explains and allows a retry', n1.node.pending === 1 && n1.nodeMsg === (bad ? `nodeOops${n0.nodeFlaw}` : 'nodeOopsGood'), `flaw ${n0.nodeFlaw}`);
  await shot(page, 'b5-node-wrong');
  await page.keyboard.press(bad ? 'Digit2' : 'Digit1');
  await sleep(200);
  const n2 = await snap(page);
  check('the right call settles the block', n2.node.pending === 0 && n2.node.height === (bad ? 0 : 1) && n2.node.rejected === (bad ? 1 : 0) && n2.coins === 20);
  await shot(page, 'b6-node-done');
  const stats = await page.evaluate(() => window.__btg.stats());
  check('no console errors (battle)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
  return stats;
}

// ---------- (c) emulated VR with IWER ----------
async function buildIwer() {
  iwerBundle = join(out, 'iwer-bundle.js');
  await build({ entryPoints: [join(root, 'test/e2e/iwer-entry.ts')], bundle: true, format: 'iife', outfile: iwerBundle, logLevel: 'error' });
}

async function xrTest() {
  const { context, page, errors } = await newPage(iwerBundle, { uploads: true });
  await page.goto(base);
  const vrButton = await page.waitForSelector('[data-act="vr"]', { timeout: 10000 }).catch(() => null);
  check('Enter VR is offered when immersive-vr is supported', !!vrButton);
  if (!vrButton) return null;
  // Choose smooth walking: the other hand's stick walks, the main hand still teleports and turns.
  await page.click('details.comfort > summary');
  await page.click('[data-set="move"][data-value="smooth"]');
  check('changing a setting keeps the disclosure open and the selected control focused', await page.evaluate(() =>
    !!document.querySelector('details.comfort[open] [data-set="move"][data-value="smooth"][aria-pressed="true"]:focus')));
  await page.click('details.comfort > summary');
  await shot(page, 'c1-start-with-vr');
  await page.click('[data-act="vr"]');
  await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
  await sleep(800);
  await shot(page, 'c1b-vr-creator');
  check('a new player starts in VR with the look creator, closed with the controller', await vrDoneCreator(page));
  const f0 = (await snap(page)).frames;
  await sleep(1500);
  const s0 = await snap(page);
  check('an emulated immersive session renders frames', s0.frames > f0 + 10, `${s0.frames - f0} frames in 1.5 s`);
  check('both controllers are tracked', s0.controllers.left && s0.controllers.right);
  check('the player starts at the spawn in VR', Math.abs(s0.head.x - 61) < 0.05 && Math.abs(s0.head.z - 43) < 0.05,
    `head ${s0.head.x.toFixed(2)}, ${s0.head.y.toFixed(2)}, ${s0.head.z.toFixed(2)}`);
  await shot(page, 'c2-vr-view');
  const startStats = await page.evaluate(() => window.__btg.stats());
  check(`VR at the start stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
    startStats.calls <= BUDGET.vrDrawCalls && startStats.triangles <= BUDGET.vrTriangles, `${startStats.calls} calls, ${startStats.triangles} triangles`);

  // Teleport: push the right stick forward to aim, release to jump.
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, -1));
  await sleep(500);
  const aiming = await snap(page);
  check('pushing the stick forward shows the teleport arc', aiming.aiming === 'right');
  await shot(page, 'c3-vr-teleport-arc');
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
  await sleep(1200);
  const s1 = await snap(page);
  const jumped = Math.hypot(s1.head.x - s0.head.x, s1.head.z - s0.head.z);
  check('releasing the stick teleports the player', jumped > 1 && !s1.teleporting, `${jumped.toFixed(2)} m`);

  // Snap turn: push right, release.
  const yaw0 = s1.yaw;
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 1, 0));
  await sleep(300);
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
  await sleep(300);
  const s2 = await snap(page);
  let turned = ((yaw0 - s2.yaw) * 180) / Math.PI;
  turned = ((turned % 360) + 540) % 360 - 180;
  check('snap turn turns by the chosen step', Math.abs(turned - 30) < 1, `${turned.toFixed(1)} degrees`);
  await shot(page, 'c4-vr-after-teleport');

  // Smooth walking with the left stick: constant speed, no acceleration.
  const walkStart = Date.now();
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
  await sleep(600);
  const midWalk = await snap(page);
  check('the comfort vignette darkens the edges during smooth walking', midWalk.vignette > 0.3, `vignette ${midWalk.vignette.toFixed(2)}`);
  await shot(page, 'c4b-vr-smooth-vignette');
  await sleep(400);
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
  const walkTime = (Date.now() - walkStart) / 1000;
  await sleep(200);
  const s3 = await snap(page);
  const walked = Math.hypot(s3.head.x - s2.head.x, s3.head.z - s2.head.z);
  check('the other stick walks smoothly (at most 2 m/s) when smooth walking is chosen', walked > 0.5 && walked <= 2 * walkTime + 0.1,
    `${walked.toFixed(2)} m in ${walkTime.toFixed(2)} s`);

  // Menu on the B button.
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('b-button', 1));
  await sleep(300);
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('b-button', 0));
  await sleep(300);
  const menuSnap = await snap(page);
  check('B opens the VR menu panel', menuSnap.overlay === 'menu' && menuSnap.vrDialog === true);
  await shot(page, 'c5-vr-menu');

  // Hovering buttons moves a highlight; it must not redraw or upload any texture (M7).
  await page.evaluate(() => { window.__up.n = 0; window.__up.bytes = 0; });
  let hovered = 0;
  for (const id of ['menu:resume', 'menu:settings', 'menu:language', 'menu:exit', 'menu:settings']) if (await aim(page, 'right', 'vrDialog', id, false)) hovered++;
  const hoverUp = await page.evaluate(() => window.__up);
  check('hovering menu buttons uploads no textures', hovered === 5 && hoverUp.bytes <= BUDGET.hoverUploadBytes, `${hovered} buttons hovered, ${hoverUp.bytes} bytes in ${hoverUp.n} uploads`);
  await shot(page, 'c5a-vr-menu-hover');

  // The settings page in both languages (H2), pressed with the controller ray and trigger.
  // The left hand (with the wrist panel) goes down by the side so it does not cover the view.
  await page.evaluate(() => window.__iwer.controllers.left.position.set(-0.3, 0.8, -0.05));
  const okSettings = await aim(page, 'right', 'vrDialog', 'menu:settings');
  check('the trigger presses Settings in the VR menu', okSettings && (await snap(page)).overlay === 'settings');
  await sleep(300);
  await shot(page, 'c5b-vr-settings-en');
  await aim(page, 'right', 'vrDialog', 'nav:back');
  await aim(page, 'right', 'vrDialog', 'menu:language');
  await aim(page, 'right', 'vrDialog', 'lang:et');
  await aim(page, 'right', 'vrDialog', 'nav:back');
  await aim(page, 'right', 'vrDialog', 'menu:settings');
  await sleep(300);
  check('the VR settings page switches to Estonian', (await snap(page)).overlay === 'settings' && (await page.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1') ?? '{}').lang)) === 'et');
  await shot(page, 'c5c-vr-settings-et');
  await aim(page, 'right', 'vrDialog', 'nav:back');
  await aim(page, 'right', 'vrDialog', 'menu:language');
  await aim(page, 'right', 'vrDialog', 'lang:en');
  await aim(page, 'right', 'vrDialog', 'nav:back');
  await aim(page, 'right', 'vrDialog', 'menu:resume');
  check('Resume in the VR menu closes it', (await snap(page)).overlay === null);
  await page.evaluate(() => window.__iwer.controllers.right.quaternion.set(0, 0, 0, 1));

  // The wrist panel: hold the left controller up in front of the face.
  await page.evaluate(() => {
    const left = window.__iwer.controllers.left;
    left.position.set(-0.02, 1.5, -0.45);
    left.quaternion.set(0.342, 0, 0, 0.94);
  });
  await sleep(500);
  check('the wrist panel is on the other hand and visible', (await snap(page)).wrist === true);
  await shot(page, 'c6-vr-wrist-panel');
  await page.evaluate(() => {
    window.__iwer.controllers.left.position.set(-0.3, 0.9, -0.1);
    window.__iwer.controllers.left.quaternion.set(0, 0, 0, 1);
  });

  // Walking into the node machine in the room dims the view; stepping back clears it (M8).
  await page.evaluate(() => window.__btg.warp(31, 21, 32, 21));
  await sleep(300);
  const homeHead = await page.evaluate(() => { const h = window.__btg.snapshot().head; return window.__btg.toRig(h.x, h.y, h.z); });
  await page.evaluate(() => { const p = window.__btg.toRig(65, 1.6, 43); window.__iwer.position.set(p.x, p.y, p.z); });
  await sleep(900);
  const inside = await snap(page);
  check('the view dims while the head is inside solid geometry', inside.darkness > 0.8, `darkness ${inside.darkness.toFixed(2)}`);
  await shot(page, 'c6b-vr-head-inside-node');
  await page.evaluate((p) => window.__iwer.position.set(p.x, p.y, p.z), homeHead);
  await sleep(900);
  check('the view clears after stepping out', (await snap(page)).darkness < 0.05);

  // A dance battle in VR: walk up to Sam, press A, then touch the pads with the right controller.
  await page.evaluate(() => window.__btg.warp(18, 15, 16, 15));
  await sleep(500);
  check('Sam offers a battle in VR', (await snap(page)).samPanel === true);
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('a-button', 1));
  await sleep(300);
  await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('a-button', 0));
  await waitFor(page, () => window.__btg.snapshot().battle);
  const vrStats = await page.evaluate(() => window.__btg.stats());
  await page.evaluate(() => {
    const pads = window.__btg.padsInRig();
    const ctrl = window.__iwer.controllers.right;
    const rest = () => ctrl.position.set(0.3, 0.7, 0.05);
    rest();
    const done = new Set();
    const tick = () => {
      const s = window.__btg.snapshot();
      if (!s.battle || s.battleResult) return;
      if (s.overlay) {
        setTimeout(tick, 15);
        return;
      }
      const { time, notes } = window.__btg.battleNotes();
      notes.forEach((n, i) => {
        if (n.state !== 0 || done.has(i) || n.t - time > 0.03) return;
        done.add(i);
        const p = pads[n.lane];
        ctrl.position.set(p.x, p.y, p.z + 0.05);
        setTimeout(rest, 110);
      });
      setTimeout(tick, 10);
    };
    tick();
  });
  await waitFor(page, () => window.__btg.battleNotes().notes.filter((n) => n.state !== 0).length >= 5, undefined, 30000);
  await shot(page, 'c7-vr-battle');

  // Taking the headset off mid-battle pauses it; putting it back on and resuming continues cleanly.
  const misses = () => page.evaluate(() => window.__btg.battleNotes().notes.filter((n) => n.state === 2).length);
  await page.evaluate(() => window.__iwer.updateVisibilityState('hidden'));
  await sleep(300);
  const off0 = await page.evaluate(() => ({ t: window.__btg.battleNotes().time, overlay: window.__btg.snapshot().overlay }));
  const m0 = await misses();
  await sleep(2000);
  const off1 = await page.evaluate(() => window.__btg.battleNotes().time);
  check('headset off pauses the battle (time stands still, nothing is missed)', off0.overlay === 'paused' && Math.abs(off1 - off0.t) < 1e-6 && (await misses()) === m0,
    `overlay ${off0.overlay}, time ${off0.t.toFixed(2)} -> ${off1.toFixed(2)}`);
  await page.evaluate(() => window.__iwer.updateVisibilityState('visible'));
  await sleep(300);
  await press(page, 'right', 'b-button');
  await sleep(600);
  const resumed = await page.evaluate(() => ({ t: window.__btg.battleNotes().time, overlay: window.__btg.snapshot().overlay }));
  check('the battle resumes from where it stopped', resumed.overlay === null && resumed.t > off1 && resumed.t < off1 + 1.5, `time ${off1.toFixed(2)} -> ${resumed.t.toFixed(2)}`);
  await waitFor(page, () => window.__btg.snapshot().battleResult, undefined, 40000);
  const vrNotes = await page.evaluate(() => window.__btg.battleNotes().notes);
  const vrHits = vrNotes.filter((n) => n.state === 1).length;
  const sv = await snap(page);
  check('a battle can be won in VR by touching the pads', sv.wins === 1, `touched ${vrHits} of ${vrNotes.length} notes in time`);
  await shot(page, 'c8-vr-battle-result');
  check(`VR during a battle stays within ${BUDGET.vrDrawCalls} draw calls and ${BUDGET.vrTriangles} triangles (both eyes)`,
    vrStats.calls <= BUDGET.vrDrawCalls && vrStats.triangles <= BUDGET.vrTriangles, `${vrStats.calls} calls, ${vrStats.triangles} triangles`);

  // The node panel in VR, then leave VR through the menu (L14 a).
  await press(page, 'right', 'a-button');
  await page.evaluate(() => window.__btg.warp(31, 21, 32, 21));
  await sleep(600);
  check('the node panel shows in VR', (await snap(page)).nodePanel === true);
  await shot(page, 'c9-vr-node-panel');
  await press(page, 'right', 'b-button');
  const exited = await aim(page, 'right', 'vrDialog', 'menu:exit');
  await sleep(800);
  const ex = await snap(page);
  check('Exit VR in the menu returns to a clickable start screen', exited && ex.mode === 'start' && !ex.xr && ex.darkness === 0 && !ex.battle && (await startScreenClickable(page)));
  check('no console errors (VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
  return null;
}

// ---------- leaving VR at awkward moments (L14 b, c) and a double click on Enter VR (L6) ----------
async function xrExitTest() {
  const { context, page, errors } = await newPage(iwerBundle);
  await page.goto(base);
  await page.waitForSelector('[data-act="vr"]');
  await page.dblclick('[data-act="vr"]');
  await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
  await sleep(800);
  await vrDoneCreator(page);
  const note = await page.textContent('.note');
  check('a double click on Enter VR starts VR once, with no failure message', !note?.includes('could not start'), `note: "${note}"`);

  // (b) End the session in the middle of a teleport fade.
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, -1));
  await sleep(400);
  await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
  await sleep(30);
  await page.evaluate(() => window.__iwer.activeSession.end());
  await sleep(1000);
  const b = await snap(page);
  check('leaving VR during a teleport fade clears the fade and the pending teleport', b.mode === 'start' && b.darkness === 0 && !b.teleporting && (await startScreenClickable(page)),
    `darkness ${b.darkness}, teleporting ${b.teleporting}`);
  await page.click('[data-act="screen"]');
  await sleep(300);
  const h0 = (await snap(page)).head;
  await sleep(1200);
  const h1 = (await snap(page)).head;
  check('no teleport fires later on the desktop', Math.hypot(h1.x - h0.x, h1.z - h0.z) < 0.01);
  await shot(page, 'c10-after-exit-during-fade');
  await page.keyboard.press('Escape');
  await sleep(400);
  await page.click('[data-id="menu:exit"]');
  await sleep(400);

  // (c) End the session in the middle of a battle.
  await page.click('[data-act="vr"]');
  await waitFor(page, () => window.__btg.snapshot().xr, undefined, 15000);
  await sleep(800);
  await page.evaluate(() => window.__btg.warp(18, 15, 16, 15));
  await sleep(400);
  await press(page, 'right', 'a-button');
  await waitFor(page, () => window.__btg.snapshot().battle);
  await sleep(1500);
  await page.evaluate(() => window.__iwer.activeSession.end());
  await sleep(1000);
  const c = await snap(page);
  check('leaving VR mid-battle ends the battle and shows the start screen', c.mode === 'start' && !c.battle && c.darkness === 0 && (await startScreenClickable(page)));
  check('no console errors (leaving VR)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// ---------- VR with only the left controller while the main hand is right (M2), then hands only (L4) ----------
async function xrLeftOnlyTest() {
  const { context, page, errors } = await newPage(iwerBundle);
  await enterVr(page);
  await page.evaluate(() => { window.__iwer.controllers.right.connected = false; });
  await sleep(600);
  const s0 = await snap(page);
  check('with the right controller off, the left one points', !s0.controllers.right && s0.controllers.left && s0.pointerHand === 'left');
  await press(page, 'left', 'y-button');
  check('Y opens the menu', (await snap(page)).overlay === 'menu');
  check('the left trigger presses Settings', (await aim(page, 'left', 'vrDialog', 'menu:settings')) && (await snap(page)).overlay === 'settings');
  check('the left trigger presses Back', (await aim(page, 'left', 'vrDialog', 'nav:back')) && (await snap(page)).overlay === 'menu');
  check('the left trigger presses Resume', (await aim(page, 'left', 'vrDialog', 'menu:resume')) && (await snap(page)).overlay === null);
  await press(page, 'left', 'y-button');
  await shot(page, 'c11-vr-left-hand-only-menu');
  check('the left trigger presses Exit VR', (await aim(page, 'left', 'vrDialog', 'menu:exit')) && (await sleep(800), (await snap(page)).mode === 'start'));

  await enterVr(page);
  await page.evaluate(() => { window.__iwer.primaryInputMode = 'hand'; });
  await sleep(2500);
  const h = await snap(page);
  check('with hands only, the game asks for the controllers', h.controllerHint === true && !h.controllers.left && !h.controllers.right);
  await shot(page, 'c12-vr-pick-up-controllers');
  await page.evaluate(() => { window.__iwer.primaryInputMode = 'controller'; });
  await sleep(1000);
  check('the request goes away when the controllers come back', (await snap(page)).controllerHint === false);
  check('no console errors (one controller, hands)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// ---------- two tabs (M5) ----------
async function twoTabsTest() {
  const { context, page: a, errors } = await newPage(undefined, { noPointerLock: true });
  await a.goto(base);
  await play(a);
  // Wait for the creator's debounced save so both tabs actually open the same player.
  await waitFor(a, () => !!JSON.parse(localStorage.getItem('blocktown-groove-vr-v1'))?.slots[0]?.pid);
  const b = await context.newPage();
  await b.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); });
  await b.goto(base);
  await play(b);
  const build = async (p, yaw, count) => {
    await p.bringToFront();
    await p.evaluate((y) => { window.__btg.warp(30, 21, 30, 25); window.__btg.look(y, -0.75); }, yaw);
    await sleep(300);
    await p.mouse.click(640, 360);
    // Wait for the debounced write, then for the other tab's storage event.
    // These are separate tasks and a background page may render less often.
    await waitFor(p, count => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[0].placed.down.length === count,
      count);
  };
  await build(a, Math.PI, 1);
  await waitFor(b, () => window.__btg.snapshot().placed === 1);
  const stored = () => a.evaluate(() => JSON.parse(localStorage.getItem('blocktown-groove-vr-v1')).slots[0].placed.down.length);
  check('the other tab picks up progress saved in this one', (await snap(b)).placed === 1 && (await stored()) === 1);
  await b.close({ runBeforeUnload: true });
  await sleep(300);
  check('closing a tab with nothing unsaved does not write over the save', (await stored()) === 1);
  await build(a, Math.PI + 1, 2);
  check('the remaining tab keeps saving', (await stored()) === 2 && (await snap(a)).saveBlocked === 'none');
  check('no console errors (two tabs)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// ---------- the first click captures the mouse and builds nothing (L7) ----------
async function captureTest() {
  const { context, page } = await newPage();
  // A browser that accepts the request but has not locked yet: the click must not build.
  await page.addInitScript(() => {
    window.__lockRequests = 0;
    HTMLCanvasElement.prototype.requestPointerLock = () => { window.__lockRequests++; return Promise.resolve(); };
  });
  await page.goto(base);
  await play(page);
  await page.evaluate(() => { window.__btg.warp(30, 21, 30, 25); window.__btg.look(Math.PI, -0.75); });
  await sleep(300);
  const before = await page.evaluate(() => window.__lockRequests);
  await page.mouse.click(640, 360);
  await sleep(400);
  const after = await page.evaluate(() => window.__lockRequests);
  check('without the mouse captured, a click captures it and builds nothing', (await snap(page)).placed === 0 && after === before + 1);
  await context.close();
}

// ---------- every VR panel laid out with real fonts (H2) ----------
async function panelLayoutTest() {
  const bundle = join(out, 'panels-bundle.js');
  await build({ entryPoints: [join(root, 'test/e2e/panels-entry.ts')], bundle: true, format: 'iife', outfile: bundle, logLevel: 'error' });
  const { context, page } = await newPage();
  await page.goto(`${base}blank`);
  await page.addScriptTag({ path: bundle });
  const reports = await page.evaluate(() => window.__panelReports);
  const bad = reports.filter((r) => r.problems.length > 0);
  const smallest = reports.reduce((m, r) => (r.minDeg < m.minDeg ? r : m));
  check(`all ${reports.length} VR panels fit their text with real fonts, in both languages, at every text size`, reports.length > 60 && bad.length === 0,
    bad.length ? bad.slice(0, 3).map((r) => `${r.name}: ${r.problems.join('; ')}`).join(' | ') : `smallest text ${smallest.minDeg.toFixed(2)} degrees (${smallest.name})`);
  await context.close();
}

// ---------- the built folder also works straight from disk ----------
async function fileTest() {
  const { context, page, errors } = await newPage();
  await page.goto(`file://${join(dist, 'index.html')}`);
  await play(page);
  check('the built app runs from a file:// URL', (await snap(page)).mode === 'play' && errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}

// ---------- measurements at the start position ----------
async function measure() {
  const { context, page } = await newPage(undefined, { noPointerLock: true });
  await page.goto(base);
  await play(page);
  await page.keyboard.press('Backquote');
  await sleep(3000);
  const s = await page.evaluate(() => window.__btg.stats());
  await shot(page, 'm1-debug-readout');
  await context.close();
  return s;
}

// E2E_ONLY=downtown runs only the checks from 0.2.0 on, E2E_ONLY=places only those from 0.3.0 on,
// E2E_ONLY=academy only those from 0.4.0 on, E2E_ONLY=districts those from 0.5.0 on,
// E2E_ONLY=vehicles only the 0.6.0 ones, E2E_ONLY=districts7 only the 0.7.0 ones, E2E_ONLY=online only the 0.8.0 ones,
// E2E_ONLY=access only the 0.9.0 ones.
const only = process.env.E2E_ONLY;
const group = process.env.E2E_GROUP;
const helpers = { launchBrowser, verifyRenderer, newPage, play, snap, shot, check, sleep, waitFor, aim, press, vrDoneCreator, base, onlineBase, relay, BUDGET, root, iwerBundle: () => iwerBundle };
const groups = {
  desktop: desktopTest, battle: battleTest, xr: xrTest, exit: xrExitTest, left: xrLeftOnlyTest,
  tabs: twoTabsTest, capture: captureTest, layout: panelLayoutTest, file: fileTest,
  performance: async () => {
    const m = await measure();
    check(`desktop start view within ${BUDGET.desktopDrawCalls} draw calls, ${BUDGET.desktopTriangles} triangles and ${BUDGET.cpuMsPerFrame} ms of our CPU time per frame`,
      m.calls <= BUDGET.desktopDrawCalls && m.triangles <= BUDGET.desktopTriangles && m.cpuMs <= BUDGET.cpuMsPerFrame,
      `${m.calls} calls, ${m.triangles} triangles, cpu ${m.cpuMs.toFixed(2)} ms, frame ${m.frameMs.toFixed(1)} ms`);
  },
  downtown: downtownTests, places: placesTests, academy: academyTests, districts: districtTests,
  vehicles: vehicleTests, districts7: district7Tests, online: onlineTests, access: accessTests,
};
try {
  const names = Object.keys(groups);
  if ((group && only) || ((group || only) && !names.includes(group || only))) {
    throw Error('Choose one E2E_GROUP (single) or E2E_ONLY (from here onwards): ' + names.join(', '));
  }
  await verifyRenderer(browser, group || (only ? 'from ' + only : 'full suite'));
  await buildIwer();
  for (const name of group ? [group] : names.slice(only ? names.indexOf(only) : 0)) {
    await groups[name](helpers);
  }
  if (!results.length) throw Error('No checks ran');
} catch (e) {
  check('e2e run finished', false, String(e?.stack ?? e));
} finally {
  await browser.close();
  server.close();
  await relay.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed. Screenshots in ${out}`);
process.exit(failed.length ? 1 : 0);
