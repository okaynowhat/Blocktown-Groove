import { DISTRICTS, districtOpen } from '../game/districts';
import { LB_WAITING, Leaderboard } from '../game/leaderboard';
import { addCoins } from '../game/progress';
import { Room, TEAM_COINS, teamPaid, teamPayLeft } from '../game/room';
import { visitCells } from '../game/visit';
import type { BattleMode } from '../game/progress';
import { DIM_HINTS, type BattleResult, type RoomTwist } from '../game/battle';
import type { StringKey } from '../i18n/strings';
import { RelayClient, SocketGate, type Inbound } from '../net/client';
import { KeyedChecks, type Candidate } from '../net/checks';
import { isSecretKey, newSecretKey, secureRandom } from '../net/crypto';
import {
  CHARTS, buildFilter, decodeBuild, decodeRoom, decodeScore, encodeBuild, encodeRoom, encodeScore, footprint, isCode, newCode, roomFilter, scoreFilter,
  type BuildMsg, type Cell, type Outgoing, type RoomMsg, type ScoreMsg, type Sender,
} from '../net/messages';
import { LIMITS, relaysFor } from '../net/protocol';
import { Signer } from '../net/signer';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import type { BattleFlow } from './battleFlow';
import type { Core, Feature } from './core';
import {
  buildCodePage, keypadPage, leaderboardPage, noticePage, onlinePage, paintRoom, paintNotice, paintRoomBoard, paintVisitAsk, pickPage, presetName, roomPage, searchingPage,
  visitAskPage, type RoomView,
} from './onlinePanels';
import type { Overlays } from './overlays';

/** Signature checks running at once for a room, a leaderboard (a build search: QUERY_KEYS); one per key. */
const ROOM_IN_FLIGHT = 6;
const LB_IN_FLIGHT = 4;
/** Keys whose room messages may wait for a check at once (new keys past this are refused until some are done). */
const ROOM_WAITING = 24;
/** The relays are thought lost when none has been open for this long (milliseconds). */
const LOST_AFTER = 3000;
/** A search for a build code waits this long at most, and this long after the relays have sent what they had. */
const QUERY_MS = 6000;
const QUERY_AFTER_EOSE = 600;
/** A search keeps at most this many different keys (the 2D query: six). */
const QUERY_KEYS = 6;
/** The room page and the room scoreboard are redrawn at most this often (milliseconds). */
const ROOM_PAGE_MS = 1500;
const ROOM_BOARD_MS = 2500;
/** A leaderboard waits this long for its rows before it says there are none (the 2D lbLoad). */
const LB_WAIT_MS = 5000;

/**
 * Online play (0.8.0), the 2D game's online play in VR: dance rooms by code, leaderboards, builds
 * shared and visited by code. Off by default and per player; switched on only after the notice for
 * grown-ups is confirmed, and off again in one press (the menu's Go offline, or the Online page).
 *
 * Everything network goes through `gate` (no socket unless online play is on for the player being
 * played) and `RelayClient` (bounded queues, budgets per relay). Every received event is treated as
 * hostile: its shape, kind, tags, size and every number are checked before anything else, its
 * signature is checked (in a worker) before it changes anything shown, and only preset names and
 * numbers are ever drawn. Network events never move the player, never start anything but the room's
 * own song (and only while its page is open), and never open a panel during a battle.
 */
export class OnlineFeature implements Feature {
  readonly gate: SocketGate;
  private readonly relays: readonly string[];
  private client: RelayClient | null = null;
  private signer: Signer | null = null;
  room: Room | null = null;
  private lb: Leaderboard | null = null;
  private lbSong = 0;
  private lbAt = 0;
  private lbShown = '';
  private entry = '';
  private codeFor: 'join' | 'visit' = 'join';
  private keyNote: StringKey | null = null;
  private query: { code: string; sub: string; cands: Map<string, BuildMsg>; checks: KeyedChecks<BuildMsg>; until: number; eoseAt: number } | null = null;
  private picks: BuildMsg[] = [];
  /** The code the pick list was found with (a 2D build may carry no code of its own). */
  private picksCode = '';
  /** A build found by code, waiting for the player to say Visit or Go back. */
  private asking: { b: BuildMsg; code: string } | null = null;
  /** This player's public key, worked out in the signing worker (the secret key never leaves it). */
  private pk: string | null = null;
  /** The signing worker could not start (a file:// page): online play cannot send from here. */
  private noWorker = false;
  private shared: { code: string; district: number } | null = null;
  /** A short line on the Online or leaderboard page after an action. */
  private note: string | null = null;
  /** The room scoreboard beside the battle's own board (only during a room's song). */
  readonly board = new Panel(PANEL_SIZES.roomBoard.widthM, PANEL_SIZES.roomBoard.heightM, PANEL_SIZES.roomBoard.pxPerM, { texScale: 0.75 });
  private boardKey = '';
  private boardAt = 0;
  private roomKey = '';
  private roomAt = 0;
  private statusShown = '';
  private quietSince = 0;
  private frame = 0;
  /** Events looked at, dropped as malformed and refused for a bad signature (for the test hook). */
  readonly counts = { looked: 0, malformed: 0, badSig: 0, applied: 0, sent: 0, relaysDropped: 0 };
  /** Signature checks waiting and running, for the room and the leaderboard (a search keeps its own). */
  private roomChecks = new KeyedChecks<RoomMsg>(ROOM_WAITING);
  private lbChecks = new KeyedChecks<ScoreMsg>(LB_WAITING);
  /** Each leaderboard and search gets its own subscription id, so a late answer to an earlier one never counts. */
  private lbSub = '';
  private subN = 0;
  /** Shows a visited build: its district, cells, maker's preset name and code (the game does the travel). */
  visitBuild: (district: number, cells: Cell[], maker: number, code: string, fromTwoD: boolean) => void = () => undefined;
  /** Goes back to the player's own district from a visit. */
  goHome: () => void = () => undefined;

  constructor(private readonly core: Core, private readonly overlays: Overlays, private readonly battles: BattleFlow) {
    this.relays = relaysFor(location);
    this.gate = new SocketGate(() => this.allowed(), () => this.relays);
    this.board.visible = false;
    battles.battle.side.add(this.board.mesh);
    const t = (k: StringKey, ...a: (string | number)[]) => core.t(k, ...a);
    const o = overlays.pages;
    o.online = () => onlinePage(t, { on: this.on, status: this.status(), inRoom: !!this.room, visiting: !!core.visit, note: this.note });
    o.onlineNotice = () => noticePage(t);
    o.keypad = () => keypadPage(t, this.codeFor, this.entry, this.keyNote ? t(this.keyNote) : null);
    o.leaderboard = () => leaderboardPage(t, this.lbView());
    o.room = () => roomPage(t, this.roomView());
    o.buildCode = () => buildCodePage(t, this.shared?.code ?? '', t(DISTRICTS[this.shared?.district ?? 0]!.name));
    o.searching = () => searchingPage(t);
    o.pickBuild = () => pickPage(t, this.picks.map((b) => b.n));
    o.visitAsk = () => visitAskPage(t, this.askView());
    overlays.paints.room = (p) => paintRoom(p, t, this.roomView());
    overlays.paints.visitAsk = (p) => paintVisitAsk(p, t, this.askView());
    overlays.paints.onlineNotice = (p) => paintNotice(p, t);
  }

  /** Online play is switched on for the player being played. */
  get on(): boolean {
    return this.core.hasProfile && this.core.profile.settings.online;
  }

  /** The one rule for any network connection: online play is on for this player and play is under way. */
  allowed(): boolean {
    return this.on && this.core.modes.mode !== 'start';
  }

  private get sk(): string | null {
    const sk = this.core.hasProfile ? this.core.profile.sk : null;
    return sk && isSecretKey(sk) ? sk : null;
  }

  private askView() {
    const b = this.asking?.b;
    return { maker: b?.n ?? 0, look: b?.l ?? ([0, 1, 0, 0, 0] as const) };
  }

  /**
   * May a guest's song start from the host's message now: the room page is open, no battle runs,
   * and the game is not paused or hidden (a headset taken off with the room page open starts nothing).
   */
  private viewing(): boolean {
    const c = this.core;
    return c.overlay === 'room' && c.modes.mode === 'play' && !c.hidden();
  }

  private sender(): Sender {
    const p = this.core.profile;
    return { ni: p.ni, look: p.look };
  }

  /** The relays, opened the first time something online is needed (never while online play is off). */
  private ensureClient(): RelayClient | null {
    if (!this.allowed() || !this.sk) return null;
    // A worker that failed once is not started again until the page is loaded again.
    if (this.noWorker) return null;
    if (!this.signer) {
      const s = new Signer();
      this.signer = s;
      this.noWorker = !s.inWorker;
      // The worker failing later: nothing can be signed, so every connection closes and the page says why.
      s.onFail = () => {
        if (this.signer !== s) return;
        this.noWorker = true;
        this.disconnect();
        if (this.core.overlay === 'online') this.overlays.show();
      };
      const sk = this.sk;
      if (s.inWorker) void s.pub(sk).then((pk) => {
        if (this.signer === s) this.pk = pk;
      });
    }
    // Signing happens only in the worker; without one, nothing would be sent, so nothing is opened.
    if (!this.signer.inWorker) {
      this.noWorker = true;
      return null;
    }
    if (!this.client) {
      this.client = new RelayClient(this.relays, this.gate);
      this.client.connect();
      this.quietSince = performance.now();
    }
    return this.client;
  }

  /** Closes every connection at once and forgets everything received. Leaves any room. */
  private disconnect(): void {
    this.client?.close();
    this.client = null;
    // Ending the worker also ends net.js's key cache there: the secret key is kept nowhere but the save.
    this.signer?.dispose();
    this.signer = null;
    this.pk = null;
    this.asking = null;
    this.roomChecks = new KeyedChecks<RoomMsg>(ROOM_WAITING);
    this.lbChecks = new KeyedChecks<ScoreMsg>(LB_WAITING);
    this.lbSub = '';
    this.leaveRoom(false);
    this.lb = null;
    this.query = null;
    this.picks = [];
  }

  /** Online play off for this player: every connection closed now, the room left. */
  private goOffline(): void {
    this.disconnect();
    if (this.core.hasProfile && this.core.profile.settings.online) {
      this.core.profile.settings.online = false;
      this.core.persist();
    }
  }

  // ---------- every frame ----------

  /** Called every frame of play, menus open or not (the relays do not wait for a menu). */
  update(): void {
    this.frame++;
    if (this.client && !this.allowed()) this.disconnect();
    const c = this.client;
    if (!c) return;
    const now = performance.now();
    this.readInbox(c);
    this.runChecks(c);
    const battle = this.battles.battle;
    const inRoomSong = this.room !== null && this.battles.currentMode === 'room' && battle.active;
    // Without a worker, signatures are checked here: one a frame, and only one in eight frames in a battle.
    if (this.signer && !this.signer.inWorker && (!battle.active || this.frame % 8 === 0)) this.signer.pump();
    if (c.openCount() > 0) this.quietSince = now;
    const r = this.room;
    if (r) {
      if (inRoomSong && battle.active && !battle.showingResult) r.setScore(battle.currentScore);
      const tick = r.tick(Date.now());
      if (tick.teamCoins) {
        const p = this.core.profile;
        // At most TEAM_DAILY payouts a player and day (a second device could otherwise farm them).
        if (teamPayLeft(p.teamPay, p.fun, this.core.today())) {
          teamPaid(p.teamPay);
          addCoins(p, TEAM_COINS);
          this.core.audio.sfx('win');
        } else r.note = 'roomVrCap';
        this.core.persist();
      }
      if (tick.send) this.send(encodeRoom(this.sender(), r.code, r.state()));
      if (this.core.overlay === 'room') this.redrawRoom(now);
      this.updateBoard(now, inRoomSong);
    } else this.board.visible = false;
    if (this.query) this.updateQuery(c);
    if (this.lb && this.lb.loading && (c.ended(this.lbSub) || now - this.lbAt > LB_WAIT_MS)) this.lb.loading = false;
    this.redrawPages();
  }

  /** Has no relay been open for a while (the relays dropped)? */
  get lost(): boolean {
    return this.client !== null && performance.now() - this.quietSince > LOST_AFTER;
  }

  /** Looks at the waiting events: a few each frame, within a time budget (a flood waits, then is dropped). */
  private readInbox(c: RelayClient): void {
    const t0 = performance.now();
    for (let n = 0; n < LIMITS.perFrame && performance.now() - t0 < LIMITS.frameBudgetMs; n++) {
      const got = c.take(1)[0];
      if (!got) break;
      this.counts.looked++;
      this.route(got);
    }
  }

  /** Decodes an event and queues its signature check (net/checks.ts: per key, per relay, bounded). */
  private route(got: Inbound): void {
    const { sub, ev } = got;
    if (sub === 'room' && this.room) {
      const room = this.room;
      const o = decodeRoom(ev, room.code);
      if (!o) {
        this.counts.malformed++;
        return;
      }
      if (room.wants(o)) this.roomChecks.offer(o.pk, { item: o, ev, relay: got.relay, same: got.same });
    } else if (sub === this.lbSub && this.lb) {
      const o = decodeScore(ev, CHARTS[this.lbSong]!);
      if (!o) this.counts.malformed++;
      else if (this.lb.wants(o)) this.lbChecks.offer(o.pk, { item: o, ev, relay: got.relay, same: got.same });
    } else if (this.query && sub === this.query.sub) {
      const q = this.query;
      const o = decodeBuild(ev, q.code);
      if (!o) {
        this.counts.malformed++;
        return;
      }
      const cur = q.cands.get(o.pk);
      if ((!cur && q.cands.size >= QUERY_KEYS) || (cur && cur.at >= o.at)) return;
      q.checks.offer(o.pk, { item: o, ev, relay: got.relay, same: got.same });
    }
  }

  /**
   * Starts the next signature checks: a few at a time for each kind (one per key), the room's host
   * and known members before new keys. A bad signature counts against the relay that delivered it.
   */
  private runChecks(c: RelayClient): void {
    const strikes = (r: number) => c.strikes(r);
    const room = this.room;
    if (room) {
      const rank = (k: string) => (k === room.hostPk ? 2 : room.members.has(k) ? 1 : 0);
      for (const cand of this.roomChecks.next(ROOM_IN_FLIGHT - this.roomChecks.inFlight, rank, strikes)) {
        this.check(c, this.roomChecks, cand, () => {
          if (this.room !== room) return;
          this.counts.applied++;
          if (room.apply(cand.item, Date.now(), this.viewing()) === 'start') this.startSong();
        });
      }
    }
    const lb = this.lb;
    if (lb) {
      for (const cand of this.lbChecks.next(LB_IN_FLIGHT - this.lbChecks.inFlight, () => 0, strikes)) {
        this.check(c, this.lbChecks, cand, () => {
          if (this.lb === lb) lb.accept(cand.item);
        });
      }
    }
    const q = this.query;
    if (q) {
      for (const cand of q.checks.next(QUERY_KEYS - q.checks.inFlight, () => 0, strikes)) {
        this.check(c, q.checks, cand, () => {
          if (this.query !== q) return;
          const o = cand.item;
          const now = q.cands.get(o.pk);
          if (!now || o.at > now.at) q.cands.set(o.pk, o);
        });
      }
    }
  }

  /** One signature check (in the worker). A good one runs `then`; a bad one strikes its relay. */
  private check<T>(c: RelayClient, queue: KeyedChecks<T>, cand: Candidate<T>, then: () => void): void {
    const s = this.signer;
    if (!s) return;
    const key = cand.ev.pubkey;
    void s.verify(cand.ev).then((ok) => {
      queue.done(key, cand, ok);
      if (this.client !== c) return;
      if (ok === true) then();
      else if (ok === false) {
        this.counts.badSig++;
        if (c.strike(cand.relay)) {
          this.counts.relaysDropped++;
          for (const q of [this.roomChecks, this.lbChecks, this.query?.checks]) q?.dropRelay(cand.relay);
        }
      }
    });
  }

  /** Signs (in the worker) and sends a message, unless online play went off meanwhile. */
  private send(out: Outgoing): void {
    const c = this.ensureClient();
    const sk = this.sk;
    if (!c || !sk || !this.signer) return;
    void this.signer.sign(sk, { kind: out.kind, tags: out.tags, content: out.content, created_at: Math.floor(Date.now() / 1000) }).then((ev) => {
      if (ev && this.client === c && this.allowed()) {
        c.publish(ev);
        this.counts.sent++;
      }
    });
  }

  // ---------- what the pages show ----------

  private status(): string | null {
    const c = this.client;
    if (!this.on) return null;
    if (this.noWorker) return this.core.t('onVrNoWorker');
    if (!c) return this.core.t('onConnecting');
    const now = Date.now();
    if (now - c.slowAt < 30000) return this.core.t('onSlow');
    if (now - c.refusedAt < 8000) return this.core.t('onRefused');
    const n = c.openCount();
    if (n) return this.core.t('onConn', n, c.relayCount);
    return now - c.startedAt > 10000 ? this.core.t('onNone') : this.core.t('onConnecting');
  }

  private lbView() {
    const r = CHARTS[this.lbSong]!;
    const p = this.core.profile;
    return { song: r.name, best: p.best[r.id], rows: (this.lb?.rows() ?? []).map((o) => ({ n: o.n, s: o.s })), loading: this.lb?.loading ?? true, note: this.note };
  }

  private roomView(): RoomView {
    const r = this.room;
    const p = this.core.profile;
    const t = (k: StringKey, ...a: (string | number)[]) => this.core.t(k, ...a);
    if (!r) return { code: '', host: false, song: '', twist: 0, team: false, started: false, rows: [], note: null };
    const rows = r.list(Date.now(), { n: p.ni, look: [p.look.skin, p.look.hair, p.look.hairc, p.look.shirt, p.look.pants] });
    let note: string | null = r.note ? t(r.note) : null;
    if (!note && r.t) {
      const tm = r.team();
      if (tm.n) note = t('teamBar', tm.total, tm.target);
    }
    if (!note && this.lost) note = t('roomVrLost');
    if (!note && !r.pays(r.c)) note = t('roomVrFun');
    if (!note) note = r.host ? (r.members.size ? null : t('roomAlone')) : t('roomWait');
    return { code: r.code, host: r.host, song: CHARTS[r.c]!.name, twist: r.m, team: r.t === 1, started: r.g > 0, rows, note };
  }

  /** Redraws the room page when what it shows changed, at most every 1.5 s. */
  private redrawRoom(now: number): void {
    if (now - this.roomAt < ROOM_PAGE_MS) return;
    const key = JSON.stringify(this.roomView());
    if (key === this.roomKey) return;
    this.roomKey = key;
    this.roomAt = now;
    this.overlays.show();
  }

  /** The Online and leaderboard pages show the connection and the rows as they arrive. */
  private redrawPages(): void {
    const o = this.core.overlay;
    if (o === 'online') {
      const s = this.status() ?? '';
      if (s !== this.statusShown) {
        this.statusShown = s;
        this.overlays.show();
      }
    } else if (o === 'leaderboard' && this.lb) {
      const key = JSON.stringify(this.lbView());
      if (key !== this.lbShown && performance.now() - this.lbAt > 400) {
        this.lbShown = key;
        this.overlays.show();
      }
    }
  }

  /** The room scoreboard during the room's song: shown from the start, redrawn only on a change, at most every 2.5 s. */
  private updateBoard(now: number, inRoomSong: boolean): void {
    const r = this.room;
    this.board.visible = inRoomSong && !this.battles.battle.showingResult;
    if (!this.board.visible || !r) return;
    const p = this.core.profile;
    const rows = r.list(Date.now(), { n: p.ni, look: [p.look.skin, p.look.hair, p.look.hairc, p.look.shirt, p.look.pants] });
    const tm = r.t ? r.team() : null;
    const view = { rows: rows.map((x) => ({ ...x, e: 0 })), team: tm ? this.core.t('teamBar', tm.total, tm.target) : null, lost: this.lost };
    const key = JSON.stringify(view);
    if (key === this.boardKey || (now - this.boardAt < ROOM_BOARD_MS && this.boardKey !== '')) return;
    this.boardKey = key;
    this.boardAt = now;
    this.board.draw((pt) => paintRoomBoard(pt, (k, ...a) => this.core.t(k, ...a), view));
  }

  // ---------- rooms ----------

  private enterRoom(code: string, host: boolean): void {
    const c = this.ensureClient();
    const sk = this.sk;
    if (!c || !sk) return this.say(this.noWorker ? 'onVrNoWorker' : 'onFirst');
    if (!this.pk) {
      // The public key comes from the worker; ask again once it is known.
      const s = this.signer;
      void s?.pub(sk).then((pk) => {
        if (pk && this.signer === s && !this.room) {
          this.pk = pk;
          this.enterRoom(code, host);
        }
      });
      return;
    }
    if (this.core.tour || !this.core.modes.begin('room')) return this.say('busyNow');
    this.room = new Room(code, host, this.pk);
    const profile = this.core.profile;
    // Only a song this player has opened earns (a node block, the team goal): VR's rule against farming.
    this.room.pays = (song) => profile.done[CHARTS[song]!.id];
    c.unsub('room');
    this.roomChecks = new KeyedChecks<RoomMsg>(ROOM_WAITING);
    c.sub('room', roomFilter(code, Date.now() / 1000));
    this.room.dirty = true;
    this.send(encodeRoom(this.sender(), code, this.room.state()));
    this.room.lastSend = Date.now();
    this.roomKey = '';
    this.page('room');
  }

  /** Leaves the room: no more messages for it, and the room activity ends. */
  private leaveRoom(toPage: boolean): void {
    if (!this.room) return;
    this.room = null;
    this.client?.unsub('room');
    this.board.visible = false;
    if (this.core.modes.activity === 'room') this.core.modes.end();
    if (toPage && this.core.overlay) this.page('online');
  }

  /** The room's song starts here: the menu closes and the battle begins where there is room (C13). */
  /**
   * The room's song starts here: the menu closes and the battle begins where there is room (C13).
   * 'play' is announced only once the battle has started; with no room to dance nothing is sent.
   */
  private startSong(): boolean {
    const r = this.room;
    // Checked before anything in the room changes: never from a battle, and never twice.
    if (!r || this.core.modes.mode !== 'play' || r.st === 'play') return false;
    this.overlays.resume();
    const hints: StringKey[] = r.m === 1 ? ['mod1'] : r.m === 2 ? ['mod2'] : r.m === 3 ? [...DIM_HINTS] : [];
    const twist: RoomTwist = { fast: r.m === 1, mirror: r.m === 2, dim: r.m === 3, hints };
    this.boardKey = '';
    if (!this.battles.start(CHARTS[r.c]!.id, 'room', twist)) {
      this.overlays.open('room');
      return false;
    }
    r.play();
    this.send(encodeRoom(this.sender(), r.code, r.state()));
    r.lastSend = Date.now();
    return true;
  }

  /** A battle ended: in a room, its score is the member's final state, sent at once. A new best goes to the leaderboard. */
  onBattleResult(mode: BattleMode, rivalId: string, r: BattleResult, newBest: boolean): void {
    if (mode === 'room' && this.room) {
      this.room.finish(r.score);
      this.send(encodeRoom(this.sender(), this.room.code, this.room.state()));
      this.room.lastSend = Date.now();
    }
    const rival = CHARTS.find((x) => x.id === rivalId);
    if (newBest && rival && this.allowed()) this.send(encodeScore(this.sender(), rival, this.core.profile.best[rival.id]));
  }

  /** After Continue on a room song's result, the room page opens again (the player pressed it). */
  onBattleClosed(mode: BattleMode): void {
    this.board.visible = false;
    if (mode === 'room' && this.room) this.overlays.open('room');
  }

  /** The goal line while in a room or on a visit. */
  goalLine(): string | null {
    if (this.room) return this.core.t('roomVrGoal', this.room.code);
    if (this.core.visit) return this.core.t('visitVrGoal');
    return null;
  }

  // ---------- leaderboards ----------

  private openLeaderboard(song: number): void {
    const c = this.ensureClient();
    if (!c) return this.say('onFirst');
    this.lbSong = (song + CHARTS.length) % CHARTS.length;
    const r = CHARTS[this.lbSong]!;
    if (this.lbSub) c.unsub(this.lbSub);
    this.lb = new Leaderboard(r.id);
    this.lbChecks = new KeyedChecks<ScoreMsg>(LB_WAITING);
    this.lbAt = performance.now();
    this.lbSub = `lb${++this.subN}`;
    c.sub(this.lbSub, scoreFilter(r));
    this.note = null;
    this.page('leaderboard');
  }

  private sendBest(): void {
    const r = CHARTS[this.lbSong]!;
    const best = this.core.profile.best[r.id];
    if (best < 1) this.note = this.core.t('lbNoBest');
    else {
      this.send(encodeScore(this.sender(), r, best));
      this.note = this.core.t('lbVrSent');
    }
    this.overlays.show();
  }

  // ---------- builds ----------

  private share(): void {
    const c = this.core;
    if (!this.ensureClient()) return this.say('onFirst');
    const cells = c.tour ? [] : c.grid.cells().map(([x, y, z]): Cell => [x, y, z]);
    if (!cells.length) return this.say('buildVrNone');
    // A build the 2D game could not show at all (every block at the map's edge) is not shared.
    if (!footprint(cells).length) return this.say('buildVrEdge');
    const code = newCode(secureRandom);
    if (!code) return this.say('onVrNoKey');
    this.send(encodeBuild(this.sender(), code, c.district.index, cells));
    this.shared = { code, district: c.district.index };
    this.page('buildCode');
  }

  private search(code: string): void {
    const c = this.ensureClient();
    if (!c) return this.say('onFirst');
    if (this.query) c.unsub(this.query.sub);
    const sub = `q${++this.subN}`;
    this.query = { code, sub, cands: new Map(), checks: new KeyedChecks<BuildMsg>(QUERY_KEYS), until: performance.now() + QUERY_MS, eoseAt: 0 };
    c.sub(sub, buildFilter(code), LIMITS.frameChars);
    this.page('searching');
  }

  private updateQuery(c: RelayClient): void {
    const q = this.query;
    if (!q) return;
    const now = performance.now();
    if (!q.eoseAt && c.ended(q.sub)) q.eoseAt = now;
    // Signatures still being checked get a moment longer.
    const settled = q.eoseAt && now - q.eoseAt > QUERY_AFTER_EOSE && q.checks.busy === 0;
    if (!settled && now < q.until) return;
    this.query = null;
    c.unsub(q.sub);
    if (this.core.overlay !== 'searching') return;
    const found = [...q.cands.values()].sort((a, b) => a.at - b.at);
    if (!found.length) this.say('notFound');
    else if (found.length === 1) this.ask(found[0]!, q.code);
    else {
      this.picks = found.slice(0, 4);
      this.picksCode = q.code;
      this.page('pickBuild');
    }
  }

  /** Asks first, always: who shared it, and to go back if unsure (M5). */
  private ask(b: BuildMsg, code: string): void {
    this.asking = { b, code };
    this.page('visitAsk');
  }

  /** Visits a build, look only: its district must be open to this player (as in 2D). */
  private visit(b: BuildMsg, code: string): void {
    const c = this.core;
    if (!districtOpen(c.profile.done, b.d)) {
      this.note = c.t('needDistrict', c.t(DISTRICTS[b.d]!.name));
      this.page('online');
      return;
    }
    if (c.modes.activity !== 'none') return this.say('busyNow');
    this.overlays.resume();
    this.visitBuild(b.d, visitCells(b), b.n, code, b.vb === null);
  }

  /** Turns the open menu to an online page, or opens the menu at it. */
  private page(o: 'online' | 'onlineNotice' | 'keypad' | 'leaderboard' | 'room' | 'buildCode' | 'searching' | 'pickBuild' | 'visitAsk'): void {
    if (this.core.overlay) this.overlays.switchTo(o);
    else this.overlays.open(o);
  }

  /** A short line on the Online page (or a toast, if no menu page is open). */
  private say(k: StringKey): void {
    this.note = this.core.t(k);
    if (this.core.overlay) this.overlays.switchTo('online');
    else this.core.toast(this.note, 3);
  }

  // ---------- buttons ----------

  action(id: string): boolean {
    const c = this.core;
    if (id === 'menu:online' || id === 'on:back') {
      this.note = null;
      this.ensureClient();
      if (this.query && id === 'on:back') {
        this.client?.unsub(this.query.sub);
        this.query = null;
      }
      this.page('online');
      return true;
    }
    if (id === 'menu:offline' || id === 'on:off') {
      this.goOffline();
      this.note = c.t('onVrOffDone');
      if (id === 'menu:offline') c.toast(c.t('onVrOffDone'), 3);
      this.overlays.show();
      return true;
    }
    if (id === 'on:on') {
      if (this.on) return true;
      if (typeof WebSocket === 'undefined') return this.sayTrue('onNoWs');
      if (!secureRandom(1)) return this.sayTrue('onVrNoKey');
      this.page('onlineNotice');
      return true;
    }
    if (id === 'on:yes') {
      const p = c.profile;
      if (!this.sk) p.sk = newSecretKey();
      if (!p.sk) return this.sayTrue('onVrNoKey');
      p.settings.online = true;
      c.persist();
      this.note = null;
      this.ensureClient();
      this.page('online');
      return true;
    }
    if (id === 'on:no') {
      this.page('online');
      return true;
    }
    if (id === 'visit:no') {
      this.asking = null;
      this.page('online');
      return true;
    }
    if (id === 'visit:yes') {
      const a = this.asking;
      this.asking = null;
      if (a) this.visit(a.b, a.code);
      return true;
    }
    if (id === 'on:leave') {
      if (c.visit) {
        this.overlays.resume();
        this.goHome();
      }
      return true;
    }
    if (!id.startsWith('on:') && !id.startsWith('key:') && !id.startsWith('lb:') && !id.startsWith('room:') && !id.startsWith('pick:')) return false;
    if (!this.allowed()) return this.sayTrue('onFirst');
    if (id === 'on:roomNew') {
      const code = newCode(secureRandom);
      if (code) this.enterRoom(code, true);
    } else if (id === 'on:roomJoin' || id === 'on:visit') {
      this.codeFor = id === 'on:roomJoin' ? 'join' : 'visit';
      this.entry = '';
      this.keyNote = null;
      this.page('keypad');
    } else if (id === 'on:room') {
      if (this.room) this.page('room');
    } else if (id === 'on:lb') this.openLeaderboard(this.firstSong());
    else if (id === 'on:share') this.share();
    else if (id.startsWith('key:')) this.keypad(id.slice(4));
    else if (id === 'lb:song:-1' || id === 'lb:song:1') this.openLeaderboard(this.lbSong + (id.endsWith('-1') ? -1 : 1));
    else if (id === 'lb:send') this.sendBest();
    else if (id.startsWith('pick:')) {
      const b = this.picks[Number(id.slice(5))];
      if (b) this.ask(b, this.picksCode);
    } else if (id.startsWith('room:')) this.roomAction(id.slice(5));
    else return false;
    return true;
  }

  private sayTrue(k: StringKey): boolean {
    // (A button that needs online play, pressed while it is off: nothing is sent, nothing opens.)
    this.say(k);
    return true;
  }

  /** The leaderboard opens on the first song of the district the player is in. */
  private firstSong(): number {
    const first = this.core.district.rivals[0];
    return Math.max(0, CHARTS.findIndex((r) => r.id === first?.id));
  }

  private keypad(k: string): void {
    if (/^[0-9]$/.test(k)) {
      if (this.entry.length < 5) this.entry += k;
      this.keyNote = null;
    } else if (k === 'del') this.entry = this.entry.slice(0, -1);
    else if (k === 'ok') {
      if (!isCode(this.entry)) this.keyNote = 'codeShort';
      else if (this.codeFor === 'join') return this.enterRoom(this.entry, false);
      else return this.search(this.entry);
    }
    this.overlays.show();
  }

  private roomAction(a: string): void {
    const r = this.room;
    if (!r) return;
    const now = Date.now();
    if (a === 'leave') return this.leaveRoom(true);
    if (a === 'start') {
      // The host counts the game up and starts (the 2D roomAct 0); guests follow game numbers above theirs.
      if (!r.host || r.st === 'play' || this.core.modes.mode !== 'play') return;
      r.g++;
      // No room to dance: the game number goes back, and nothing was sent.
      if (!this.startSong()) r.g--;
      return;
    }
    if (a === 'song:-1') r.hostSong(-1);
    else if (a === 'song:1') r.hostSong(1);
    else if (a === 'twist') r.hostTwist();
    else if (a === 'team') r.hostTeam();
    else if (a === 'emote') r.emote(now);
    this.roomKey = '';
    this.roomAt = 0;
    this.overlays.show();
  }

  // ---------- the feature's life ----------

  refresh(): void {
    this.boardKey = '';
    this.roomKey = '';
  }

  /** Play ends or another player is chosen: every connection closes at once. */
  reset(): void {
    this.disconnect();
    this.note = null;
    this.shared = null;
    this.board.visible = false;
  }

  /** For the local test hook: the signing worker fails as if it had crashed. */
  breakWorker(): void {
    this.signer?.failForTest();
  }

  /** For the test hook: what online play is doing now. */
  snapshot(): Record<string, unknown> {
    const c = this.client;
    const r = this.room;
    const p = this.core.hasProfile ? this.core.profile : null;
    return {
      on: this.on, allowed: this.allowed(), hasKey: !!p?.sk, noWorker: this.noWorker, status: this.status(), distrusted: c?.distrustedCount ?? 0, connected: c?.openCount() ?? 0, relays: this.relays, opened: this.gate.opened,
      sockets: c?.liveSockets() ?? 0, waiting: c?.waiting ?? 0, dropped: c?.dropped ?? 0, received: c?.received ?? 0, lost: this.lost,
      signer: this.signer ? { inWorker: this.signer.inWorker, pending: this.signer.pending, verified: this.signer.verified, signed: this.signer.signed } : null,
      counts: { ...this.counts },
      room: r ? {
        code: r.code, host: r.host, st: r.st, g: r.g, c: r.c, s: r.s, m: r.m, t: r.t, e: r.e, note: r.note, twoHosts: r.twoHosts, members: r.members.size,
        rows: r.list(Date.now(), { n: p?.ni ?? 0, look: [0, 0, 0, 0, 0] }).map((x) => ({ name: presetName(x.n), st: x.st, s: x.s, host: x.host, me: x.me, medal: x.medal, e: x.e, g: x.g })),
      } : null,
      board: this.board.visible,
      lb: this.lb ? { song: CHARTS[this.lbSong]!.id, loading: this.lb.loading, rows: this.lb.rows().map((o) => ({ name: presetName(o.n), s: o.s })), size: this.lb.size } : null,
      searching: !!this.query, picks: this.picks.length, shared: this.shared?.code ?? null, note: this.note,
      visit: this.core.visit,
    };
  }
}
