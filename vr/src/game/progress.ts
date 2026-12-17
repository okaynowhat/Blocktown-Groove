import { COIN_CAP, type Profile } from '../save/schema';
import type { Grade } from './judge';
import { addPending } from './node';
import type { RivalSpec } from './rivals';
import type { ItemId } from './items';

/** Coins for a story win (play.html line 2489: "save.coins+=20"). */
export const WIN_COINS = 20;
/** A freeplay battle sends the node a block from this grade up (B; play.html line 2594). */
export const FREEPLAY_NODE_GRADE: Grade = 'B';
const GRADE_ORDER: readonly Grade[] = ['C', 'B', 'A', 'S'];

/** Adds coins, never past Blocktown's supply limit (play.html line 866). */
export function addCoins(p: Profile, n: number): void {
  p.coins = Math.min(COIN_CAP, p.coins + n);
}

/** 'room': a song in an online dance room (0.8.0), with the 2D room's rewards (see applyBattleResult). */
export type BattleMode = 'story' | 'free' | 'room';

export interface BattleReward {
  coins: number;
  /** The outfit piece won for the first time, if any. */
  item: ItemId | null;
  newBest: boolean;
  /** A block was sent to the node. */
  nodeBlock: boolean;
}

/**
 * Applies a finished battle, as the 2D endBattle() and updateBattle() do (play.html lines 2479
 * to 2595). Story: the best score always counts; a win beats the rival, gives its piece (worn at
 * once), coins and a block for the node. Freeplay (songs already beaten): only the best score,
 * and a node block for grade B or better.
 */
export function applyBattleResult(p: Profile, rival: RivalSpec, mode: BattleMode, won: boolean, score: number, grade: Grade): BattleReward {
  if (mode === 'room') {
    // A room song (the 2D updateBattle for mode 'room'): the best score counts only on a song this
    // player has beaten in the story, and so does the node block for grade B or better (2D sends it
    // for any song; VR pays nothing on a song the player has not opened, so a room cannot be used to
    // farm). No coins and no pieces; the room's team goal pays its own coins.
    const open = p.done[rival.id];
    const best = open && score > p.best[rival.id];
    if (best) p.best[rival.id] = score;
    const nodeBlock = open && GRADE_ORDER.indexOf(grade) >= GRADE_ORDER.indexOf(FREEPLAY_NODE_GRADE);
    if (nodeBlock) addPending(p.node, 1);
    return { coins: 0, item: null, newBest: best, nodeBlock };
  }
  const newBest = score > p.best[rival.id];
  if (newBest) p.best[rival.id] = score;
  if (mode === 'free') {
    const nodeBlock = GRADE_ORDER.indexOf(grade) >= GRADE_ORDER.indexOf(FREEPLAY_NODE_GRADE);
    if (nodeBlock) addPending(p.node, 1);
    return { coins: 0, item: null, newBest, nodeBlock };
  }
  if (!won) return { coins: 0, item: null, newBest, nodeBlock: false };
  const piece = rival.item;
  const fresh = !p.items[piece];
  p.items[piece] = true;
  p.wear[piece] = true;
  p.done[rival.id] = true;
  addCoins(p, WIN_COINS);
  addPending(p.node, 1);
  return { coins: WIN_COINS, item: fresh ? piece : null, newBest, nodeBlock: true };
}
