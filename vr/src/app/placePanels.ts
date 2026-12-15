/**
 * The place panels, as pure painters of a view, so the layout check can paint every state in both
 * languages. One panel shows the place the player is visiting; its buttons are big enough for a
 * ray held by a child (at least 3 degrees at the reading distance) and its text at least 0.9.
 */
import type { StringKey } from '../i18n/strings';
import type { PlaceId, PlaceMsg } from '../game/places';
import type { Painter } from '../ui/panel';
import { roundRect } from '../ui/panel';
import { UI } from '../ui/theme';

type T = (key: StringKey, ...args: (string | number)[]) => string;

/** The 2D word colours (WCOL, play.html line 2238); each word also has its own picture. */
export const WORD_COLORS = ['#ffd43b', '#cfd3dc', '#b06cff', '#51cf66', '#4dabf7', '#ff8fab', '#f7931a', '#e4572e'] as const;
const WORD_KEYS: readonly StringKey[] = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'];

/** Copycat Cody's three tricks (codyM0 to codyM2 in play.html). */
const CODY_LINES: readonly StringKey[] = ['codyM0', 'codyM1', 'codyM2'];

const PAD = 50;
const BODY = 40;
const BTN_H = 104;
const GAP = 20;

export type HutView = { kind: 'hut'; target: number; left: number; pay: number; roll: number; hit: boolean; xr: boolean };
export type ChestView =
  | { kind: 'chest'; mode: 'bury'; canPay: boolean }
  | { kind: 'chest'; mode: 'show'; words: readonly number[] }
  | { kind: 'chest'; mode: 'dig'; entry: readonly number[] }
  | { kind: 'chest'; mode: 'sure' };
export type VaultView = { kind: 'vault'; mine: boolean; node: boolean; carrying: boolean; opened: boolean };
export type KioskView = { kind: 'kiosk'; lane: number; refund: number; wait: number };
export type BoardView = { kind: 'board'; real: readonly number[]; notes: readonly (readonly number[])[] };
export type CodyView = { kind: 'cody'; offer: number; answered: boolean };
export type PlaceView = HutView | ChestView | VaultView | KioskView | BoardView | CodyView;

export const PLACE_TITLES: Record<PlaceId, StringKey> = {
  hut: 'spHut', chest: 'spChest', vault: 'spVault', kiosk: 'spKiosk', board: 'spBoard', cody: 'spCody',
};

/** The whole panel: title, the last message, then the place's own part. */
export function paintPlace(p: Painter, t: T, id: PlaceId, v: PlaceView, msg: PlaceMsg | null): void {
  p.background();
  let y = p.text(t(PLACE_TITLES[id]), p.w / 2, 22, 56, UI.accent, 'center') + 6;
  if (msg) y = p.text(t(msg.key as StringKey, ...msg.args), p.w / 2, y, BODY, msg.ok ? UI.good : UI.bad, 'center', p.w - 2 * PAD) + 8;
  if (v.kind === 'hut') paintHut(p, t, v, y);
  else if (v.kind === 'chest') paintChest(p, t, v, y);
  else if (v.kind === 'vault') paintVault(p, t, v, y);
  else if (v.kind === 'kiosk') paintKiosk(p, t, v, y);
  else if (v.kind === 'board') paintBoard(p, t, v, y, msg !== null);
  else paintCody(p, t, v, y);
}

function lines(p: Painter, list: readonly string[], y: number): number {
  for (const l of list) y = p.text(l, p.w / 2, y, BODY, UI.text, 'center', p.w - 2 * PAD) + 6;
  return y;
}

/** Buttons in rows of two (or one wide one), from the bottom of the panel up. */
function buttonRows(p: Painter, rows: readonly (readonly { id: string; label: string; primary?: boolean; disabled?: boolean }[])[]): void {
  let y = p.h - PAD - BTN_H;
  for (let r = rows.length - 1; r >= 0; r--) {
    const row = rows[r] ?? [];
    const w = (p.w - 2 * PAD - GAP * (row.length - 1)) / row.length;
    row.forEach((b, i) => p.button(b.id, b.label, PAD + i * (w + GAP), y, w, BTN_H, b.primary ? 'primary' : 'normal', b.disabled ? { disabled: true } : {}));
    y -= BTN_H + GAP;
  }
}

const close = (t: T) => ({ id: 'place:close', label: t('close') });

// ---------- the hut ----------

function paintHut(p: Painter, t: T, v: HutView, y: number): void {
  y = lines(p, [t('hutP', v.target), t('hutLeft', v.left, v.pay)], y);
  // The target as a bar out of 100, and the last roll as a mark on it.
  p.bar(PAD, y + 14, p.w - 2 * PAD, 34, v.target / 100, UI.good, v.roll > 0 ? v.roll / 100 : -1);
  y += 70;
  if (v.roll > 0) p.text(t('hutRolled', v.roll), p.w / 2, y, 64, v.hit ? UI.good : UI.bad, 'center');
  else if (v.xr) p.text(t('hutTouch'), p.w / 2, y, BODY, UI.soft, 'center', p.w - 2 * PAD);
  buttonRows(p, [[{ id: 'place:hut:roll', label: t('hutRoll'), primary: true, disabled: v.left <= 0 }, close(t)]]);
}

// ---------- the chest ----------

/** A word as a tile: its picture, in its colour, and the word in dark letters. */
export function paintWord(p: Painter, t: T, w: number, x: number, y: number, tw: number, th: number, id: string | null): void {
  const c = p.ctx;
  const color = WORD_COLORS[w] ?? '#ffffff';
  if (id) p.button(id, '', x, y, tw, th, 'normal', { swatch: color });
  else {
    roundRect(c, x, y, tw, th, 18);
    c.fillStyle = color;
    c.fill();
  }
  const s = Math.min(th - 28, 64);
  drawPicture(c, w, x + 14 + s / 2, y + th / 2, s);
  p.text(t(WORD_KEYS[w] ?? 'w0'), x + 28 + s + (tw - 28 - s) / 2, y + th / 2 - 23, 38, '#160a2a', 'center');
}

/** Simple pictures, so a word is never told by its colour alone. */
function drawPicture(c: CanvasRenderingContext2D, w: number, cx: number, cy: number, s: number): void {
  const r = s / 2;
  c.fillStyle = '#160a2a';
  c.strokeStyle = '#160a2a';
  c.lineWidth = Math.max(3, s / 12);
  c.beginPath();
  if (w === 0) {
    // Sun: a disc with rays.
    c.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      c.moveTo(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62);
      c.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    }
    c.stroke();
  } else if (w === 1) {
    // Moon: a crescent.
    c.arc(cx, cy, r * 0.8, Math.PI * 0.3, Math.PI * 1.7);
    c.arc(cx + r * 0.35, cy, r * 0.62, Math.PI * 1.6, Math.PI * 0.4, true);
    c.fill();
  } else if (w === 2) {
    // Star: five points.
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r * 0.95 : r * 0.4;
      if (i === 0) c.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    c.fill();
  } else if (w === 3) {
    // Tree: a triangle on a trunk.
    c.moveTo(cx, cy - r);
    c.lineTo(cx + r * 0.75, cy + r * 0.4);
    c.lineTo(cx - r * 0.75, cy + r * 0.4);
    c.fill();
    c.fillRect(cx - r * 0.15, cy + r * 0.4, r * 0.3, r * 0.55);
  } else if (w === 4) {
    // Fish: a body and a tail.
    c.ellipse(cx - r * 0.15, cy, r * 0.6, r * 0.38, 0, 0, Math.PI * 2);
    c.moveTo(cx + r * 0.4, cy);
    c.lineTo(cx + r * 0.95, cy - r * 0.4);
    c.lineTo(cx + r * 0.95, cy + r * 0.4);
    c.fill();
  } else if (w === 5) {
    // Bird: two wings.
    c.moveTo(cx - r * 0.95, cy - r * 0.1);
    c.quadraticCurveTo(cx - r * 0.45, cy - r * 0.7, cx, cy + r * 0.15);
    c.quadraticCurveTo(cx + r * 0.45, cy - r * 0.7, cx + r * 0.95, cy - r * 0.1);
    c.stroke();
  } else if (w === 6) {
    // Boat: a hull and a sail.
    c.moveTo(cx - r * 0.9, cy + r * 0.3);
    c.lineTo(cx + r * 0.9, cy + r * 0.3);
    c.lineTo(cx + r * 0.55, cy + r * 0.75);
    c.lineTo(cx - r * 0.55, cy + r * 0.75);
    c.fill();
    c.beginPath();
    c.moveTo(cx, cy - r * 0.9);
    c.lineTo(cx + r * 0.6, cy + r * 0.2);
    c.lineTo(cx, cy + r * 0.2);
    c.fill();
  } else {
    // Drum: a short cylinder with sticks.
    c.ellipse(cx, cy - r * 0.25, r * 0.7, r * 0.25, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(cx - r * 0.7, cy - r * 0.25, r * 1.4, r * 0.75);
    c.moveTo(cx - r * 0.2, cy - r * 0.5);
    c.lineTo(cx - r * 0.8, cy - r * 0.95);
    c.moveTo(cx + r * 0.2, cy - r * 0.5);
    c.lineTo(cx + r * 0.8, cy - r * 0.95);
    c.stroke();
  }
}

function paintChest(p: Painter, t: T, v: ChestView, y: number): void {
  const tw = (p.w - 2 * PAD - 3 * GAP) / 4;
  const th = 110;
  if (v.mode === 'bury') {
    lines(p, [t('chestP')], y);
    buttonRows(p, [[{ id: 'place:chest:bury', label: t('chestBury'), primary: true, disabled: !v.canPay }, close(t)]]);
    return;
  }
  if (v.mode === 'show') {
    y = lines(p, [t('chestShow')], y) + 10;
    v.words.forEach((w, i) => paintWord(p, t, w, PAD + i * (tw + GAP), y, tw, th, null));
    buttonRows(p, [[{ id: 'place:chest:noted', label: t('chestNoted'), primary: true }]]);
    return;
  }
  if (v.mode === 'sure') {
    lines(p, [t('chestGone')], y);
    buttonRows(p, [[{ id: 'place:chest:giveSure', label: t('chestGiveSure') }], [{ id: 'place:chest:keep', label: t('cancel'), primary: true }]]);
    return;
  }
  y = lines(p, [t('chestHas')], y) + 6;
  // The four places for the words, filled in order as the player points at tiles.
  for (let i = 0; i < 4; i++) {
    const w = v.entry[i];
    const x = PAD + i * (tw + GAP);
    if (w === undefined) {
      roundRect(p.ctx, x, y, tw, th, 18);
      p.ctx.strokeStyle = UI.soft;
      p.ctx.lineWidth = 4;
      p.ctx.stroke();
      p.text(`${i + 1}`, x + tw / 2, y + th / 2 - 24, 44, UI.soft, 'center');
    } else paintWord(p, t, w, x, y, tw, th, null);
  }
  y += th + 16;
  p.text(t('chestHowVr'), p.w / 2, y, 36, UI.soft, 'center', p.w - 2 * PAD);
  y += 56;
  for (let w = 0; w < 8; w++) {
    paintWord(p, t, w, PAD + (w % 4) * (tw + GAP), y + Math.floor(w / 4) * (th + 14), tw, th, v.entry.length < 4 ? `place:chest:word:${w}` : null);
  }
  buttonRows(p, [
    [{ id: 'place:chest:clear', label: t('chestClear'), disabled: v.entry.length === 0 }, { id: 'place:chest:dig', label: t('chestDig'), primary: true, disabled: v.entry.length < 4 }],
    [{ id: 'place:chest:give', label: t('chestGive') }, close(t)],
  ]);
}

// ---------- the vault ----------

function paintVault(p: Painter, t: T, v: VaultView, y: number): void {
  y = lines(p, [t('vaultP')], y) + 10;
  const locks: readonly [boolean, StringKey][] = [[v.mine, 'vaultK0'], [v.node, 'vaultK2'], [false, 'vaultK1Later']];
  const cw = (p.w - 2 * PAD) / 3;
  locks.forEach(([on, key], i) => {
    const cx = PAD + cw * i + cw / 2;
    const c = p.ctx;
    c.beginPath();
    c.arc(cx, y + 60, 54, 0, Math.PI * 2);
    c.fillStyle = on ? UI.good : 'rgba(255,255,255,0.12)';
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = on ? UI.text : UI.soft;
    c.stroke();
    // A turned lock shows a tick as well as its colour.
    p.text(on ? '✓' : '○', cx, y + 30, 56, on ? '#160a2a' : UI.soft, 'center');
    p.text(t(key), cx, y + 128, 36, on ? UI.text : UI.soft, 'center', cw - 16);
  });
  y += 240;
  if (!v.carrying && !v.node && !v.opened) p.text(t('vaultFetch'), p.w / 2, y, 36, UI.soft, 'center', p.w - 2 * PAD);
  buttonRows(p, [
    [{ id: 'place:vault:mine', label: t('vaultTurnMine'), disabled: v.mine }, { id: 'place:vault:node', label: t('vaultTurnNode'), disabled: !v.carrying || v.node }],
    [{ id: 'place:vault:open', label: t('vaultOpen'), primary: true }, close(t)],
  ]);
}

// ---------- the kiosk ----------

function paintKiosk(p: Painter, t: T, v: KioskView, y: number): void {
  y = lines(p, [v.lane >= 0 ? t('laneHas', v.lane) : t('laneNo')], y) + 10;
  if (v.wait > 0) {
    p.bar(PAD + 80, y + 10, p.w - 2 * PAD - 160, 34, v.wait, UI.bitcoin);
    p.text(t('laneWait'), p.w / 2, y + 60, 38, UI.accent, 'center');
  }
  const busy = v.wait > 0;
  buttonRows(p, [
    [{ id: 'place:kiosk:buy', label: v.lane >= 0 ? t('laneBuyFast') : t('laneBuySlow'), primary: true, disabled: busy }],
    [{ id: 'place:kiosk:lane', label: v.lane >= 0 ? t('laneClose', v.refund) : t('laneOpen'), disabled: busy }],
    [close(t)],
  ]);
}

// ---------- the notice board ----------

/**
 * A stamp: nine squares. A set square is filled and crossed, an empty one only outlined, so the
 * difference is in the shape as well as the colour (C14).
 */
export function paintStamp(c: CanvasRenderingContext2D, bits: readonly number[], x: number, y: number, s: number): void {
  roundRect(c, x - 8, y - 8, s * 3 + 16, s * 3 + 16, 10);
  c.fillStyle = '#f2e6c8';
  c.fill();
  for (let i = 0; i < 9; i++) {
    const sx = x + (i % 3) * s + 3;
    const sy = y + Math.floor(i / 3) * s + 3;
    const w = s - 6;
    if (bits[i]) {
      c.fillStyle = '#8f1d14';
      c.fillRect(sx, sy, w, w);
      c.strokeStyle = '#f2e6c8';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(sx + 6, sy + 6);
      c.lineTo(sx + w - 6, sy + w - 6);
      c.moveTo(sx + w - 6, sy + 6);
      c.lineTo(sx + 6, sy + w - 6);
      c.stroke();
    } else {
      c.strokeStyle = '#8f1d14';
      c.lineWidth = 3;
      c.strokeRect(sx + 2, sy + 2, w - 4, w - 4);
    }
  }
}

function paintBoard(p: Painter, t: T, v: BoardView, y: number, hasMsg: boolean): void {
  // After a pick the message says what happened; before, the line says what to do.
  if (!hasMsg) y = lines(p, [t('boardP')], y);
  y += 8;
  const cw = (p.w - 2 * PAD) / 4;
  const s = 50;
  const all = [v.real, ...v.notes];
  all.forEach((bits, i) => {
    const cx = PAD + cw * i + cw / 2;
    p.text(i === 0 ? t('boardReal') : t('boardN', i), cx, y, 36, i === 0 ? UI.accent : UI.soft, 'center', cw - 10);
    paintStamp(p.ctx, bits, cx - (s * 3) / 2, y + 58, s);
  });
  buttonRows(p, [
    [{ id: 'place:board:pick:0', label: t('boardPick', 1) }],
    [{ id: 'place:board:pick:1', label: t('boardPick', 2) }],
    [{ id: 'place:board:pick:2', label: t('boardPick', 3) }],
    [close(t)],
  ]);
}

// ---------- Copycat Cody ----------

function paintCody(p: Painter, t: T, v: CodyView, y: number): void {
  if (v.answered) {
    buttonRows(p, [[close(t)]]);
    return;
  }
  lines(p, [t(CODY_LINES[v.offer] ?? 'codyM0')], y + 10);
  buttonRows(p, [[{ id: 'place:cody:no', label: t('codyNo'), primary: true }, { id: 'place:cody:yes', label: t('codyYes') }]]);
}
