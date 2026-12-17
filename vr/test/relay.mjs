// A tiny Nostr relay for the tests, on localhost only (NIP-01: EVENT, REQ, CLOSE, EOSE, OK). It
// checks every event's id and signature with the 2D game's own net.js (src/net/vendor/net.cjs), keeps
// the newest addressable event per kind, key and d tag, and serves filters by kinds, #t, since and
// limit. No dependencies: the WebSocket framing is written out here (RFC 6455, text frames only).
// The tests can drop every connection, refuse new ones for a while, push raw frames (hostile input)
// and read counters. Run by itself: node test/relay.mjs 7790
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const N = createRequire(import.meta.url)('../src/net/vendor/net.cjs');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function frame(text) {
  const body = Buffer.from(text, 'utf8');
  const n = body.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x81, 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; })()]);
  return Buffer.concat([head, body]);
}

/** Reads client frames from a buffer; returns [messages, rest]. Clients always mask. */
function readFrames(buf) {
  const out = [];
  for (;;) {
    if (buf.length < 2) break;
    const op = buf[0] & 15;
    let len = buf[1] & 127;
    let off = 2;
    if (len === 126) {
      if (buf.length < 4) break;
      len = buf.readUInt16BE(2);
      off = 4;
    } else if (len === 127) {
      if (buf.length < 10) break;
      len = Number(buf.readBigUInt64BE(2));
      off = 10;
    }
    const masked = (buf[1] & 128) !== 0;
    const mask = masked ? buf.subarray(off, off + 4) : null;
    if (masked) off += 4;
    if (buf.length < off + len) break;
    const data = Buffer.from(buf.subarray(off, off + len));
    if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
    out.push({ op, data });
    buf = buf.subarray(off + len);
  }
  return [out, buf];
}

function valid(e) {
  try {
    if (!e || typeof e.id !== 'string' || typeof e.sig !== 'string' || typeof e.pubkey !== 'string') return false;
    const idb = N.sha256(N.utf8(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
    return N.toHex(idb) === e.id && N.schnorrVerify(idb, e.pubkey, N.fromHex(e.sig)) && Math.abs(e.created_at - Date.now() / 1000) < 900;
  } catch {
    return false;
  }
}

function match(f, e) {
  if (f.kinds && !f.kinds.includes(e.kind)) return false;
  if (f.since && e.created_at < f.since) return false;
  for (const k of Object.keys(f)) {
    if (k[0] !== '#') continue;
    const vals = e.tags.filter((t) => t[0] === k[1]).map((t) => t[1]);
    if (!f[k].some((v) => vals.includes(v))) return false;
  }
  return true;
}

/** Starts the relay on 127.0.0.1. Resolves to its controller. */
export async function startRelay(port = 0) {
  const store = new Map();
  const clients = new Set();
  const stats = { connections: 0, ok: 0, bad: 0, reqs: 0, keys: new Set(), refusedUpgrades: 0, kinds: {} };
  let refuseUntil = 0;
  const server = createServer((req, res) => {
    res.writeHead(404);
    res.end();
  });
  const send = (c, msg) => {
    if (!c.sock.destroyed) c.sock.write(frame(typeof msg === 'string' ? msg : JSON.stringify(msg)));
  };
  server.on('upgrade', (req, sock) => {
    if (Date.now() < refuseUntil) {
      stats.refusedUpgrades++;
      sock.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    const accept = createHash('sha1').update(key + GUID).digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const c = { sock, subs: new Map(), buf: Buffer.alloc(0) };
    clients.add(c);
    stats.connections++;
    sock.on('data', (d) => {
      c.buf = Buffer.concat([c.buf, d]);
      const [msgs, rest] = readFrames(c.buf);
      c.buf = rest;
      for (const { op, data } of msgs) {
        if (op === 8) {
          sock.end();
          return;
        }
        if (op !== 1) continue;
        let m;
        try {
          m = JSON.parse(data.toString('utf8'));
        } catch {
          continue;
        }
        if (m[0] === 'EVENT') {
          const e = m[1];
          if (!valid(e)) {
            stats.bad++;
            send(c, ['OK', e?.id ?? '', false, 'invalid: bad event']);
            continue;
          }
          stats.ok++;
          stats.keys.add(e.pubkey);
          stats.kinds[e.kind] = (stats.kinds[e.kind] ?? 0) + 1;
          const d2 = (e.tags.find((t) => t[0] === 'd') ?? [])[1];
          const k = `${e.kind}:${e.pubkey}:${d2}`;
          const old = store.get(k);
          if (!old || old.created_at <= e.created_at) store.set(k, e);
          send(c, ['OK', e.id, true, '']);
          for (const o of clients) for (const [sid, f] of o.subs) if (match(f, e)) send(o, ['EVENT', sid, e]);
        } else if (m[0] === 'REQ') {
          stats.reqs++;
          const f = m[2] ?? {};
          c.subs.set(m[1], f);
          let evs = [...store.values()].filter((e) => match(f, e)).sort((a, b) => b.created_at - a.created_at);
          if (f.limit) evs = evs.slice(0, f.limit);
          for (const e of evs) send(c, ['EVENT', m[1], e]);
          send(c, ['EOSE', m[1]]);
        } else if (m[0] === 'CLOSE') c.subs.delete(m[1]);
      }
    });
    const gone = () => clients.delete(c);
    sock.on('close', gone);
    sock.on('error', gone);
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const actual = server.address().port;
  return {
    port: actual,
    url: `ws://127.0.0.1:${actual}`,
    stats: () => ({ connections: stats.connections, open: clients.size, ok: stats.ok, bad: stats.bad, reqs: stats.reqs, keys: stats.keys.size, kinds: { ...stats.kinds }, stored: store.size, refusedUpgrades: stats.refusedUpgrades }),
    /** Every event stored, for checks of what was sent. */
    events: () => [...store.values()],
    /** Closes every connection now (a relay that drops). */
    dropAll: () => {
      for (const c of clients) c.sock.destroy();
      clients.clear();
    },
    /** Refuses new connections for this many milliseconds. */
    refuseFor: (ms) => {
      refuseUntil = Date.now() + ms;
    },
    /** Sends a raw text frame to every subscription whose filter asks for this t tag (hostile input). */
    inject: (tTag, makeFrame) => {
      let n = 0;
      for (const c of clients) {
        for (const [sid, f] of c.subs) {
          if (!f['#t']?.includes(tTag)) continue;
          send(c, makeFrame(sid));
          n++;
        }
      }
      return n;
    },
    /** Stores an event without checking it (as a relay that does not verify would), and forwards it. */
    plant: (e) => {
      const d2 = (e.tags.find((t) => t[0] === 'd') ?? [])[1];
      store.set(`${e.kind}:${e.pubkey}:${d2}`, e);
      for (const o of clients) for (const [sid, f] of o.subs) if (match(f, e)) send(o, ['EVENT', sid, e]);
    },
    clear: () => store.clear(),
    close: () => new Promise((r) => {
      for (const c of clients) c.sock.destroy();
      server.close(() => r());
    }),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await startRelay(Number(process.argv[2] ?? 7790));
  console.log(`test relay on ${r.url} (localhost only)`);
}
