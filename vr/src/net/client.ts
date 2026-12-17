import type { NostrEvent } from './crypto';
import { LIMITS, cleanEvent, type Filter } from './protocol';

/**
 * The only place in the app that may open a network connection. It asks `allowed()` (online play
 * is switched on for the player being played, and play is under way) and checks the address is one
 * of the game's relays, every time, before it constructs a WebSocket. With online off it throws,
 * so no code path can open a socket by mistake. test/unit/netPolicy.test.ts and the e2e part
 * `online` (which counts WebSocket constructions) check it.
 */
export class SocketGate {
  /** WebSockets constructed so far (for the test hook). */
  opened = 0;

  constructor(
    private readonly allowed: () => boolean,
    private readonly hosts: () => readonly string[],
    private readonly make: (url: string) => WebSocket = (url) => new WebSocket(url),
  ) {}

  open(url: string): WebSocket {
    if (!this.allowed()) throw new Error('online play is off');
    if (!this.hosts().includes(url)) throw new Error('not one of the game relays');
    this.opened++;
    return this.make(url);
  }
}

/** An event received for a subscription, waiting to be looked at in a frame. */
export interface Inbound {
  sub: string;
  ev: NostrEvent;
  /** The relay that delivered it (its index), so a bad signature counts against that relay. */
  relay: number;
  /** repeatKey(ev): the same event delivered by another relay has the same one. */
  same: string;
}

/** Bad signatures a relay may deliver before it is no longer read (a few, to forgive a glitch). */
export const BAD_SIG_LIMIT = 3;

interface Sub {
  filter: Filter;
  seen: Set<string>;
  /** The relays that have said they sent what they had stored for it. */
  eose: Set<Sock>;
  /** The longest frame read for it: small for rooms and leaderboards, large only for build searches. */
  frameChars: number;
}

interface Sock {
  url: string;
  ws: WebSocket | null;
  ok: boolean;
  dead: boolean;
  gone: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  winT: number;
  winN: number;
  winBytes: number;
  /** Bytes this second in frames for small subscriptions (and frames that are not events). */
  winSmall: number;
  rej: number;
  mute: number;
  off: boolean;
}

/**
 * What makes two received events the same, for dropping repeats before anything costly is done: the
 * id and signature with a hash of everything the id is made from. An id alone is not enough: a
 * forged event can copy a real event's id, and it must not make the real one look like a repeat.
 */
export function repeatKey(ev: NostrEvent): string {
  const s = JSON.stringify([ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${ev.id}${ev.sig}${(h >>> 0).toString(16)}`;
}

/** Bytes a second taken from one relay; past it, frames are dropped unread until the next second. */
const BYTES_PER_SECOND = 2_000_000;
/** Of those, bytes a second for rooms, leaderboards and frames that are not events. */
const SMALL_BYTES_PER_SECOND = 300_000;
/** Reads which subscription a frame is for from its first characters, without parsing it. */
const EVENT_HEAD = /^\[\s*"EVENT"\s*,\s*"([^"\\]{1,64})"\s*,/;

/**
 * A small Nostr client, a typed port of the 2D net.js Client with the same behaviour towards
 * relays: one connection per relay, retries at 1.5 s, 3 s ... up to 30 s and giving up after six,
 * writing paused for 30 s on "rate-limited", writing stopped after five refusals, at most 20
 * messages kept while no relay is open. What differs: it opens sockets only through the gate, and
 * it never runs game code from a socket callback. A received event is checked for shape (the 2D
 * validShape), counted against the relay's budget (300 events and 2 MB a second), dropped if seen
 * before, and put in a bounded queue that the game reads a few at a time each frame.
 */
export class RelayClient {
  private readonly socks: Sock[] = [];
  private readonly subs = new Map<string, Sub>();
  private readonly outbox: NostrEvent[] = [];
  private readonly inbox: Inbound[] = [];
  /** Bad signatures delivered per relay, and the relays no longer read for it. */
  private readonly bad: number[] = [];
  private readonly distrusted = new Set<number>();
  private closed = true;
  /** Counters for the status line and the tests. */
  dropped = 0;
  /** Frames parsed as JSON (for the tests: an oversized frame is never parsed). */
  parsed = 0;
  received = 0;
  accepted = 0;
  refusedAt = 0;
  slowAt = 0;
  readonly startedAt: number;

  constructor(
    private readonly urls: readonly string[],
    private readonly gate: SocketGate,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.startedAt = now();
  }

  connect(): void {
    if (!this.closed) return;
    this.closed = false;
    this.urls.forEach((url, i) => this.open(i, url, 0));
  }

  private open(i: number, url: string, tries: number): void {
    // A relay that delivered forgeries is not read again this session (until online play is switched on again).
    if (this.distrusted.has(i)) return;
    const s: Sock = { url, ws: null, ok: false, dead: false, gone: false, timer: null, winT: 0, winN: 0, winBytes: 0, winSmall: 0, rej: 0, mute: 0, off: false };
    this.socks[i] = s;
    if (this.closed) return;
    const retry = () => {
      if (this.closed || s.dead) return;
      s.dead = true;
      s.ok = false;
      // Give up on a relay that keeps failing.
      if (tries >= 6) {
        s.gone = true;
        return;
      }
      s.timer = setTimeout(() => {
        if (!this.closed) this.open(i, url, tries + 1);
      }, Math.min(30000, 1500 * (tries + 1)));
    };
    let ws: WebSocket;
    try {
      ws = this.gate.open(url);
    } catch {
      retry();
      return;
    }
    s.ws = ws;
    ws.onopen = () => {
      if (this.closed) return;
      s.ok = true;
      tries = 0;
      for (const [id, sub] of this.subs) this.send(s, ['REQ', id, sub.filter]);
      const q = this.outbox.splice(0);
      for (const ev of q) this.send(s, ['EVENT', ev]);
    };
    ws.onmessage = (m: MessageEvent) => this.receive(i, s, m.data);
    ws.onclose = retry;
    ws.onerror = retry;
  }

  /** One frame from a relay. Everything here is cheap and bounded; the game looks at events later. */
  private receive(relay: number, s: Sock, data: unknown): void {
    if (this.closed || typeof data !== 'string') return;
    const now = this.now();
    if (now - s.winT > 1000) {
      s.winT = now;
      s.winN = 0;
      s.winBytes = 0;
      s.winSmall = 0;
    }
    // Before anything is parsed: which subscription the frame says it is for, and its size limit.
    const head = EVENT_HEAD.exec(data.slice(0, 100));
    const target = head?.[1] !== undefined ? this.subs.get(head[1]) : undefined;
    const cap = target ? target.frameChars : LIMITS.smallFrameChars;
    const small = cap <= LIMITS.smallFrameChars;
    s.winBytes += data.length;
    if (small) s.winSmall += data.length;
    if (data.length > cap || s.winBytes > BYTES_PER_SECOND || s.winSmall > SMALL_BYTES_PER_SECOND) {
      this.dropped++;
      return;
    }
    this.parsed++;
    let d: unknown;
    try {
      d = JSON.parse(data);
    } catch {
      return;
    }
    if (!Array.isArray(d) || d.length === 0) return;
    if (d[0] === 'EVENT') {
      if (++s.winN > LIMITS.perRelayPerSecond) {
        this.dropped++;
        return;
      }
      const id = d[1];
      const sub = typeof id === 'string' ? this.subs.get(id) : undefined;
      // The head said one subscription and the frame another: dropped.
      if (sub !== target) return;
      const ev = sub ? cleanEvent(d[2], now / 1000) : null;
      if (!sub || !ev) return;
      const same = repeatKey(ev);
      // Repeats are counted per relay: the same event from another relay may still be needed (the
      // first copy may have been crowded out by forgeries from the first relay).
      const key = `${relay}:${same}`;
      if (sub.seen.has(key)) return;
      if (sub.seen.size >= LIMITS.seenIds) sub.seen.clear();
      sub.seen.add(key);
      if (this.inbox.length >= LIMITS.inboxQueue) {
        this.dropped++;
        return;
      }
      this.received++;
      this.inbox.push({ sub: id as string, ev, relay, same });
    } else if (d[0] === 'OK') {
      if (d[2] === false) {
        s.rej++;
        this.refusedAt = now;
        if (typeof d[3] === 'string' && d[3].startsWith('rate-limited')) {
          s.mute = now + 30000;
          this.slowAt = now;
        }
        // Stop writing to a relay that refuses everything.
        if (s.rej >= 5) s.off = true;
      } else if (d[2] === true) {
        s.rej = 0;
        this.accepted++;
      }
    } else if (d[0] === 'EOSE') {
      const sub = typeof d[1] === 'string' ? this.subs.get(d[1]) : undefined;
      if (sub) sub.eose.add(s);
    }
  }

  private send(s: Sock, msg: unknown[]): boolean {
    try {
      if (s.ok && s.ws && s.ws.readyState === 1) {
        s.ws.send(JSON.stringify(msg));
        return true;
      }
    } catch {
      // A socket that fails to send is retried by its close handler.
    }
    return false;
  }

  /** The next events to look at (at most `max`), oldest first. */
  take(max: number): Inbound[] {
    return this.inbox.splice(0, max);
  }

  get waiting(): number {
    return this.inbox.length;
  }

  /** Subscribes; `frameChars` is the longest frame read for it (LIMITS.smallFrameChars unless a build search). */
  sub(id: string, filter: Filter, frameChars: number = LIMITS.smallFrameChars): void {
    this.subs.set(id, { filter, seen: new Set(), eose: new Set(), frameChars: Math.min(frameChars, LIMITS.frameChars) });
    for (const s of this.socks) if (s) this.send(s, ['REQ', id, filter]);
  }

  unsub(id: string): void {
    if (!this.subs.delete(id)) return;
    for (const s of this.socks) if (s) this.send(s, ['CLOSE', id]);
    // Anything already queued for it is dropped.
    for (let i = this.inbox.length - 1; i >= 0; i--) if (this.inbox[i]!.sub === id) this.inbox.splice(i, 1);
  }

  /**
   * Has every open relay (at least one) said it sent what it had stored for this subscription, with
   * no relay still connecting? (A search also ends at its own time limit.)
   */
  ended(id: string): boolean {
    const sub = this.subs.get(id);
    if (!sub) return false;
    let open = 0;
    for (const s of this.socks) {
      if (!s?.ws) continue;
      if (s.ws.readyState === 0) return false;
      if (!s.ok) continue;
      open++;
      if (!sub.eose.has(s)) return false;
    }
    return open > 0;
  }

  /** Bad signatures delivered by this relay so far. */
  strikes(relay: number): number {
    return this.bad[relay] ?? 0;
  }

  /** Relays no longer read this session for delivering forgeries. */
  get distrustedCount(): number {
    return this.distrusted.size;
  }

  /**
   * A relay delivered an event whose signature is bad. Relays check signatures when events are
   * published, so this should not happen with an honest relay; after BAD_SIG_LIMIT it is closed and
   * not read again this session, and everything it queued is dropped. The last relay still read is
   * never closed this way (the per-key limits in KeyedChecks then hold the line instead). Returns
   * true if the relay was closed now.
   */
  strike(relay: number): boolean {
    this.bad[relay] = (this.bad[relay] ?? 0) + 1;
    if (this.bad[relay]! < BAD_SIG_LIMIT || this.distrusted.has(relay)) return false;
    if (this.urls.length - this.distrusted.size <= 1) return false;
    this.distrusted.add(relay);
    for (let i = this.inbox.length - 1; i >= 0; i--) if (this.inbox[i]!.relay === relay) this.inbox.splice(i, 1);
    const s = this.socks[relay];
    if (s) {
      if (s.timer) clearTimeout(s.timer);
      s.ok = false;
      s.gone = true;
      const ws = s.ws;
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        try {
          ws.close();
        } catch {
          // Already closed.
        }
      }
    }
    return true;
  }

  /** Sends to every relay that is open and willing; keeps it (at most 20) if none is. */
  publish(ev: NostrEvent): number {
    const now = this.now();
    let n = 0;
    for (const s of this.socks) if (s && !s.off && !(s.mute && now < s.mute) && this.send(s, ['EVENT', ev])) n++;
    if (!n) {
      this.outbox.push(ev);
      if (this.outbox.length > LIMITS.outQueue) this.outbox.shift();
    }
    return n;
  }

  openCount(): number {
    let n = 0;
    for (const s of this.socks) if (s?.ok) n++;
    return n;
  }

  get relayCount(): number {
    return this.urls.length;
  }

  /** Closes every connection at once and forgets everything: subscriptions, queues, retries. */
  close(): void {
    this.closed = true;
    this.subs.clear();
    this.outbox.length = 0;
    this.inbox.length = 0;
    for (const s of this.socks) {
      if (!s) continue;
      if (s.timer) clearTimeout(s.timer);
      s.ok = false;
      const ws = s.ws;
      if (!ws) continue;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      try {
        ws.close();
      } catch {
        // Already closed.
      }
    }
  }

  /** Sockets that are not closed yet (connecting or open), for the tests. */
  liveSockets(): number {
    let n = 0;
    for (const s of this.socks) if (s?.ws && s.ws.readyState <= 1) n++;
    return n;
  }
}
