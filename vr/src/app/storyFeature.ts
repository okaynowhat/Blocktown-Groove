import { isRivalId, rivalById, spotToWorld, type RivalSpec } from '../game/rivals';
import { rivalsBeaten, storyGate, storyStep } from '../game/story';
import { DISTRICTS, DOWNTOWN, districtAt, npcIn, type DistrictSpec } from '../game/districts';
import type { StringKey } from '../i18n/strings';
import { ALL_LESSONS, totalDone } from '../game/academy';
import { crownPage, newsPages, freeplayPage, goalsPage, newsPage, type T } from './pages';
import { Confetti } from '../world/confetti';
import type { Character, Talk } from './cast';
import type { Core, Feature } from './core';
import type { Overlays } from './overlays';

/** What each rival says before a battle (their own lines, not from the 2D game). */
const TAUNT: Record<RivalSpec['id'], StringKey> = {
  r1: 'samTalk', r2: 'tinaTalk', r3: 'tonyTalk', boss: 'bossTalk',
  s1: 'wesTalk', s2: 'lenaTalk', s3: 'solTalk', sboss: 'tideTalk',
  f1: 'gretaTalk', f2: 'shaunTalk', f3: 'beaTalk', fboss: 'frostTalk',
  h1: 'noraTalk', h2: 'moTalk', h3: 'fionaTalk', hboss: 'dameTalk',
  e1: 'finnTalk', e2: 'gwenTalk', e3: 'leoTalk', eboss: 'auroraTalk', k1: 'genesisTalk', k2: 'hankTalk', k3: 'hollyTalk', kboss: 'consensusTalk',
  d1: 'dinaTalk', d2: 'tariqTalk', d3: 'miraTalk', dboss: 'duneTalk', w1: 'harrietTalk', w2: 'connorTalk', w3: 'miloTalk', wboss: 'baronessTalk',
  u1: 'sashaTalk', u2: 'pabloTalk', u3: 'ivyTalk', uboss: 'entropyTalk', x1: 'opalTalk', x2: 'sidTalk', x3: 'halleyTalk', xboss: 'cosmosTalk',
};
/** Characters whose places come in later versions say so. */
const LATER: Partial<Record<Character['key'], StringKey>> = { tag: 'maxSoon', race: 'floSoon' };


/**
 * The story of the district on show: what characters say, the goal line, the Goals, Freeplay and
 * What's new pages, and the calm celebration when a crown is won.
 */
export class StoryFeature implements Feature {
  readonly confetti = new Confetti();
  /** The district whose songs Freeplay shows (the district on show when the menu opens). */
  freeTab = 0;
  /** What's new: which page (it opens at the first). */
  newsTab = 0;
  /** The district whose crown page shows next. */
  private crownOf: DistrictSpec = DISTRICTS[0]!;
  /** Set by activities: their talk text and button while they are possible or running. */
  activityTalk: (c: Character) => Talk | null = () => null;
  /** Set by activities: the goal line while one runs. */
  activityGoal: () => string | null = () => null;
  activityStamp: () => number = () => 0;

  constructor(private readonly core: Core, private readonly overlays: Overlays, version: string) {
    core.scene.add(this.confetti.mesh);
    const t: T = (k, ...a) => core.t(k, ...a);
    overlays.pages.goals = () => goalsPage(t, core.profile, core.district, this.goalText());
    overlays.pages.freeplay = () => freeplayPage(t, core.profile, core.modes.activity !== 'none' || core.tour, this.freeTab);
    overlays.pages.news = () => newsPage(t, version, core.hasProfile && core.profile.settings.drive, this.newsTab);
    overlays.pages.crown = () => crownPage(t, this.crownOf);
    overlays.onPage = (o) => {
      if (o === 'news') this.newsTab = 0;
    };
  }

  private t(k: StringKey, ...a: (string | number)[]): string {
    return this.core.t(k, ...a);
  }

  /** What a character says now, with a button when there is something to start. */
  talk(c: Character): Talk {
    const p = this.core.profile;
    const busy = this.core.modes.activity !== 'none';
    // On a tour only Captain Coral talks (the 2D tour, play.html line 2358).
    if (this.core.tour && c.key !== 'ferry') return { text: this.t('tourOnly'), button: null };
    const fromActivity = this.activityTalk(c);
    if (fromActivity) return fromActivity;
    if (isRivalId(c.key)) {
      const r = rivalById(c.key);
      const gate = storyGate(p, r);
      if (gate === 'already') return { text: r.kind === 'boss' ? this.t('bossDone', r.name) : this.t('already', r.name), button: null };
      if (gate === 'needs') return { text: `${r.name}: ${this.t(DISTRICTS[r.district]?.bossNeed ?? 'bossNeed')}`, button: null };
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
    const d = this.core.district;
    if (this.core.tour) return this.t('tourObj', this.t(d.name));
    if (p.node.carry) return this.t('nodeCarryGoal');
    const s = storyStep(p, d);
    if (s.kind === 'rivals') return this.t('objRivals', s.beaten);
    if (s.kind === 'event') return this.t(d.objEvent);
    if (s.kind === 'boss') return this.t(d.objBoss);
    if (p.node.pending > 0) {
      return p.node.d === d.index ? this.t('goalNode') : this.t('goalNodeAway', this.t(districtAt(p.node.d).name));
    }
    if (s.kind === 'ferry') return this.t('objFerryTo', this.t(s.to.name));
    // After the story, the Block Academy until all 42 lessons are done (VR; the 2D objective ends here).
    // Where Professor Block does not teach (the Shore), the line says where he does: Downtown.
    if (totalDone(p.acad) < ALL_LESSONS) {
      return npcIn(d, 'acad') ? this.t('acadGoalLine') : this.t('acadGoalAway', this.t(DOWNTOWN.name));
    }
    return this.t('doneAll');
  }

  /** Changes whenever goalText would. */
  goalStamp(): number {
    // Asked every frame by the HUD, so it builds no objects (storyStep's order, as numbers).
    const p = this.core.profile;
    const d = this.core.district;
    const beaten = rivalsBeaten(p, d);
    const step = beaten < 3 ? beaten : !p.items[d.eventItem] ? 4 : !p.done[d.bossId] ? 5 : 6;
    let bosses = 0;
    for (let i = 0; i < DISTRICTS.length; i++) if (p.done[DISTRICTS[i]!.bossId]) bosses |= 1 << i;
    const flags = (p.node.pending > 0 ? 1 : 0) + (totalDone(p.acad) < ALL_LESSONS ? 2 : 0) + (p.node.carry ? 4 : 0)
      + (this.core.tour ? 8 : 0) + bosses * 16 + p.node.d * 256;
    return ((d.index * 10 + step) * 100000 + this.activityStamp()) * 1024 + flags;
  }

  /**
   * After a story win over the boss: confetti falls on the plaza, and once the result board is
   * closed the crown page says Downtown is complete. Nothing flashes and the view never moves.
   */
  afterWin(r: RivalSpec): void {
    if (r.kind !== 'boss') return;
    this.crownOf = DISTRICTS[r.district] ?? this.crownOf;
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
    // The crown of the district on show (a crown missed elsewhere shows when that district is next played).
    const d = c.district;
    if (c.tour || !p.done[d.bossId] || p.crownSeen[d.id]) return false;
    p.crownSeen[d.id] = true;
    this.crownOf = d;
    c.persist();
    this.overlays.open('crown');
    return true;
  }

  update(dt: number): void {
    this.confetti.update(dt);
  }

  /** Freeplay's ◀ ▶ step through the districts (the page is shown again at once). */
  action(id: string): boolean {
    const n = /^news:page:(-1|1)$/.exec(id);
    if (n) {
      const pages = newsPages(this.core.hasProfile && this.core.profile.settings.drive);
      this.newsTab = Math.max(0, Math.min(pages - 1, this.newsTab + Number(n[1])));
      this.overlays.show();
      return true;
    }
    const m = /^free:tab:(-1|1)$/.exec(id);
    if (!m) return false;
    this.freeTab = (this.freeTab + Number(m[1]) + DISTRICTS.length) % DISTRICTS.length;
    this.overlays.show();
    return true;
  }

  reset(): void {
    this.confetti.mesh.visible = false;
  }

  district(): void {
    this.confetti.mesh.visible = false;
    this.freeTab = this.core.district.index;
  }

}
