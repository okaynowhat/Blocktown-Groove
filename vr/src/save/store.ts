import { SAVE_KEY, defaultSave, parseSave, type Lang, type Profile, type SaveData } from './schema';

/** The part of the Web Storage API the store needs, so tests can pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

/** At most this many backups are kept (the newest). */
export const MAX_BACKUPS = 3;

/** Why saving is off, if it is. */
export type SaveBlock = 'none' | 'storage' | 'backupFailed' | 'newer' | 'otherTab';

export interface LoadResult {
  data: SaveData;
  /** Key the unreadable save was copied to, if there was one. */
  backupKey: string | null;
  /** Fields that were reset because their stored value was invalid, or why the save was unreadable. */
  issues: string[];
  /** True when an older save format was converted (its original text is at backupKey). */
  migrated?: boolean;
}

export type SaveOutcome = 'saved' | 'failed' | 'blocked' | 'conflict';

const BACKUP_PREFIX = `${SAVE_KEY}-backup-`;

export function backupKeyFor(now: number): string {
  return `${BACKUP_PREFIX}${now}`;
}

/** A player slot or the chest was dropped or repaired while reading, so the original text must be kept. */
function lostPlayers(issues: readonly string[]): boolean {
  return issues.some((i) => i === 'slots' || i.startsWith('slots.') || i === 'chest');
}

/**
 * Reads and writes the save. It remembers the exact text it last read or wrote; if the stored
 * text has changed since (another tab saved), it refuses to write over it.
 */
export class SaveStore {
  private blockReason: SaveBlock = 'storage';
  private failed = false;
  private lastText: string | null = null;

  constructor(private readonly storage: KeyValueStorage | null, private readonly now: () => number = Date.now) {}

  /** Why saving is switched off ('none' when it is on). */
  get blocked(): SaveBlock {
    return this.blockReason;
  }

  /** True when progress is not being saved; the game shows a warning. */
  get failing(): boolean {
    return this.failed || this.blockReason !== 'none';
  }

  load(fallbackLang: Lang): LoadResult {
    this.blockReason = 'storage';
    let text: string | null;
    try {
      if (!this.storage) throw new Error('no storage');
      text = this.storage.getItem(SAVE_KEY);
    } catch {
      return { data: defaultSave(fallbackLang), backupKey: null, issues: ['storage'] };
    }
    this.lastText = text;
    const parsed = parseSave(text, fallbackLang);
    if (parsed.kind === 'empty') {
      this.blockReason = 'none';
      return { data: defaultSave(fallbackLang), backupKey: null, issues: [] };
    }
    if (parsed.kind === 'ok' && !parsed.migrated && !lostPlayers(parsed.issues)) {
      this.blockReason = 'none';
      return { data: parsed.data, backupKey: null, issues: parsed.issues };
    }
    if (parsed.kind === 'ok') {
      // An older format was converted, or a player's data had to be repaired. Keep the original
      // text aside before it is replaced.
      const key = this.backup(text ?? '');
      this.blockReason = key ? 'none' : 'backupFailed';
      return { data: parsed.data, backupKey: key, issues: parsed.issues, migrated: parsed.migrated };
    }
    if (parsed.reason === 'newer') {
      // A newer version of the game wrote this. Leave it exactly as it is and do not save.
      this.blockReason = 'newer';
      return { data: defaultSave(fallbackLang), backupKey: null, issues: ['unreadable:newer'] };
    }
    // Unreadable: copy it aside before anything replaces it. If the copy fails, never write.
    const key = this.backup(text ?? '');
    this.blockReason = key ? 'none' : 'backupFailed';
    return { data: defaultSave(fallbackLang), backupKey: key, issues: [`unreadable:${parsed.reason}`] };
  }

  /**
   * Copies text to a backup key. A backup with the same text is not made twice, and only the
   * newest MAX_BACKUPS are kept. Returns the key holding the text, or null if it could not be kept.
   */
  private backup(text: string): string | null {
    const s = this.storage;
    if (!s) return null;
    try {
      const keys: string[] = [];
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k && k.startsWith(BACKUP_PREFIX)) keys.push(k);
      }
      const same = keys.find((k) => s.getItem(k) === text);
      if (same) return same;
      let key = backupKeyFor(this.now());
      for (let n = 1; s.getItem(key) !== null; n++) key = `${backupKeyFor(this.now())}-${n}`;
      s.setItem(key, text);
      keys.push(key);
      const stamp = (k: string) => parseInt(k.slice(BACKUP_PREFIX.length), 10) || 0;
      keys.sort((a, b) => stamp(b) - stamp(a));
      for (const old of keys.slice(MAX_BACKUPS)) s.removeItem(old);
      return key;
    } catch {
      return null;
    }
  }

  /** True if another tab (or anything else) has changed the save since this store last touched it. */
  changedElsewhere(): boolean {
    if (!this.storage) return false;
    try {
      return this.storage.getItem(SAVE_KEY) !== this.lastText;
    } catch {
      return false;
    }
  }

  /** Stops saving in this tab because another tab's save must not be overwritten. */
  holdForOtherTab(): void {
    this.blockReason = 'otherTab';
  }

  /** Re-reads the save after another tab changed it, and resumes saving if it was paused for that. */
  reload(fallbackLang: Lang): LoadResult {
    return this.load(fallbackLang);
  }

  /** Only add a travel copy to the visible slots after the entire save succeeds. */
  addCopy(data: SaveData, slot: number, copy: Profile): boolean {
    if (data.slots[slot] !== null) return false;
    const slots = data.slots.slice();
    slots[slot] = copy;
    if (this.save({ ...data, slots }) !== 'saved') return false;
    data.slots[slot] = copy;
    return true;
  }

  save(data: SaveData): SaveOutcome {
    if (!this.storage || this.blockReason !== 'none') return 'blocked';
    try {
      const text = JSON.stringify(data);
      // A failed read cannot establish that the slot is still empty or the save unchanged.
      if (this.storage.getItem(SAVE_KEY) !== this.lastText) {
        this.blockReason = 'otherTab';
        return 'conflict';
      }
      this.storage.setItem(SAVE_KEY, text);
      this.lastText = text;
      this.failed = false;
      return 'saved';
    } catch {
      this.failed = true;
      return 'failed';
    }
  }
}
