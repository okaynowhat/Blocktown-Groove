import { makeRng } from '../core/rng';
import { piecesOwned } from '../game/story';
import { createProfile, deleteProfile, nameOf } from '../save/profiles';
import { PROFILE_SLOTS } from '../save/schema';
import { confirmDeletePage, profilesPage, type T } from './pages';
import type { Core, Feature } from './core';
import type { Overlays } from './overlays';

/** One slot as the start screen and the Players page show it. */
export interface SlotSummary {
  slot: number;
  name: string | null;
  pieces: number;
  coins: number;
  current: boolean;
}

/**
 * The three players: the Players page in the menu (play as another player, add one, delete one
 * after a confirmation) and the same actions for the start screen. No typed names: a new player
 * gets a random preset name, which the look creator can change.
 */
export class ProfilesFeature implements Feature {
  private pendingDelete = -1;
  private readonly rng = makeRng(Date.now() & 0xffff);
  /**
   * Switches play to another slot: the game saves the current player first, then (for a new
   * player) calls create(), resets and respawns.
   */
  onSwitch: (slot: number, created: boolean) => void = () => undefined;

  constructor(private readonly core: Core, private readonly overlays: Overlays) {
    const t: T = (k, ...a) => core.t(k, ...a);
    overlays.pages.profiles = () => profilesPage(t, this.summaries());
    overlays.pages.confirmDelete = () => {
      const p = core.save.slots[this.pendingDelete];
      return confirmDeletePage(t, p ? nameOf(p.ni) : '');
    };
  }

  summaries(): SlotSummary[] {
    const s = this.core.save;
    return Array.from({ length: PROFILE_SLOTS }, (_, i) => {
      const p = s.slots[i];
      return { slot: i, name: p ? nameOf(p.ni) : null, pieces: p ? piecesOwned(p) : 0, coins: p ? p.coins : 0, current: i === s.cur && !!p };
    });
  }

  /** Adds a player in an empty slot (random preset name, as the 2D game). */
  create(slot: number): boolean {
    const ok = createProfile(this.core.save, slot, this.rng);
    if (ok) this.core.persist();
    return ok;
  }

  remove(slot: number): boolean {
    const ok = deleteProfile(this.core.save, slot);
    if (ok) this.core.persist();
    return ok;
  }

  action(id: string): boolean {
    if (id === 'profile:cancel') {
      this.pendingDelete = -1;
      this.overlays.switchTo('profiles');
      return true;
    }
    if (id === 'profile:confirm') {
      if (this.pendingDelete !== this.core.save.cur) this.remove(this.pendingDelete);
      this.pendingDelete = -1;
      this.overlays.switchTo('profiles');
      return true;
    }
    const m = /^profile:(play|new|delete):([0-2])$/.exec(id);
    if (!m) return false;
    const slot = Number(m[2]);
    if (m[1] === 'delete') {
      if (slot === this.core.save.cur) return true;
      this.pendingDelete = slot;
      this.overlays.switchTo('confirmDelete');
    } else if (m[1] === 'new') {
      if (!this.core.save.slots[slot]) this.onSwitch(slot, true);
    } else if (this.core.save.slots[slot]) {
      this.onSwitch(slot, false);
    }
    return true;
  }
}
