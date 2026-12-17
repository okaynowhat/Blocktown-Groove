import type { ScoreMsg } from '../net/messages';

/** Rows a leaderboard shows (the 2D lbRebuild: eight). */
export const LB_ROWS = 8;
/** Players a leaderboard remembers for one song (the 2D lbLoad: 400). */
export const LB_KEYS = 400;
/** Players whose scores may wait for their signature check at once (net/checks.ts). */
export const LB_WAITING = 64;

/**
 * One song's leaderboard, as the 2D lbLoad and lbRebuild keep it: the newest score per key, at most
 * 400 keys, a row shown only once its signature has been checked. It holds checked scores only: the
 * waiting ones are in a KeyedChecks queue (one check at a time per key, one waiting per key and
 * relay, in arrival order), so a forgery can neither hide a row, nor freeze it, nor take a place
 * among the 400 (a key whose only score failed its check is never stored).
 */
export class Leaderboard {
  private readonly byKey = new Map<string, ScoreMsg>();
  loading = true;

  constructor(readonly song: string) {}

  /** Would this score change the board if its signature is good (newer for its key, or room for a new key)? */
  wants(o: ScoreMsg): boolean {
    const cur = this.byKey.get(o.pk);
    return cur ? o.at > cur.at : this.byKey.size < LB_KEYS;
  }

  /** A score whose signature was good. */
  accept(o: ScoreMsg): void {
    if (this.wants(o)) this.byKey.set(o.pk, o);
  }

  /** The rows to show: checked scores only, best first, at most eight. */
  rows(): ScoreMsg[] {
    return [...this.byKey.values()].sort((a, b) => b.s - a.s || a.at - b.at).slice(0, LB_ROWS);
  }

  get size(): number {
    return this.byKey.size;
  }
}
