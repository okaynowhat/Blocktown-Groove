import { SAVE_KEY, defaultSave, parseSave, type Lang, type SaveData } from './schema';

/** The part of the Web Storage API the store needs, so tests can pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Why saving is off, if it is. */
export type SaveBlock = 'none' | 'storage' | 'backupFailed' | 'newer' | 'otherTab';

export interface LoadResult {
  data: SaveData;
  /** Key the unreadable save was copied to, if there was one. */
  backupKey: string | null;
  /** Fields that were reset because their stored value was invalid, or why the save was unreadable. */
  issues: string[];
}

export type SaveOutcome = 'saved' | 'failed' | 'blocked' | 'conflict';

export function backupKeyFor(now: number): string {
  return `${SAVE_KEY}-backup-${now}`;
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
    if (parsed.kind !== 'unreadable') {
      this.blockReason = 'none';
      const data = parsed.kind === 'ok' ? parsed.data : defaultSave(fallbackLang);
      return { data, backupKey: null, issues: parsed.kind === 'ok' ? parsed.issues : [] };
    }
    if (parsed.reason === 'newer') {
      // A newer version of the game wrote this. Leave it exactly as it is and do not save.
      this.blockReason = 'newer';
      return { data: defaultSave(fallbackLang), backupKey: null, issues: ['unreadable:newer'] };
    }
    // Unreadable: copy it aside before anything replaces it. If the copy fails, never write.
    const key = backupKeyFor(this.now());
    try {
      this.storage.setItem(key, text ?? '');
      this.blockReason = 'none';
      return { data: defaultSave(fallbackLang), backupKey: key, issues: [`unreadable:${parsed.reason}`] };
    } catch {
      this.blockReason = 'backupFailed';
      return { data: defaultSave(fallbackLang), backupKey: null, issues: [`unreadable:${parsed.reason}`] };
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

  /** Re-reads the save after another tab changed it, and resumes saving if it was paused for that. */
  reload(fallbackLang: Lang): LoadResult {
    return this.load(fallbackLang);
  }

  save(data: SaveData): SaveOutcome {
    if (!this.storage || this.blockReason !== 'none') return 'blocked';
    if (this.changedElsewhere()) {
      this.blockReason = 'otherTab';
      return 'conflict';
    }
    try {
      const text = JSON.stringify(data);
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
