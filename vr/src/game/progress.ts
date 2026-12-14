import type { StringKey } from '../i18n/strings';
import type { SaveData } from '../save/schema';
import { addPending } from './node';

export const WIN_COINS = 20;
/**
 * Building blocks for a win. The 2D game pays 5 blocks for a delivery (play.html line 2547,
 * "save.coins+=10;save.blocks+=5"); deliveries are not in VR yet, so a battle win pays the same.
 */
export const WIN_BLOCKS = 5;

export function goalKey(s: SaveData): StringKey {
  if (s.wins.r1 === 0) return 'goalSam';
  if (s.node.pending > 0) return 'goalNode';
  return 'goalFree';
}

export interface BattleReward {
  coins: number;
  blocks: number;
  newCap: boolean;
  newBest: boolean;
}

/** Applies a finished battle against Sam to the save, as the 2D story mode does. */
export function applyBattleResult(s: SaveData, won: boolean, score: number): BattleReward {
  const newBest = score > s.best.r1;
  if (newBest) s.best.r1 = score;
  if (!won) return { coins: 0, blocks: 0, newCap: false, newBest };
  const newCap = !s.items.neonCap;
  s.items.neonCap = true;
  s.wins.r1++;
  s.coins += WIN_COINS;
  s.blocks += WIN_BLOCKS;
  addPending(s.node, 1);
  return { coins: WIN_COINS, blocks: WIN_BLOCKS, newCap, newBest };
}
