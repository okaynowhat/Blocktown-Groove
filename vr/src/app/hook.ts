import { VR_DRIVING } from '../game/drive';
import { boxBlocked } from '../world/walk';
import { BODY_RADIUS } from './player';
import { Vector3 } from 'three';
import { RIVALS } from '../game/rivals';
import { nameOf } from '../save/profiles';
import { tileCenter } from '../world/map';
import type { Overlay } from './dialogs';
import { panelSeen } from './placement';
import type { Game } from './game';
import { BREAK_MINUTES } from './overlays';
import { Panel } from '../ui/panel';
import { SKY_RADIUS } from '../world/sky';

/**
 * The automated-test hook (window.__btg), exposed only with ?debug=1, on localhost or on file
 * pages. With ?debug=1 on any other host it only reads (readHook); everything that changes the
 * game, even a counter that reading clears, is there only on this machine or a file page (localHook).
 */
export function buildHook(g: Game, local: boolean): Record<string, unknown> {
  return { ...readHook(g), ...(local ? localHook(g) : {}) };
}

/** Everything that changes the game (or a counter), for this machine or a file page only. */
function localHook(g: Game): Record<string, unknown> {
  const c = g.core;
  return {
    /** Visible meshes by name (each is a draw call, two in a headset), for checking the budgets. */
    drawList: () => {
      const out: Record<string, number> = {};
      c.scene.traverseVisible((o) => {
        if ((o as { isMesh?: boolean }).isMesh) out[o.name || o.type] = (out[o.name || o.type] ?? 0) + 1;
      });
      return out;
    },
    /** Makes every battle refuse to start (as if there were no room to dance anywhere), or allows them again. */
    refuseBattles: (on: boolean) => {
      g.refuseBattles = on;
    },
    /** Shows a caption (as a sound would), to check where it goes and that it stays put. */
    caption: (key: 'capWin' | 'capMiss' | 'capCoin' | 'capBlock' | 'capStart') => g.captions.show(key),
    /** Watches for slow frames (the lower-detail hint), which is off on this machine by default. */
    speedHint: (on: boolean) => {
      g.speedHint = on;
      g.slowHinted = false;
    },
    /** Online play: the signing worker fails, as if it had crashed. */
    breakWorker: () => g.online.breakWorker(),
    /** Runs an action as a button or key would (for checking what is refused while driving). */
    act: (id: string) => g.action(id),
    /** Makes the break reminder due now (it opens when play allows). */
    breakDue: (overdue = 0) => {
      g.overlays.playSeconds = BREAK_MINUTES * 60 + overdue;
    },
    /** Moves the driven car (standing still): for checking where a car may be left. */
    placeCar: (x: number, z: number, yaw: number) => g.cars.placeCar(x, z, yaw),
    /** Drops a block cell (the ground row) this many metres in front of the driven car, as another tab's block would appear. */
    blockAhead: (m: number) => {
      const car = g.cars.car;
      if (!car) return;
      const x = Math.floor(car.x - Math.sin(car.yaw) * m);
      const z = Math.floor(car.z - Math.cos(car.yaw) * m);
      for (let dx = -1; dx <= 1; dx++) c.grid.add(x + dx, 0, z);
    },
    /** Sets how long this session has been driving (seconds). */
    driveFor: (s: number) => g.cars.setDriveSeconds(s),
    /** Steps the game by this many seconds a frame (null: real time), as a headset at that frame rate would. */
    fixedStep: (dt: number | null) => {
      g.fixedDt = dt === null ? null : Math.min(0.1, Math.max(0.001, dt));
    },
    /** Makes every frame's update fail (the fade and the dark queue must still run). */
    failSteps: (on: boolean) => {
      g.failSteps = on;
    },
    /** Starts the headset session now, whatever is going on (a session that starts during desktop play). */
    enterVr: () => g.enterVr(),
    /** Makes placing the VR player at a new spawn fail (the respawn must still give the fade back). */
    failSpawn: (on: boolean) => {
      g.failSpawn = on;
    },
    /** Shortens an event's time left (to test a lost run without waiting). */
    huntSeconds: (s: number) => g.hunt.setSecondsLeft(s),
    /** The darkest the fade has been since the last call; calling clears it. */
    darkPeak: () => c.comfort.takePeak(),
    warp: (tx: number, ty: number, faceTx: number, faceTy: number) => {
      const p = tileCenter(tx, ty);
      const f = tileCenter(faceTx, faceTy);
      const yaw = Math.atan2(-(f.x - p.x), -(f.z - p.z));
      if (c.xr) {
        c.player.turnAroundHead(yaw - c.player.headYaw());
        c.player.placeHeadAt(p.x, p.z);
      } else {
        c.player.rig.position.set(p.x, 0, p.z);
        c.player.yaw = yaw;
        c.player.pitch = 0;
      }
    },
    /**
     * Stands 2.2 m from a character of the district on show, on free ground, facing them (VR and
     * desktop), so a test can talk to anyone without knowing the map. Returns false if they are not here.
     */
    goNear: (key: string) => {
      const who = g.cast.characters.find((x) => x.key === key);
      if (!who) return false;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const x = who.home.x + Math.sin(a) * 2.2;
        const z = who.home.z + Math.cos(a) * 2.2;
        if (boxBlocked(c.blocked, x, z, BODY_RADIUS)) continue;
        const yaw = Math.atan2(-(who.home.x - x), -(who.home.z - z));
        if (c.xr) {
          c.player.turnAroundHead(yaw - c.player.headYaw());
          c.player.placeHeadAt(x, z);
        } else {
          c.player.rig.position.set(x, 0, z);
          c.player.yaw = yaw;
          c.player.pitch = -0.1;
        }
        return true;
      }
      return false;
    },
    /** Moves the player to a point in metres (desktop and VR), keeping the facing. */
    warpTo: (x: number, z: number) => {
      if (c.xr) c.player.placeHeadAt(x, z);
      else c.player.rig.position.set(x, 0, z);
    },
    /** Shortens a running delivery's time (to test a late pizza without waiting). */
    deliverySeconds: (s: number) => g.delivery.setSecondsLeft(s),
    /** Sets the day the places count with (2D day numbers), as if the clock had moved. */
    setDay: (d: number) => {
      c.dayOverride = d;
      g.places.refresh();
      g.node.redraw();
      g.cast.refresh();
    },
    /** Opens a menu page directly (for screenshots of every page). */
    open: (o: Overlay) => g.overlays.open(o),
    /** The car's highest speed and largest speed changes (m/s²) since the last call, frame by frame. */
    driveSeen: () => {
      const s = { ...g.cars.seen };
      Object.assign(g.cars.seen, { top: 0, up: 0, down: 0 });
      return s;
    },
    /** Head jumps seen in a lit VR view since the last call (C3: every jump must be in the dark). */
    litJumps: () => {
      const n = g.litJumps;
      g.litJumps = 0;
      return n;
    },
    look: (yaw: number, pitch: number) => {
      c.player.yaw = yaw;
      c.player.pitch = pitch;
    },
  };
}

/** What the game shows and holds, read only (also with ?debug=1 on a host). */
function readHook(g: Game): Record<string, unknown> {
  const c = g.core;
  const battle = g.battles.battle;
  return {
    /** Online play: whether it is on, the connections, the room, the leaderboard and a visit (never the key). */
    online: () => g.online.snapshot(),
    /** Accessibility, lower detail and hand tracking (0.9.0): what the settings changed in the world. */
    access: () => {
      const hand = (h: 'left' | 'right') => {
        const x = c.controllers.hands[h];
        return { isHand: x.isHand, pinch: x.pinch.state.down, palmUp: x.palmUp, connected: c.controllers.connected(h) };
      };
      const fog = c.scene.fog as { far?: number } | null;
      return {
        settingsPage: g.overlays.settingsPage, textScale: Panel.scale, volume: c.audio.level,
        caption: g.captions.panel.visible ? g.captions.last : null, captionInBattle: g.captions.panel.mesh.parent === g.battles.battle.sideRight,
        captionDesktop: document.querySelector('.hud-caption:not([hidden])')?.textContent ?? null,
        floatingWrist: g.huds.floating, wristVisible: g.huds.wrist.visible, wristOn: ((w) => w === c.controllers.hands.left.grip ? 'left' : w === c.controllers.hands.right.grip ? 'right' : w === c.scene ? 'world' : null)(g.huds.wrist.mesh.parent),
        usingHands: c.controllers.usingHands, handsSeen: c.controllers.handsSeen, left: hand('left'), right: hand('right'),
        carry: c.hasProfile ? c.carryHand() : null, rigY: c.player.rig.position.y, seatLift: c.player.seatLift,
        fogFar: fog?.far ?? null, figureRange: g.cast.figureRange, labelRange: g.cast.labelRange,
        drift: g.drift.mesh.visible, frameScale: g.frameScale, slowHinted: g.slowHinted,
        track: g.battles.battle.view.extras(),
        sides: {
          board: g.battles.battle.hud.board.worldBox().w / 2, right: g.battles.battle.sideRight.position.x, left: -g.battles.battle.side.position.x,
          caption: g.captions.panel.worldBox().w / 2, room: g.online.board.worldBox().w / 2,
        },
        floatShown: g.huds.floatShown, toastText: g.huds.toastText, toasts: g.huds.toasts,
        academyBoard: g.academy.open ? { y: g.academy.board.mesh.position.y, h: g.academy.board.worldBox().h, scale: g.academy.board.mesh.scale.x } : null, handBreak: c.handBreak, carried: g.delivery.carriedAt(),
        handDots: c.controllers.dots.visible, leftTracked: c.controllers.hands.left.tracked, rightTracked: c.controllers.hands.right.tracked,
        sky: { r: SKY_RADIUS * g.sky.scale.x, far: c.player.camera.far, visible: g.sky.visible, clouds: g.sky.getObjectByName('clouds')?.visible ?? false, stars: g.sky.getObjectByName('stars')?.visible ?? false },
      };
    },
    snapshot: () => {
      const p = c.hasProfile ? c.profile : null;
      return {
        mode: c.modes.mode, activity: c.modes.activity, overlay: c.overlay, xr: c.xr, frames: c.stats.frames,
        district: c.district.id, tour: c.tour, savedDistrict: p ? p.d : null, guide: g.travel.open, sailing: g.travel.sailing.visible, sailings: g.travel.sailings,
        sailingAt: g.travel.sailing.visible ? g.travel.sailing.mesh.getWorldPosition(new Vector3()).toArray() : null,
        drive: {
          on: p ? p.settings.drive : false, phase: g.cars.phase, offer: g.cars.offer.visible, cockpit: g.cars.cockpit.visible,
          car: g.cars.car ? { ...g.cars.car } : null, parked: g.cars.list().filter((x) => x.standing).length, vignette: g.cars.vignette,
          line: g.cars.dashLine, gate: g.cars.gate, dashFor: g.cars.dashFor, posture: p ? p.settings.posture : null, toast: g.huds.toastPanel.visible, vrDriving: VR_DRIVING, note: g.cars.lockedNote,
        },
        hunt: g.hunt.state, nodeHere: g.node.here, nodeCarried: g.node.carrying, crownSeen: p ? { ...p.crownSeen } : null,
        placedBy: p ? Object.fromEntries(Object.entries(p.placed).map(([k, v]) => [k, v.length])) : null,
        head: { x: c.head.x, y: c.head.y, z: c.head.z }, yaw: c.player.headYaw(),
        slot: c.save.cur, name: p ? nameOf(p.ni) : null, look: p ? { ...p.look } : null, lang: c.save.lang, coins: p?.coins ?? 0, blocks: p?.blocks ?? 0, placed: c.grid.count,
        wins: p ? RIVALS.filter((r) => p.done[r.id]).length : 0, done: p ? { ...p.done } : null, best: p ? { ...p.best } : null,
        items: p ? { ...p.items } : null, owned: p ? { ...p.owned } : null, wear: p ? { ...p.wear } : null,
        cap: p?.items.cap ?? false, node: p ? { ...p.node } : null, nodeFlaw: g.node.flaw, nodeMsg: g.node.message,
        nodePanel: g.node.panel.visible, talk: g.cast.near?.key ?? null, samPanel: g.cast.near?.key === 'r1',
        battle: battle.active, battleResult: battle.showingResult, rival: g.battles.current?.id ?? null,
        aiming: g.locomotion.aimHand, audioClock: c.audio.usingAudioClock,
        controllers: { left: c.controllers.connected('left'), right: c.controllers.connected('right') },
        teleporting: g.teleporting, pointerLocked: c.desktop.locked,
        darkness: c.comfort.darkness, vignette: c.comfort.vignetteStrength, driftClock: g.drift.clock,
        hover: g.pointer.hoverPanel ? g.pointer.hoveredButton : null, pointerHand: c.xr ? c.pointerHand() : null,
        controllerHint: g.huds.controllerHint.visible, wrist: g.huds.wrist.visible && g.huds.wrist.mesh.parent !== null,
        vrDialog: g.overlays.vrPanel.visible, saveBlocked: c.store.blocked, dirty: g.saving.dirty,
        hudUploads: battle.hudUploads,
        zone: g.zone.running ? { seconds: g.zone.secondsLeft, outside: g.zone.outside, radius: g.zone.radius } : null,
        delivery: g.delivery.running ? { dest: g.delivery.destination, seconds: g.delivery.secondsLeft, inHand: g.delivery.inHand } : null,
        place: g.places.open, placeMsg: g.places.msg ? g.places.msg.key : null, carryingKey: g.places.carryingKey,
        day: p ? g.places.day() : c.today(), fun: p ? JSON.parse(JSON.stringify(p.fun)) : null, chest: c.save.chest ? { c: c.save.chest.c } : null,
        codyHere: g.places.codyIsHere(), dieTumbling: g.places.die.tumbling, placeInfo: g.places.testInfo,
        academy: g.academy.open ? {
          course: g.academy.course, msg: g.academy.msg, note: g.academy.note, table: g.academy.table.visible,
          board: g.academy.boardPose, armed: g.academy.plateArmed, goReady: g.academy.goReady, uploads: g.academy.board.uploads,
          lesson: g.academy.run ? {
            c: g.academy.run.c, i: g.academy.run.i, step: g.academy.run.step, wrong: g.academy.run.wrong, doneNow: g.academy.run.doneNow,
            mini: g.academy.run.spec.mini, r: g.academy.run.spec.r, m: JSON.parse(JSON.stringify(g.academy.run.m)),
          } : null,
        } : null,
        acad: p ? [...p.acad] : null,
        shopOpen: g.shop.isOpen, mirror: [...g.shop.mirror.wearing], confetti: g.story.confetti.running,
        carry: document.querySelector('.hud-carry:not([hidden])')?.textContent ?? null,
      };
    },
    battleNotes: () => ({ time: battle.time(), notes: battle.notes().map((n) => ({ t: n.t, lane: n.lane, state: n.state })) }),
    stats: () => ({ frameMs: c.stats.frameMs, cpuMs: c.stats.cpuMs, calls: c.stats.calls, triangles: c.stats.triangles }),
    /** What the renderer holds on the GPU (for the travel memory test), and how long the last district swap took. */
    memory: () => {
      // The canvas textures in the scene (panels, labels, signs), counted once each, as width x height x 4 bytes.
      const seen = new Set<unknown>();
      let textureBytes = 0;
      c.scene.traverse((o) => {
        const m = (o as { material?: { map?: { image?: { width?: number; height?: number } } | null } }).material;
        const img = m?.map?.image;
        if (!m?.map || seen.has(m.map) || !img?.width || !img.height) return;
        seen.add(m.map);
        textureBytes += img.width * img.height * 4;
      });
      return { ...c.renderer.info.memory, textureBytes, swapMs: g.lastSwapMs, uploadMs: g.lastUploadMs };
    },
    /** Where a world panel is (its centre, world space), so a desktop test can turn to it. */
    panelAt: (panel: Parameters<Game['panelByName']>[0]) => {
      const v = g.panelByName(panel).mesh.getWorldPosition(new Vector3());
      return { x: v.x, y: v.y, z: v.z };
    },
    /** What the nearest character says now (their talk panel's text). */
    talkText: () => {
      const near = g.cast.near;
      return near ? g.story.talk(near).text : null;
    },
    /** Whether the node key can be taken or put back now. */
    keyOffer: () => g.places.keyOffer(),
    /** Pad centres in the VR reference space (what an emulated controller position means). */
    padsInRig: () => battle.padsWorld().map((p) => {
      const v = c.player.rig.worldToLocal(p);
      return { x: v.x, y: v.y, z: v.z };
    }),
    /** Centre of a button on a panel, in the VR reference space, so a test can aim a controller at it. */
    buttonInRig: (panel: Parameters<Game['panelByName']>[0], id: string) => {
      const v = g.panelByName(panel).buttonWorld(id, new Vector3());
      if (!v) return null;
      c.player.rig.worldToLocal(v);
      return { x: v.x, y: v.y, z: v.z };
    },
    /** Where a world panel's button is on the desktop screen (CSS pixels), so a test can click it. */
    buttonOnScreen: (panel: Parameters<Game['panelByName']>[0], id: string) => {
      const v = g.panelByName(panel).buttonWorld(id, new Vector3());
      if (!v) return null;
      v.project(c.player.camera);
      const r = c.renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    /** A world point in the VR reference space (where an emulated headset or controller is placed). */
    toRig: (x: number, y: number, z: number) => {
      const v = c.player.rig.worldToLocal(new Vector3(x, y, z));
      return { x: v.x, y: v.y, z: v.z };
    },
    /** Everyone standing in the district on show: their key and where (metres). */
    people: () => g.cast.characters.map((x) => ({ key: x.key, x: x.home.x, z: x.home.z })),
    /** Where a panel is seen from: distance (m) and how far off straight ahead (degrees). */
    inView: (panel: Parameters<Game['panelByName']>[0]) => {
      const v = g.panelByName(panel).mesh.getWorldPosition(new Vector3());
      const dx = v.x - c.head.x;
      const dz = v.z - c.head.z;
      const yaw = c.player.headYaw();
      let off = Math.atan2(-dx, -dz) - yaw;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      return { dist: Math.hypot(dx, v.y - c.head.y, dz), off: (Math.abs(off) * 180) / Math.PI, visible: g.panelByName(panel).visible };
    },
    /** The chest's words, for testing digging with the right words only (never shown in the game). */
    chestWords: () => (c.save.chest ? [...c.save.chest.w] : null),
    /** The node key's hook in the VR reference space, so a test can reach for it with a controller. */
    keyHookInRig: () => {
      const v = c.player.rig.worldToLocal(g.places.keyHookWorld());
      return { x: v.x, y: v.y, z: v.z };
    },
    /** Whether the open place panel is in plain view: nothing solid under or in front of it. */
    placePanelSeen: () => {
      const m = g.places.panel.mesh;
      return panelSeen(c.head, { x: m.position.x, y: m.position.y, z: m.position.z, yaw: m.rotation.y, pitch: 0 }, g.places.panel.worldBox().w / 2, c.solidAt);
    },
    /** The academy board in plain view from the eye (map solids), and the distance to it. */
    boardSeen: () => {
      const m = g.academy.board.mesh;
      const seen = panelSeen(c.head, { x: m.position.x, y: m.position.y, z: m.position.z, yaw: m.rotation.y, pitch: 0 }, g.academy.board.worldBox().w / 2, c.solidAt);
      return { seen, dist: Math.hypot(m.position.x - c.head.x, m.position.y - c.head.y, m.position.z - c.head.z) };
    },
    /** The academy's GO button in the VR reference space, so a test can press it with a controller. */
    goInRig: () => {
      const v = c.player.rig.worldToLocal(g.academy.table.localToWorld(new Vector3(0, 0.02, 0)));
      return { x: v.x, y: v.y, z: v.z };
    },
    /** The big die in the VR reference space, so a test can touch it with a controller. */
    dieInRig: () => {
      const v = c.player.rig.worldToLocal(g.places.die.mesh.position.clone());
      return { x: v.x, y: v.y, z: v.z };
    },
    /** Every car of the district on show, by its stable id (its 2D index), and whether it stands now. */
    cars: () => g.cars.list(),
    /** Would a block be allowed in this cell (metres as cells)? */
    canPlaceAt: (x: number, y: number, z: number) => g.building.allowed([x, y, z]),
    /** Where the event's dancers stand now. */
    dancers: () => g.zone.dancers,
    /** Is walking blocked at this point (metres)? */
    blockedAt: (x: number, z: number) => c.blocked(x, z),
  };
}
