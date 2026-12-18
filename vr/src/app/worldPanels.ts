import type { StringKey } from '../i18n/strings';
import { DISTRICTS, DISTRICT_IDS } from '../game/districts';
import { blockFacts, type Flaw, type NodeState } from '../game/node';
import type { Painter } from '../ui/panel';
import { UI } from '../ui/theme';

type T = (key: StringKey, ...args: (string | number)[]) => string;

/** A character's talk panel: what they say and, when there is something to start, a button. */
export function paintTalk(p: Painter, text: string, button: { id: string; label: string } | null): void {
  p.background();
  p.text(text, p.w / 2, 30, 42, UI.text, 'center', p.w - 60);
  if (button) p.button(button.id, button.label, 60, p.h - 150, p.w - 120, 110, 'primary');
}

/** Beside a parked car (experimental driving): what it is, a line about sitting or the keys, and Drive. */
export function paintCarOffer(p: Painter, title: string, text: string, button: { id: string; label: string } | null): void {
  p.background();
  p.text(title, p.w / 2, 22, 42, UI.bitcoin, 'center', p.w - 60);
  p.text(text, p.w / 2, 82, 34, UI.text, 'center', p.w - 60);
  if (button) p.button(button.id, button.label, 60, p.h - 130, p.w - 120, 104, 'primary');
}

/** The dashboard card while driving: the keys (or a message, in the accent colour) and a big Get out button. */
export function paintDash(p: Painter, text: string, out: string, message: boolean): void {
  p.background();
  p.text(text, 24, 14, 44, message ? UI.accent : UI.text, 'left', p.w - 390);
  p.button('car:exit', out, p.w - 350, 24, 326, p.h - 48, 'primary');
}

export function paintLabel(p: Painter, name: string): void {
  p.background('#1d1830cc', '#00000000');
  p.text(name, p.w / 2, p.h * 0.22, Math.round(p.h * 0.5), UI.text, 'center');
}

export interface NodeView {
  node: NodeState;
  flaw: Flaw | null;
  message: StringKey | null;
  messageOk: boolean;
  /** The node key for the two-key vault: take it, put it back, or nothing. */
  key: 'take' | 'back' | null;
}

/** The node panel: chain height, the waiting block's three facts, and Accept / Reject. */
export function paintNode(p: Painter, t: T, v: NodeView): void {
  p.background();
  const pad = 50;
  const w = p.w - pad * 2;
  p.text(t('myNode'), p.w / 2, 28, 60, UI.bitcoin, 'center');
  let y = p.text(`${t('nodeHeight', v.node.height)}    ${t('nodeWaiting', v.node.pending)}`, p.w / 2, 104, 36, UI.soft, 'center', w) + 12;
  if (v.message) y = p.text(t(v.message), p.w / 2, y, 36, v.messageOk ? UI.good : UI.bad, 'center', w) + 6;
  if (v.flaw === null || v.node.pending <= 0) {
    y = p.text(t('nodeIdle'), p.w / 2, y + 20, 40, UI.text, 'center', w) + 10;
    p.text(t('nodePays'), p.w / 2, y, 32, UI.soft, 'center', w);
    carryButton(p, t, v.key, p.h - 280);
    keyButton(p, t, v.key, p.h - 150);
    return;
  }
  const f = blockFacts(v.node, v.flaw);
  const boxY = y + 6;
  p.ctx.fillStyle = 'rgba(247,147,26,0.16)';
  p.ctx.fillRect(pad, boxY, w, 250);
  p.text(t('nodeBlock', f.number), p.w / 2, boxY + 14, 46, UI.bitcoin, 'center');
  p.text(t('nodeReward', f.reward), p.w / 2, boxY + 80, 40, UI.text, 'center');
  p.text(t('nodeLink', f.linksTo), p.w / 2, boxY + 135, 40, UI.text, 'center');
  p.text(t(f.signed ? 'nodeSigned' : 'nodeUnsigned'), p.w / 2, boxY + 190, 40, UI.text, 'center');
  p.text(t('nodeRule'), p.w / 2, boxY + 268, 30, UI.soft, 'center', w);
  keyButton(p, t, v.key, p.h - 410);
  carryButton(p, t, v.key, p.h - 280);
  const bw = (w - 30) / 2;
  p.button('node:accept', t('accept'), pad, p.h - 150, bw, 110, 'primary');
  p.button('node:reject', t('reject'), pad + bw + 30, p.h - 150, bw, 110);
}

/**
 * Carrying the node to another spot or district (the 2D nodeAct(2), play.html line 2168). Not
 * while its key is away at the vault: the key hangs on the node.
 */
function carryButton(p: Painter, t: T, key: NodeView['key'], y: number): void {
  if (key === 'back') return;
  const pad = 50;
  p.button('node:carry', t('nodeCarryB'), pad, y, p.w - pad * 2, 110);
}

/** The node key's button: always offered while it can be taken or is being carried. */
function keyButton(p: Painter, t: T, key: NodeView['key'], y: number): void {
  if (!key) return;
  const pad = 50;
  p.button(key === 'take' ? 'node:key' : 'node:keyBack', t(key === 'take' ? 'takeKey' : 'keyBack'), pad, y, p.w - pad * 2, 110, key === 'take' ? 'primary' : 'normal');
}

export interface WristView {
  lines: string[];
  goal: string;
  cap: string;
  capOwned: boolean;
  debug: string | null;
  /** With a tracked hand (experimental): what its pinch does to blocks, as the label of its switch. */
  build?: string | null;
}

/** The wrist panel on the non-dominant hand. */
export function paintWrist(p: Painter, t: T, v: WristView): void {
  p.background();
  let y = 20;
  for (const l of v.lines) y = p.text(l, 30, y, 40);
  y = p.text(v.goal, 30, y + 6, 32, UI.accent, 'left', p.w - 60);
  p.ctx.fillStyle = v.capOwned ? '#19d3da' : '#555a6a';
  p.ctx.fillRect(30, y + 10, 34, 22);
  p.ctx.fillRect(46, y + 26, 30, 8);
  y = p.text(v.cap, 90, y + 6, 30, v.capOwned ? UI.good : UI.soft, 'left', p.w - 120);
  if (v.debug) p.text(v.debug, 30, y, 22, UI.soft);
  if (v.build) {
    const half = (p.w - 80) / 2;
    p.button('wrist:menu', t('menu'), 30, p.h - 96, half, 76);
    p.button('wrist:build', v.build, 50 + half, p.h - 96, half, 76);
  } else p.button('wrist:menu', t('menu'), 30, p.h - 96, p.w - 60, 76);
}

/** A caption for a sound (0.9.0): one calm line. */
export function paintCaption(p: Painter, text: string): void {
  p.background();
  p.text(text, p.w / 2, 30, 46, UI.text, 'center', p.w - 40);
}

/** A short message (toasts, "pick up your controllers"). */
export function paintMessage(p: Painter, text: string): void {
  p.background();
  p.text(text, p.w / 2, 26, 42, UI.text, 'center', p.w - 60);
}

export interface ResultView {
  won: boolean;
  rival: string;
  score: number;
  grade: string;
  lines: string[];
}

/** The battle result on the score board, with the Continue button. */
export function paintResult(p: Painter, t: T, r: ResultView): void {
  p.background();
  const titleEnd = p.text(r.won ? t('youWin') : t('rivalWins', r.rival), p.w / 2, 26, r.won ? 76 : 50, r.won ? UI.accent : UI.text, 'center', p.w - 80);
  let y = p.text(`${t('score', r.score)}   ${t('grade', r.grade)}`, p.w / 2, titleEnd + 14, 52, UI.text, 'center') + 10;
  for (const line of r.lines) y = p.text(line, p.w / 2, y, 42, UI.good, 'center', p.w - 80);
  p.button('battle:continue', t('continue'), p.w / 2 - 220, p.h - 120, 440, 96, 'primary');
}

/** DJ Zone's countdown board: the seconds left and a reminder. */
export function paintZoneBoard(p: Painter, seconds: string, line: string, outside: boolean): void {
  p.background();
  p.text(seconds, p.w / 2, 12, 70, UI.accent, 'center');
  p.text(line, p.w / 2, 96, 34, outside ? UI.bad : UI.text, 'center', p.w - 40);
}

/** The pizza box lid: the seconds left, large. */
export function paintPizzaLid(p: Painter, seconds: string): void {
  p.background('#f2e6c8', '#c9a36a');
  p.text(seconds, p.w / 2, 4, 64, '#5b4636', 'center');
}

export interface ShopRow {
  id: string;
  name: string;
  status: string;
  /** The status is good news (worn); otherwise it says how to get the piece. */
  statusOk: boolean;
  label: string;
  enabled: boolean;
}

/** The wardrobe's tabs: one per district (its five pieces), the shop, and the academy's pieces (the 2D wItems tabs). */
export const SHOP_TABS = [...DISTRICT_IDS, 'shop', 'academy'] as const;
export type ShopTab = (typeof SHOP_TABS)[number];
/** Tabs show four at a time (two rows of two, wide enough for every name at full size); the arrows beside them turn the page. */
export const SHOP_TAB_PAGE = 4;
function tabLabel(id: ShopTab): StringKey {
  return id === 'shop' ? 'tabShop' : id === 'academy' ? 'tabAcademy' : DISTRICTS.find((d) => d.id === id)?.name ?? 'tabShop';
}

/** The page of tabs a tab is on. */
export function shopTabPage(tab: ShopTab): number {
  return Math.floor(SHOP_TABS.indexOf(tab) / SHOP_TAB_PAGE);
}

export interface ShopView {
  title: string;
  coins: string;
  tab: ShopTab;
  rows: ShopRow[];
}

/** Stylist Sky's wardrobe: a page of four tabs in two rows with arrows to the next page, up to six pieces each, and Change look / Close. */
export function paintShop(p: Painter, t: T, v: ShopView): void {
  p.background();
  const pad = 50;
  p.text(v.title, p.w / 2, 24, 56, UI.accent, 'center');
  // The coins line, or a short message after a choice (up to two lines).
  p.text(v.coins, p.w / 2, 92, 38, UI.text, 'center', p.w - 80);
  const aw = 110;
  const tw = (p.w - pad * 2 - aw - 20 * 2) / 2;
  const page = shopTabPage(v.tab);
  const pages = Math.ceil(SHOP_TABS.length / SHOP_TAB_PAGE);
  SHOP_TABS.slice(page * SHOP_TAB_PAGE, (page + 1) * SHOP_TAB_PAGE).forEach((id, i) =>
    p.button(`shop:tab:${id}`, t(tabLabel(id)), pad + (i % 2) * (tw + 20), 190 + Math.floor(i / 2) * 100, tw, 90, v.tab === id ? 'selected' : 'normal'));
  p.button('shop:tabs:prev', '‹', p.w - pad - aw, 190, aw, 90, 'normal', page > 0 ? {} : { disabled: true });
  p.button('shop:tabs:next', '›', p.w - pad - aw, 290, aw, 90, 'normal', page < pages - 1 ? {} : { disabled: true });
  let y = 400;
  for (const r of v.rows) {
    p.text(r.name, pad, y + 6, 40);
    if (r.status) p.text(r.status, pad, y + 52, 36, r.statusOk ? UI.good : UI.soft);
    // A locked piece's button is short when a line below the name says how to get it, and wide when the button says it.
    const bw = r.enabled ? 420 : r.status ? 360 : 560;
    p.button(r.id, r.label, p.w - pad - bw, y, bw, 96, 'normal', r.enabled ? {} : { disabled: true });
    y += 112;
  }
  const bw = (p.w - pad * 2 - 30) / 2;
  p.button('shop:look', t('changeLook'), pad, p.h - 136, bw, 100);
  p.button('shop:close', t('close'), pad + bw + 30, p.h - 136, bw, 100, 'primary');
}
