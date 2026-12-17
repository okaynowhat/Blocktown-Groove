import { verifyEvent, type NostrEvent, type UnsignedEvent } from './crypto';
import { LIMITS } from './protocol';

/** The worker script's file name, set by scripts/build.mjs (absent in the unit tests). */
declare const __NET_WORKER__: string;

type Job =
  | { op: 'sign'; sk: string; e: UnsignedEvent; done: (ev: NostrEvent | null) => void }
  | { op: 'pub'; sk: string; done: (pk: string | null) => void }
  | { op: 'verify'; ev: NostrEvent; done: (ok: boolean) => void };

/** What the worker is sent and answers (src/net/worker.ts). */
export type WorkerAsk =
  | { id: number; op: 'sign'; sk: string; e: UnsignedEvent }
  | { id: number; op: 'pub'; sk: string }
  | { id: number; op: 'verify'; ev: NostrEvent };
export type WorkerAnswer = { id: number; ev?: NostrEvent | null; ok?: boolean; pk?: string | null };

/**
 * Signing and checking signatures, off the frame loop. A signature check takes about 12 ms and a
 * signature about 5 ms in desktop Chromium (more on a headset), far over a frame's budget, so they
 * run in a Web Worker (a script of the same site, as the content security policy allows).
 *
 * The secret key goes only to the worker: signing and deriving the public key happen there, and
 * dispose() ends the worker, which takes net.js's key cache with it (online play off, another
 * player, play ended). Where a worker cannot start (a file:// page), signature checks (which need no
 * key) run in the frame loop, one at a time, when the game calls pump(); signing is refused
 * there (answered null), so online play cannot send from such a page. Checks waiting are bounded:
 * past LIMITS.verifyQueue a check is refused (answered null) and its event is dropped.
 */
export class Signer {
  private worker: Worker | null = null;
  private readonly waiting = new Map<number, Job>();
  private readonly local: Job[] = [];
  private nextId = 1;
  /** Called once if the worker fails after it started (then nothing can be signed). */
  onFail: () => void = () => undefined;
  /** Checks and signatures done (for the test hook). */
  verified = 0;
  signed = 0;

  constructor(useWorker = true) {
    if (!useWorker || typeof Worker === 'undefined' || typeof __NET_WORKER__ === 'undefined') return;
    try {
      const w = new Worker(__NET_WORKER__);
      w.onmessage = (m: MessageEvent<WorkerAnswer>) => this.answer(m.data);
      // A worker that fails hands its work to the frame loop.
      w.onerror = () => this.fallBack();
      this.worker = w;
    } catch {
      this.worker = null;
    }
  }

  get inWorker(): boolean {
    return this.worker !== null;
  }

  get pending(): number {
    return this.waiting.size + this.local.length;
  }

  sign(sk: string, e: UnsignedEvent): Promise<NostrEvent | null> {
    return new Promise((resolve) => this.ask({ op: 'sign', sk, e, done: resolve }));
  }

  /** The public key of a secret key, worked out in the worker (null without one). */
  pub(sk: string): Promise<string | null> {
    return new Promise((resolve) => this.ask({ op: 'pub', sk, done: resolve }));
  }

  /** True or false once checked; null if too many checks are already waiting (the event is dropped). */
  verify(ev: NostrEvent): Promise<boolean | null> {
    if (this.pending >= LIMITS.verifyQueue) return Promise.resolve(null);
    return new Promise((resolve) => this.ask({ op: 'verify', ev, done: resolve }));
  }

  private ask(j: Job): void {
    if (!this.worker) {
      this.local.push(j);
      return;
    }
    const id = this.nextId++;
    this.waiting.set(id, j);
    const msg: WorkerAsk = j.op === 'sign' ? { id, op: 'sign', sk: j.sk, e: j.e } : j.op === 'pub' ? { id, op: 'pub', sk: j.sk } : { id, op: 'verify', ev: j.ev };
    this.worker.postMessage(msg);
  }

  private answer(a: WorkerAnswer): void {
    const j = this.waiting.get(a.id);
    if (!j) return;
    this.waiting.delete(a.id);
    if (j.op === 'sign') {
      this.signed++;
      j.done(a.ev ?? null);
    } else if (j.op === 'pub') {
      j.done(a.pk ?? null);
    } else {
      this.verified++;
      j.done(a.ok === true);
    }
  }

  private fallBack(): void {
    const had = this.worker !== null;
    this.worker?.terminate();
    this.worker = null;
    if (had) this.onFail();
    for (const j of this.waiting.values()) this.local.push(j);
    this.waiting.clear();
  }

  /** The test hook: as if the worker had failed. */
  failForTest(): void {
    this.fallBack();
  }

  /** Without a worker: does one waiting job now (called once a frame, less often in a battle). */
  pump(): void {
    const j = this.local.shift();
    if (!j) return;
    // The secret key never reaches this side's copy of net.js (its key cache would keep it).
    if (j.op === 'sign') j.done(null);
    else if (j.op === 'pub') j.done(null);
    else {
      this.verified++;
      j.done(verifyEvent(j.ev));
    }
  }

  /** Forgets every waiting job (online switched off): nothing is signed or answered later. */
  clear(): void {
    this.local.length = 0;
    this.waiting.clear();
  }

  dispose(): void {
    this.clear();
    this.worker?.terminate();
    this.worker = null;
  }
}
