/**
 * The three player slots, as the 2D profile screen (play.html lines 901 to 926): a new player
 * gets a random preset name and the slot's shirt colour; deleting asks first (in the UI).
 */
import type { Rng } from '../core/rng';
import { NAMES } from '../game/looks';
import { PROFILE_SLOTS, newProfile, type SaveData } from './schema';

/** Creates a player in an empty slot and makes it the current one. Returns false if the slot is taken. */
export function createProfile(s: SaveData, slot: number, rng: Rng): boolean {
  if (slot < 0 || slot >= PROFILE_SLOTS || s.slots[slot]) return false;
  s.slots[slot] = newProfile(Math.floor(rng() * NAMES.length), slot);
  s.cur = slot;
  return true;
}

/** Deletes a player. If it was the current one, the first remaining player becomes current. */
export function deleteProfile(s: SaveData, slot: number): boolean {
  if (!s.slots[slot]) return false;
  s.slots[slot] = null;
  if (s.cur === slot) {
    const next = s.slots.findIndex((p) => p !== null);
    s.cur = next >= 0 ? next : 0;
  }
  return true;
}

/** Chooses which player is played. */
export function chooseProfile(s: SaveData, slot: number): boolean {
  if (!s.slots[slot]) return false;
  s.cur = slot;
  return true;
}

export function nameOf(ni: number): string {
  return NAMES[ni] ?? NAMES[0];
}
