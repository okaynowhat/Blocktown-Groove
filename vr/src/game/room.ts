import { CHARTS, EMOTES, ROOM_TWISTS, maxScore, type RoomMsg, type RoomState, type RoomStateName } from '../net/messages';

/**
 * A dance room, as the 2D game runs one (roomEnter, roomTick, roomList, roomTeam, roomAct and
 * roomEmote in play.html): every member republishes one small state message, a guest follows the
 * first host it sees and nobody else, and everyone plays the same chart locally, so network delay
 * never changes the dancing. Plain logic with the clock passed in; the feature does the sending.
 */

/** A room lists at most this many other players (the 2D ROOM_MAX). */
export const ROOM_MAX = 12;
/** Republish at least this often, and changes at most this often (milliseconds; the 2D roomTick). */
export const RESEND_MS = 9000;
export const CHANGE_MS = 2500;
/** A member not heard from for this long leaves the list. */
export const MEMBER_GONE_MS = 40000;
/** An emote shows beside a name for this long. */
export const EMOTE_MS = 6000;
/** The team goal: each counted player's share of the song's best score (0.62), and its coins. */
export const TEAM_SHARE = 0.62;
export const TEAM_COINS = 10;
/** VR pays the team goal only with at least this many players who finished the game (you and one more). */
export const TEAM_MIN = 2;

export interface Member {
  o: RoomMsg;
  /** When this device last heard from them (its own clock). */
  seen: number;
  /** When their current emote arrived. */
  eAt: number;
}

export type RoomNote = '' | 'roomTwoHosts' | 'teamWin' | 'teamWin0' | 'teamMiss' | 'roomVrCap';

/** VR pays the team goal at most this many times a player and day (whole UTC days, as the places count them). */
export const TEAM_DAILY = 5;

/** Where a player keeps today's team payouts: the day and how many (saved with the player). */
export interface TeamPay {
  day: number;
  n: number;
}

/**
 * May the team goal pay today? The day is the places' day (it never goes back: `maxDay` is the
 * latest day this player has seen), so turning the clock back cannot reset the count.
 */
export function teamPayLeft(pay: TeamPay, fun: { maxDay: number }, today: number): boolean {
  fun.maxDay = Math.max(fun.maxDay, today);
  if (pay.day !== fun.maxDay) {
    pay.day = fun.maxDay;
    pay.n = 0;
  }
  return pay.n < TEAM_DAILY;
}

/** Counts one team payout today (after teamPayLeft said yes). */
export function teamPaid(pay: TeamPay): void {
  pay.n++;
}

/** A row of the room list: you or another member, with what the panel shows. */
export interface RoomRow {
  me: boolean;
  n: number;
  look: RoomMsg['l'];
  st: RoomStateName;
  s: number;
  host: boolean;
  g: number;
  /** The emote showing now (0 for none). */
  e: number;
  /** 1, 2 or 3 for a medal in this game, 0 for none. */
  medal: number;
}

export class Room {
  readonly members = new Map<string, Member>();
  hostPk: string;
  twoHosts = false;
  g = 0;
  st: RoomStateName = 'lobby';
  c = 0;
  s = 0;
  m = 0;
  t = 0;
  e = 0;
  ec = 0;
  eAt = 0;
  lastSend = 0;
  dirty = false;
  paidG = -1;
  note: RoomNote = '';
  /** The song of the game being played (set when it starts): the team goal and the score limits use it, not the host's next choice. */
  playedC = 0;
  /** May this player earn from this room's games (the song is open to them)? Set by the game; off, the room plays for fun only. */
  pays: (c: number) => boolean = () => true;

  constructor(readonly code: string, readonly host: boolean, readonly mine: string) {
    this.hostPk = host ? mine : '';
  }

  /** This member's own state, as it is sent. */
  state(): RoomState {
    // While dancing and after, the song that was danced, so the score is always valid for the song in
    // the same message (peers, 2D included, refuse a score above the song's best). The host's next
    // choice is announced from the lobby, and with the start of the next game (its c), never beside
    // an old score. 2D sends its next choice with the old score; VR never does.
    return { h: this.host ? 1 : 0, g: this.g, st: this.st, c: this.st === 'lobby' ? this.c : this.playedC, s: this.s, m: this.m, t: this.t, e: this.e, ec: this.ec };
  }

  /**
   * Whether a decoded message is worth checking its signature for: not our own, not a new member
   * of a full room, not older than what we have from that key. Cheap, so a flood is mostly
   * dropped here before any signature is checked.
   */
  wants(o: RoomMsg): boolean {
    if (o.pk === this.mine) return false;
    const cur = this.members.get(o.pk);
    if (!cur) return this.members.size < ROOM_MAX;
    return o.at >= cur.o.at;
  }

  /**
   * Takes a message whose signature has been checked. Returns 'start' when this guest should start
   * the song now: the host started game g, this member is not dancing already, and `viewing` (the
   * room page is open, no battle runs and the game is not paused or hidden).
   */
  apply(o: RoomMsg, now: number, viewing: boolean): 'start' | null {
    if (o.pk === this.mine) return null;
    const cur = this.members.get(o.pk) ?? null;
    if (!cur && this.members.size >= ROOM_MAX) return null;
    if (cur && cur.o.at > o.at) return null;
    let eAt = cur ? cur.eAt : 0;
    if (o.e && (!cur || cur.o.ec !== o.ec)) eAt = now;
    this.members.set(o.pk, { o, seen: now, eAt });
    if (o.h === 1 && o.pk !== this.hostPk) {
      if (!this.hostPk) this.hostPk = o.pk;
      else {
        this.twoHosts = true;
        this.note = 'roomTwoHosts';
        return null;
      }
    }
    if (!this.host && !this.twoHosts && o.pk === this.hostPk && o.h === 1) {
      if (this.st !== 'play') {
        this.c = o.c;
        this.m = o.m;
        this.t = o.t;
      }
      // Never while this member's own song is under way: a guest dancing game 1 is not moved to game 2.
      if (o.st === 'play' && o.g > this.g && o.g <= this.g + 50 && viewing && this.st !== 'play') {
        this.g = o.g;
        this.c = o.c;
        this.m = o.m;
        this.t = o.t;
        return 'start';
      }
    }
    return null;
  }

  /** The song starts for this member (the 2D roomPlay): state play, score 0, sent at once. */
  play(): void {
    this.st = 'play';
    this.playedC = this.c;
    this.s = 0;
    if (this.note !== 'roomTwoHosts') this.note = '';
    this.dirty = true;
    this.lastSend = 0;
  }

  /** The song could not start here (no room to dance): back to the lobby. */
  cancelPlay(): void {
    this.st = 'lobby';
    this.dirty = true;
  }

  /** The song ended with this score (the 2D endBattle for a room). */
  finish(score: number): void {
    this.st = 'done';
    this.s = Math.max(0, Math.min(maxScore(CHARTS[this.playedC]!), Math.floor(score)));
    this.dirty = true;
    this.lastSend = 0;
  }

  /** The score while dancing, sent with the next change. */
  setScore(score: number): void {
    const s = Math.max(0, Math.min(maxScore(CHARTS[this.playedC]!), Math.floor(score)));
    if (s !== this.s) {
      this.s = s;
      this.dirty = true;
    }
  }

  /**
   * Once a frame (cheap): forgets members gone quiet, decides whether to send now, and pays the
   * team goal once a game when everyone counted has finished.
   */
  tick(now: number): { send: boolean; teamCoins: boolean } {
    for (const [k, m] of this.members) if (now - m.seen > MEMBER_GONE_MS) this.members.delete(k);
    let teamCoins = false;
    if (this.t && this.st === 'done' && this.paidG !== this.g && this.note !== 'roomTwoHosts') {
      const tm = this.team();
      if (tm.all) {
        this.paidG = this.g;
        // Other players' scores are only what they report, so coins need your own share of the goal as
        // well. VR also needs at least one other player who finished (TEAM_MIN players in all), so a
        // room of one cannot pay itself, and a song the player has not opened pays nothing (2D pays both).
        const earned = tm.n >= TEAM_MIN && this.pays(this.playedC);
        if (tm.total >= tm.target && earned && this.s >= Math.round(TEAM_SHARE * maxScore(CHARTS[this.playedC]!))) {
          teamCoins = true;
          this.note = 'teamWin';
        } else this.note = tm.total >= tm.target && tm.n >= TEAM_MIN ? 'teamWin0' : 'teamMiss';
      }
    }
    const send = now - this.lastSend > RESEND_MS || (this.dirty && now - this.lastSend > CHANGE_MS);
    if (send) {
      this.lastSend = now;
      this.dirty = false;
    }
    return { send, teamCoins };
  }

  /** You and every member, highest score first, with medals for the top three who finished this game. */
  list(now: number, me: { n: number; look: RoomMsg['l'] }): RoomRow[] {
    const rows: RoomRow[] = [{ me: true, n: me.n, look: me.look, st: this.st, s: this.s, host: this.host, g: this.g, e: now - this.eAt < EMOTE_MS ? this.e : 0, medal: 0 }];
    for (const [k, m] of this.members) {
      rows.push({ me: false, n: m.o.n, look: m.o.l, st: m.o.st, s: m.o.s, host: k === this.hostPk, g: m.o.g, e: now - m.eAt < EMOTE_MS ? m.o.e : 0, medal: 0 });
    }
    // A stable order: score, then you first, then the name, so rows do not jump about on a tie.
    rows.sort((a, b) => b.s - a.s || (a.me === b.me ? a.n - b.n : a.me ? -1 : 1));
    let rank = 0;
    for (const r of rows) if (r.st === 'done' && r.g === this.g && rank < 3) r.medal = ++rank;
    return rows;
  }

  /** The team goal: every player in this game who has started, their total, and the target. */
  team(): { total: number; n: number; target: number; all: boolean } {
    let total = 0;
    let n = 0;
    let all = true;
    const add = (g: number, st: RoomStateName, s: number) => {
      if (g !== this.g || st === 'lobby') return;
      n++;
      total += s;
      if (st !== 'done') all = false;
    };
    add(this.g, this.st, this.s);
    for (const m of this.members.values()) add(m.o.g, m.o.st, m.o.s);
    return { total, n, target: n * Math.round(TEAM_SHARE * maxScore(CHARTS[this.playedC]!)), all: all && n > 0 };
  }

  // ---------- what the players press ----------

  /** The host starts the song, or a rematch (the 2D roomAct 0 for the host): the next game number. */
  hostStart(): void {
    if (!this.host || this.st === 'play') return;
    this.g++;
    this.play();
  }

  /** Whether this member may start a song now (the host's button, or following the host). */
  get dancing(): boolean {
    return this.st === 'play';
  }

  /** The host picks the song (the 2D fRoomSong). */
  hostSong(d: 1 | -1): void {
    if (!this.host || this.st === 'play') return;
    this.c = (this.c + d + CHARTS.length) % CHARTS.length;
    this.dirty = true;
  }

  hostTwist(): void {
    if (!this.host || this.st === 'play') return;
    this.m = (this.m + 1) % ROOM_TWISTS;
    this.dirty = true;
  }

  hostTeam(): void {
    if (!this.host || this.st === 'play') return;
    this.t = this.t ? 0 : 1;
    this.dirty = true;
  }

  /** The next preset emote (the 2D roomEmote: 1 to 6 in turn, with a counter so a repeat shows again). */
  emote(now: number): void {
    this.e = (this.e % EMOTES) + 1;
    this.ec = Math.min(100000, this.ec + 1);
    this.eAt = now;
    this.dirty = true;
  }
}
