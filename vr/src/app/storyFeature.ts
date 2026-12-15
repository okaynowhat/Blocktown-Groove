import { isRivalId, rivalById, spotToWorld, type RivalSpec } from '../game/rivals';
import { EVENT_ITEM, rivalsBeaten, storyGate, storyStep } from '../game/story';
import type { StringKey } from '../i18n/strings';
import { ALL_LESSONS, totalDone } from '../game/academy';
import { crownPage, freeplayPage, goalsPage, newsPage, type T } from './pages';
import { Confetti } from '../world/confetti';
import type { Character, Talk } from './cast';
import type { Core, Feature } from './core';
import type { Overlays } from './overlays';

/** What each rival says before a battle (their own lines, not from the 2D game). */
const TAUNT: Record<RivalSpec['id'], StringKey> = { r1: 'samTalk', r2: 'tinaTalk', r3: 'tonyTalk', boss: 'bossTalk' };
/** Characters whose places come in later versions say so. */
const LATER: Partial<Record<Character['key'], StringKey>> = { ferry: 'coralSoon', tag: 'maxSoon', race: 'floSoon' };

/**
 * Downtown's story: what characters say, the goal line, the Goals, Freeplay and What's new
 * pages, and the calm celebration when the crown is won.
 */
export class StoryFeature implements Feature {
  readonly confetti = new Confetti();
  /** Set by activities: their talk text and button while they are possible or running. */
  activityTalk: (c: Character) => Talk | null = () => null;
  /** Set by activities: the goal line while one runs. */
  activityGoal: () => string | null = () => null;
  activityStamp: () => number = () => 0;

  constructor(private readonly core: Core, private readonly overlays: Overlays, version: string) {
    core.scene.add(this.confetti.mesh);
    const t: T = (k, ...a) => core.t(k, ...a);
    overlays.pages.goals = () => goalsPage(t, core.profile, this.goalText());
    overlays.pages.freeplay = () => freeplayPage(t, core.profile, core.modes.activity !== 'none');
    overlays.pages.news = () => newsPage(t, version);
    overlays.pages.crown = () => crownPage(t);
  }

  private t(k: StringKey, ...a: (string | number)[]): string {
    return this.core.t(k, ...a);
  }

  /** What a character says now, with a button when there is something to start. */
  talk(c: Character): Talk {
    const p = this.core.profile;
    const busy = this.core.modes.activity !== 'none';
    const fromActivity = this.activityTalk(c);
    if (fromActivity) return fromActivity;
    if (isRivalId(c.key)) {
      const r = rivalById(c.key);
      const gate = storyGate(p, r);
      if (gate === 'already') return { text: r.kind === 'boss' ? this.t('bossDone', r.name) : this.t('already', r.name), button: null };
      if (gate === 'needs') return { text: `${r.name}: ${this.t('bossNeed')}`, button: null };
      return { text: this.t(TAUNT[r.id]), button: busy ? null : { id: `battle:story:${r.id}`, label: this.t('startBattle') } };
    }
    const later = LATER[c.key];
    return { text: later ? this.t(later) : c.name, button: null };
  }

  /** The next step of the story, in the 2D objective's words. */
  goalText(): string {
    const a = this.activityGoal();
    if (a) return a;
    const p = this.core.profile;
    const s = storyStep(p);
    if (s.kind === 'rivals') return this.t('objRivals', s.beaten);
    if (s.kind === 'event') return this.t('objDj');
    if (s.kind === 'boss') return this.t('objBoss');
    if (p.node.pending > 0) return this.t('goalNode');
    // After the story, the Block Academy until all 42 lessons are done (VR; the 2D objective ends here).
    return totalDone(p.acad) < ALL_LESSONS ? this.t('acadGoalLine') : this.t('objDone');
  }

  /** Changes whenever goalText would. */
  goalStamp(): number {
    // Asked every frame by the HUD, so it builds no objects (storyStep's order, as numbers).
    const p = this.core.profile;
    const beaten = rivalsBeaten(p);
    const step = beaten < 3 ? beaten : !p.items[EVENT_ITEM] ? 4 : !p.done.boss ? 5 : 6;
    return step * 100000 + this.activityStamp() * 10 + (p.node.pending > 0 ? 1 : 0) + (totalDone(p.acad) < ALL_LESSONS ? 2 : 0);
  }

  /**
   * After a story win over the boss: confetti falls on the plaza, and once the result board is
   * closed the crown page says Downtown is complete. Nothing flashes and the view never moves.
   */
  afterWin(r: RivalSpec): void {
    if (r.kind !== 'boss') return;
    const at = spotToWorld(r.at);
    this.confetti.burst(at.x, at.z);
  }

  /**
   * Opens the crown page once the boss is beaten and the player is back in play (after the result
   * board, or the next time they play if they left first). It is saved as seen once shown.
   */
  showCrownIfDue(): boolean {
    const c = this.core;
    if (!c.hasProfile || c.modes.mode !== 'play' || c.overlay) return false;
    const p = c.profile;
    if (!p.done.boss || p.crownSeen) return false;
    p.crownSeen = true;
    c.persist();
    this.overlays.open('crown');
    return true;
  }

  update(dt: number): void {
    this.confetti.update(dt);
  }

  reset(): void {
    this.confetti.mesh.visible = false;
  }
}
