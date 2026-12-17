/**
 * The game's state machine, written out so every allowed change is visible in one place.
 *
 * Mode: where the player is.
 *  - start:  the flat start screen (nothing in the world is played).
 *  - play:   walking around a district; an activity may be running.
 *  - battle: a dance battle (nothing moves the player, C13).
 *
 * Activity: a timed job running during play, at most one at a time (as in the 2D game, which
 * refuses to start one while another runs). It pauses while a battle or a menu is open.
 *
 * Overlay: a menu page on top of play or a battle; it pauses the game (C9).
 */
export type Mode = 'start' | 'play' | 'battle';
/**
 * 'zone': DJ Zone's dance floor (Downtown). 'hunt': another district's event (the shell hunt, the
 * lantern run, the payment rush). 'place': a place's panel is open (no battle, event or delivery
 * meanwhile, and the other way round). 'key': the node key is being carried to the vault.
 * 'lesson': the Block Academy board is open. 'guide': Captain Coral's district guide is open.
 * 'travel': the view is fading to another district (nothing starts until it has arrived).
 * 'drive': the player is in a car (experimental driving): nothing else starts until they get out.
 * 'room': the player is in an online dance room (0.8.0): only the room's own song can start a battle,
 * and nothing else starts until they leave the room.
 */
export type Activity = 'none' | 'zone' | 'hunt' | 'delivery' | 'place' | 'key' | 'lesson' | 'guide' | 'travel' | 'drive' | 'room';

export const MODE_TRANSITIONS: Readonly<Record<Mode, readonly Mode[]>> = {
  start: ['play'],
  play: ['battle', 'start'],
  battle: ['play', 'start'],
};

export class ModeMachine {
  private current: Mode = 'start';
  private job: Activity = 'none';
  /** Called whenever an activity begins or ends. */
  onActivity: () => void = () => undefined;
  /** Called after the mode changes, with the new mode. */
  onMode: (to: Mode) => void = () => undefined;

  get mode(): Mode {
    return this.current;
  }

  get activity(): Activity {
    return this.job;
  }

  can(to: Mode): boolean {
    return to === this.current || MODE_TRANSITIONS[this.current].includes(to);
  }

  /** Moves to another mode. Leaving play for the start screen also ends any activity. */
  to(to: Mode): void {
    if (!this.can(to)) throw new Error(`mode ${this.current} cannot go to ${to}`);
    const changed = to !== this.current;
    this.current = to;
    if (to === 'start') this.setJob('none');
    if (changed) this.onMode(to);
  }

  /** Whether an activity could start now: during play, with none running. */
  canBegin(): boolean {
    return this.current === 'play' && this.job === 'none';
  }

  /** Starts an activity; only during play and when none is running. */
  begin(a: Exclude<Activity, 'none'>): boolean {
    if (!this.canBegin()) return false;
    this.setJob(a);
    return true;
  }

  end(): void {
    this.setJob('none');
  }

  private setJob(a: Activity): void {
    if (a === this.job) return;
    this.job = a;
    this.onActivity();
  }
}
