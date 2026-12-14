/**
 * Game time that can be paused without stopping the sound device: while paused, time stands
 * still (so a battle freezes) but sound effects such as menu clicks still play.
 * raw is the source clock in seconds (the audio clock or the page clock).
 */
export class PausableClock {
  private offset = 0;
  private pausedAt = -1;
  private pausedRaw = 0;

  constructor(private raw: () => number) {}

  get paused(): boolean {
    return this.pausedAt >= 0;
  }

  now(): number {
    return this.paused ? this.pausedAt : this.raw() - this.offset;
  }

  /** The source-clock time for a game time, for scheduling sounds. */
  toRaw(t: number): number {
    return t + this.offset;
  }

  pause(): void {
    if (this.paused) return;
    this.pausedAt = this.now();
    this.pausedRaw = this.raw();
  }

  resume(): void {
    if (!this.paused) return;
    this.offset += this.raw() - this.pausedRaw;
    this.pausedAt = -1;
  }

  /** Switches to another source clock without a jump in game time. */
  setSource(raw: () => number): void {
    const t = this.now();
    const wasPaused = this.paused;
    this.raw = raw;
    this.offset = raw() - (wasPaused ? this.pausedAt : t);
    if (wasPaused) this.pausedRaw = raw();
  }
}
