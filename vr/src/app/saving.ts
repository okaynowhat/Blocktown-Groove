import { SAVE_KEY } from '../save/schema';
import type { LoadResult } from '../save/store';
import type { Core } from './core';

/**
 * Writes the save shortly after something changes, and keeps two tabs from overwriting each
 * other: a tab with nothing unsaved takes over newer progress from another tab; a tab with
 * unsaved changes stops saving and says so (the store refuses to write over newer text).
 */
export class Saving {
  /** True while there are changes not yet written to storage. */
  dirty = false;
  private timer = 0;
  private warnAt = -Infinity;
  /** Called before writing, so features can copy their state into the save (placed blocks). */
  beforeWrite: () => void = () => undefined;
  /** Called after another tab's progress was taken over. */
  afterAdopt: () => void = () => undefined;

  constructor(private readonly core: Core) {
    core.persist = () => this.persist();
    window.addEventListener('pagehide', () => {
      if (this.dirty) this.flush();
    });
    window.addEventListener('storage', (e) => {
      if (e.key === SAVE_KEY) this.onChangedElsewhere();
    });
  }

  persist(): void {
    this.dirty = true;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.flush(), 250);
  }

  flush(): void {
    window.clearTimeout(this.timer);
    this.beforeWrite();
    const outcome = this.core.store.save(this.core.save);
    if (outcome === 'saved') {
      this.dirty = false;
      return;
    }
    const now = performance.now();
    if (now - this.warnAt > 30000 || outcome === 'conflict') {
      this.warnAt = now;
      const b = this.core.store.blocked;
      this.core.toast(this.core.t(b === 'otherTab' ? 'saveWarnOtherTab' : b === 'newer' ? 'saveWarnNewer' : 'saveWarnFail'), 6);
    }
  }

  /** The message for the start screen about how the save was loaded. */
  loadWarning(load: LoadResult, dropped: number): string {
    const t = (k: Parameters<Core['t']>[0]) => this.core.t(k);
    if (this.core.store.blocked === 'newer') return t('saveWarnNewer');
    if (load.backupKey && !load.migrated) return t('saveWarnBackup');
    if (this.core.store.failing) return t('saveWarnFail');
    if (load.issues.length > 0 || dropped > 0) return t('saveWarnFixed');
    return '';
  }

  /**
   * Another tab saved. With nothing unsaved here and no battle running, take its progress;
   * otherwise stop saving in this tab (the store refuses) and tell the player.
   */
  private onChangedElsewhere(): void {
    // A queued event may refer to a save we already adopted.
    if (!this.core.store.changedElsewhere()) return;
    if (this.dirty || this.core.modes.mode === 'battle' || this.core.store.blocked !== 'none') {
      this.flush();
      return;
    }
    const mine = this.core.save.cur;
    const r = this.core.store.reload(this.core.save.lang);
    if (this.core.store.blocked !== 'none') return;
    if (this.core.modes.mode !== 'start' && r.data.slots[mine]?.pid !== this.core.save.slots[mine]?.pid) {
      // The other tab deleted or replaced this player, or left an unreadable save. Keep playing here,
      // but never save over it: as with any other-tab conflict, stop saving and say so.
      this.core.store.holdForOtherTab();
      this.core.toast(this.core.t('saveWarnOtherTab'), 6);
      return;
    }
    // Keep playing the same player here, even if the other tab plays someone else.
    this.core.save = r.data;
    if (r.data.slots[mine]) this.core.save.cur = mine;
    this.afterAdopt();
    if (this.core.modes.mode !== 'start') this.core.toast(this.core.t('saveReloaded'), 4);
  }
}
