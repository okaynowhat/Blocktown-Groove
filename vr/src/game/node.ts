import type { Rng } from '../core/rng';

/** The player's node: every win sends it a block that must be checked against three rules. */

export const MAX_PENDING = 12;
export const GOOD_REWARD = 50;
export const BAD_REWARD = 500;

/** 0 follows every rule; 1 pays too much; 2 links to the wrong block; 3 has an unsigned payment. */
export type Flaw = 0 | 1 | 2 | 3;

export interface NodeState {
  height: number;
  pending: number;
  rejected: number;
  /** Where the node stands: its district and tile (the 2D node.d, x and y, play.html line 2149). */
  d: number;
  x: number;
  y: number;
  /** The player is carrying it (the 2D node.carry): it stands nowhere and checks nothing until put down. */
  carry: boolean;
}

export interface BlockFacts {
  number: number;
  reward: number;
  linksTo: number;
  signed: boolean;
}

/** About one block in three breaks a rule, as in the 2D game. */
export function rollFlaw(rng: Rng): Flaw {
  return rng() < 0.34 ? ((1 + Math.floor(rng() * 3)) as Flaw) : 0;
}

/**
 * The block on show after progress changed. A block being looked at stays the same; with none
 * waiting there is none; and if the panel is open with no block on it while one waits, that block
 * is drawn now (so the panel never says "every block is checked" next to waiting blocks).
 */
export function flawAfterChange(pending: number, current: Flaw | null, showing: boolean, rng: Rng): Flaw | null {
  if (pending <= 0) return null;
  if (current !== null) return current;
  return showing ? rollFlaw(rng) : null;
}

export function blockFacts(node: NodeState, flaw: Flaw): BlockFacts {
  const h = node.height;
  return {
    number: h + 1,
    reward: flaw === 1 ? BAD_REWARD : GOOD_REWARD,
    linksTo: flaw === 2 ? (h >= 3 ? h - 3 : h + 5) : h,
    signed: flaw !== 3,
  };
}

export type Verdict = 'accepted' | 'rejected' | 'wrongAccept' | 'wrongReject' | 'nothing';

/** Applies the player's decision. Wrong calls change nothing, so the player can try again. */
export function decide(node: NodeState, flaw: Flaw, accept: boolean): Verdict {
  if (node.pending <= 0) return 'nothing';
  if (accept) {
    if (flaw !== 0) return 'wrongAccept';
    node.height++;
    node.pending--;
    return 'accepted';
  }
  if (flaw === 0) return 'wrongReject';
  node.pending--;
  node.rejected++;
  return 'rejected';
}

export function addPending(node: NodeState, k: number): void {
  node.pending = Math.min(MAX_PENDING, node.pending + k);
}

/** The 2D game's "halving festival": +10 building blocks at chain height 20, 40 and 60 (play.html line 2173). */
export const FESTIVAL_BLOCKS = 10;
/** Heights that get a "your node has checked N blocks" message, as in the 2D game. */
export const MILESTONES: readonly number[] = [10, 25, 50, 100];

export interface ChainReward {
  /** Extra building blocks earned by reaching this height. */
  blocks: number;
  festival: boolean;
  milestone: boolean;
}

/** What reaching a chain height earns. Call once, right after the height grows. */
export function chainReward(height: number): ChainReward {
  const festival = height > 0 && height % 20 === 0 && height <= 60;
  return { blocks: festival ? FESTIVAL_BLOCKS : 0, festival, milestone: MILESTONES.includes(height) };
}
