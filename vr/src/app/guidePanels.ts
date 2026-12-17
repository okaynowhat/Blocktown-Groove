/**
 * Captain Coral's district guide, as a pure painter of a view, so the layout check can paint
 * every state in both languages. One card per district, as the 2D drawGuide (play.html lines
 * 1883 to 1905): its little map, name, what it has, how many of its pieces are won, and whether
 * the player is there, can travel there, or can only take a tour until the district before it is
 * won.
 */
import type { StringKey } from '../i18n/strings';
import type { Painter } from '../ui/panel';
import { roundRect } from '../ui/panel';
import { UI } from '../ui/theme';
import { MAP_H, MAP_W, MINI_COLORS, type TileMap } from '../world/map';

type T = (key: StringKey, ...args: (string | number)[]) => string;

export interface GuideCard {
  name: StringKey;
  /** What the district has (VR's own line for Downtown, the 2D g1 and g3, and VR's own g2vr for Frosty Harbour, whose snow gusts are calm drifting snow here). */
  about: StringKey;
  map: TileMap;
  /** Pieces of the district won, out of five. */
  won: number;
  state: 'here' | 'go' | 'locked';
  /** For a locked district: the crown that opens it (the previous district's). */
  lockItem: StringKey | null;
}

export interface GuideView {
  cards: readonly GuideCard[];
  /** Which four cards show: ten districts are three pages, turned with the arrows at the bottom. */
  page: number;
}

/** What each district has, for its card: VR's own line where the 2D one speaks of something VR does differently. */
export const GUIDE_ABOUT: readonly StringKey[] = ['g0vr', 'g1', 'g2vr', 'g3', 'g4vr', 'g5vr', 'g6', 'g7vr', 'g8vr', 'g9vr'];
export const GUIDE_PAGE = 4;

export function guidePages(cards: number): number {
  return Math.ceil(cards / GUIDE_PAGE);
}

const PAD = 40;
const GAP = 30;
const SMALL = 32;
const MINI_PX = 1.5;

export function paintGuide(p: Painter, t: T, v: GuideView): void {
  p.background();
  p.text(t('guideT'), PAD, 24, 52, UI.accent);
  p.button('guide:close', t('close'), p.w - PAD - 240, 14, 240, 88);
  const cw = (p.w - 2 * PAD - GAP) / 2;
  const top = 120;
  const ch = (p.h - top - 150 - GAP) / 2;
  const first = v.page * GUIDE_PAGE;
  v.cards.slice(first, first + GUIDE_PAGE).forEach((c, k) => card(p, t, c, first + k, PAD + (k % 2) * (cw + GAP), top + Math.floor(k / 2) * (ch + GAP), cw, ch));
  const pages = guidePages(v.cards.length);
  const bw = 200;
  p.button('guide:page:prev', '‹', PAD, p.h - 130, bw, 100, 'normal', v.page > 0 ? {} : { disabled: true });
  p.text(t('pageN', v.page + 1, pages), p.w / 2, p.h - 108, 40, UI.soft, 'center', p.w - 2 * PAD - 2 * bw - 40);
  p.button('guide:page:next', '›', p.w - PAD - bw, p.h - 130, bw, 100, 'normal', v.page < pages - 1 ? {} : { disabled: true });
}

function card(p: Painter, t: T, c: GuideCard, i: number, x: number, y: number, w: number, h: number): void {
  const g = p.ctx;
  roundRect(g, x, y, w, h, 20);
  g.fillStyle = c.state === 'here' ? 'rgba(47,191,138,0.22)' : 'rgba(255,255,255,0.07)';
  g.fill();
  p.text(t(c.name), x + 20, y + 14, 40, UI.text);
  // The little map, two 2D minimap pixels a tile: a locked district's is a little dimmer, as in 2D.
  g.globalAlpha = c.state === 'locked' ? 0.75 : 1;
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      g.fillStyle = MINI_COLORS[c.map[ty * MAP_W + tx] ?? 0] ?? '#000000';
      g.fillRect(x + 20 + tx * MINI_PX, y + 70 + ty * MINI_PX, MINI_PX, MINI_PX);
    }
  }
  g.globalAlpha = 1;
  const right = x + 40 + MAP_W * MINI_PX;
  const rw = w - 60 - MAP_W * MINI_PX;
  if (c.state === 'locked') p.text(t('gLock', c.lockItem ? t(c.lockItem) : ''), right, y + 70, SMALL, UI.bad, 'left', rw);
  else p.text(t('gOutfit', c.won), right, y + 70, SMALL, c.won === 5 ? UI.good : UI.accent, 'left', rw);
  p.text(t(c.about), x + 20, y + 84 + MAP_H * MINI_PX, SMALL, UI.soft, 'left', w - 40);
  if (c.state === 'locked') {
    p.button(`guide:go:${i}`, t('gTour'), x + 20, y + h - 100, w - 40, 84);
    return;
  }
  if (c.state === 'here') p.text(t('gHere'), x + w / 2, y + h - 80, 38, UI.good, 'center');
  else p.button(`guide:go:${i}`, t('gGo'), x + 20, y + h - 100, w - 40, 84, 'primary');
}
