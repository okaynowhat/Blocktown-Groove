import type { NostrEvent } from './crypto';

/** An event waiting for its signature check, with what it decoded to and the relay it came from. */
export interface Candidate<T> {
  item: T;
  ev: NostrEvent;
  /** The relay (its index in the client) that delivered it. */
  relay: number;
  /** What tells two deliveries of the same event apart from different events (client.repeatKey). */
  same: string;
  /** Order of arrival. */
  seq: number;
}

/**
 * Signature checks for one kind of message (a room, a leaderboard, a build search), fair and
 * bounded whatever a relay sends:
 *
 *  - At most one check runs per key (pubkey) at a time, so forgeries under one key (the host's,
 *    say) cost one check each, one after another, and never fill the signature queue.
 *  - While one runs, each relay keeps one waiting event per key: the newest it sent. A relay that
 *    sends forgeries can only replace its own waiting event, never another relay's, so the real
 *    event delivered by an honest relay is still checked next.
 *  - Keys the caller ranks higher (the host, known members) are checked first; new keys wait in
 *    arrival order, and at most `maxKeys` keys wait at all (more are refused until some are done).
 *  - An event already checked good under a key, or already waiting or running, is not queued again.
 */
export class KeyedChecks<T> {
  private readonly running = new Map<string, Candidate<T>>();
  private readonly waiting = new Map<string, Map<number, Candidate<T>>>();
  private readonly lastGood = new Map<string, string>();
  private seq = 0;

  constructor(private readonly maxKeys: number) {}

  /** Queues an event for its key. Returns false if it was refused (a repeat, or too many keys waiting). */
  offer(key: string, c: Omit<Candidate<T>, 'seq'>): boolean {
    if (this.lastGood.get(key) === c.same || this.running.get(key)?.same === c.same) return false;
    let slots = this.waiting.get(key);
    if (!slots) {
      if (this.waiting.size >= this.maxKeys) return false;
      slots = new Map();
      this.waiting.set(key, slots);
    }
    const cur = slots.get(c.relay);
    if (cur && (cur.same === c.same || cur.ev.created_at > c.ev.created_at)) return false;
    slots.set(c.relay, { ...c, seq: this.seq++ });
    return true;
  }

  /**
   * Up to `max` events to check now: keys with nothing running, highest rank first, then arrival.
   * For each key the waiting event from the relay with the fewest bad signatures (then the oldest).
   */
  next(max: number, rank: (key: string) => number, strikes: (relay: number) => number): Candidate<T>[] {
    if (max <= 0) return [];
    const keys: { key: string; rank: number; seq: number }[] = [];
    for (const [key, slots] of this.waiting) {
      if (this.running.has(key) || !slots.size) continue;
      let first = Infinity;
      for (const c of slots.values()) first = Math.min(first, c.seq);
      keys.push({ key, rank: rank(key), seq: first });
    }
    keys.sort((a, b) => b.rank - a.rank || a.seq - b.seq);
    const out: Candidate<T>[] = [];
    for (const { key } of keys.slice(0, max)) {
      const slots = this.waiting.get(key)!;
      let best: Candidate<T> | null = null;
      for (const c of slots.values()) if (!best || strikes(c.relay) < strikes(best.relay) || (strikes(c.relay) === strikes(best.relay) && c.seq < best.seq)) best = c;
      if (!best) continue;
      slots.delete(best.relay);
      if (!slots.size) this.waiting.delete(key);
      this.running.set(key, best);
      out.push(best);
    }
    return out;
  }

  /** A check finished (ok true or false); null if it could not start, so it is queued again. */
  done(key: string, c: Candidate<T>, ok: boolean | null): void {
    if (this.running.get(key) !== c) return;
    this.running.delete(key);
    if (ok === true) this.lastGood.set(key, c.same);
    else if (ok === null) this.offer(key, c);
  }

  /** Forgets everything waiting from a relay that is no longer read. */
  dropRelay(relay: number): void {
    for (const [key, slots] of this.waiting) {
      slots.delete(relay);
      if (!slots.size) this.waiting.delete(key);
    }
  }

  /** Keys with something waiting or running. */
  get busy(): number {
    const keys = new Set([...this.waiting.keys(), ...this.running.keys()]);
    return keys.size;
  }

  get inFlight(): number {
    return this.running.size;
  }

  isBusy(key: string): boolean {
    return this.running.has(key) || this.waiting.has(key);
  }
}
