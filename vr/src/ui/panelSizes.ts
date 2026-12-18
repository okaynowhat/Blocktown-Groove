/**
 * Size, resolution and typical viewing distance of every text panel, in one place so the
 * layout tests can check that text is large enough (in degrees) at the distance it is read.
 */
export interface PanelSize {
  widthM: number;
  heightM: number;
  pxPerM: number;
  /** The furthest distance it is normally read from (metres). */
  distanceM: number;
  /**
   * The most it grows with the text size, when less than the largest size (1.4): for a panel fixed
   * to something (the pizza box's lid). Where a world panel is placed, its Placer (placement.ts) may
   * also hold it smaller, for that eye and that spot, so that its text never looks smaller than at
   * 100 percent and it stays clear of walls and characters (test/unit/placementScale.test.ts).
   */
  maxScale?: number;
}

export const PANEL_SIZES = {
  dialog: { widthM: 1.5, heightM: 1.2, pxPerM: 800, distanceM: 1.6 },
  // Read from up to hypot(NEAR_MAX, TALK_SIDE, PANEL_DROP) = 1.91 m (placement.ts).
  sam: { widthM: 1.1, heightM: 0.62, pxPerM: 700, distanceM: 1.95 },
  node: { widthM: 1.3, heightM: 1.4, pxPerM: 800, distanceM: 1.6 },
  wrist: { widthM: 0.24, heightM: 0.2, pxPerM: 2600, distanceM: 0.45 },
  battle: { widthM: 1.5, heightM: 0.8, pxPerM: 700, distanceM: 2.0 },
  toast: { widthM: 1.4, heightM: 0.42, pxPerM: 700, distanceM: 1.7 },
  label: { widthM: 0.9, heightM: 0.18, pxPerM: 500, distanceM: 4 },
  zone: { widthM: 1.0, heightM: 0.4, pxPerM: 500, distanceM: 2.5 },
  // The pizza box's own lid: it keeps its size at every text size.
  lid: { widthM: 0.26, heightM: 0.13, pxPerM: 600, distanceM: 0.5, maxScale: 1 },
  // Read from up to hypot(NEAR_MAX, SHOP_SIDE, PANEL_DROP) = 1.94 m (placement.ts).
  // Tall enough for two rows of tabs and the academy tab's six pieces.
  shop: { widthM: 1.5, heightM: 1.55, pxPerM: 800, distanceM: 1.95 },
  // The Block Academy board: placed 1.6 to 1.9 m from the eye (CLASS_DISTS) and 0.1 m below it, so
  // read from at most hypot(1.9, 0.1) plus a step of the player's: 1.95 m.
  board: { widthM: 1.7, heightM: 1.5, pxPerM: 700, distanceM: 1.95 },
  // A place's panel, placed like the wardrobe (on the open side, up to 1.94 m away).
  place: { widthM: 1.4, heightM: 1.3, pxPerM: 800, distanceM: 1.95 },
  // Captain Coral's district guide, placed like a place's panel beside him (up to 1.95 m away).
  guide: { widthM: 1.8, heightM: 1.95, pxPerM: 700, distanceM: 1.95 },
  // The car's dashboard card (experimental driving): its middle is 0.84 m from the seated eye
  // (DASH_AT), so it is checked as read from 0.9 m.
  dash: { widthM: 0.52, heightM: 0.26, pxPerM: 1800, distanceM: 0.9 },
  // A dance room's scoreboard in a battle (online play): beside the score board, 1.3 m to the left
  // and 2 m ahead of where the battle started (Battle.side), so read from about 2.4 m.
  roomBoard: { widthM: 0.8, heightM: 0.8, pxPerM: 700, distanceM: 2.4 },
  // A caption for a sound (0.9.0): in a battle on the right of the score board, as far as the room
  // board on the left (2.4 m); elsewhere 1.5 m ahead and well below the eye, under any toast.
  caption: { widthM: 1.1, heightM: 0.2, pxPerM: 700, distanceM: 2.4 },
} as const satisfies Record<string, PanelSize>;

/**
 * The board is laid out at 700 px/m but its canvas is this times smaller (893 x 788 pixels), so
 * every page turn uploads about 2.8 MB instead of 5 MB. Its smallest letters are still drawn with
 * more texels than a Quest 2 shows pixels at that size.
 */
export const BOARD_TEX_SCALE = 0.75;

/** How much larger every panel is drawn for each text size (0.9.0): normal, large, extra large. */
export const TEXT_SCALES = [1, 1.2, 1.4] as const;

/** Smallest button a pointer ray held by a child should have to hit: its smaller side, in degrees. */
export const MIN_TARGET_DEG = 3;

/** Angular size in degrees of a length in canvas pixels on a panel seen from its reading distance. */
export function pxDegrees(px: number, size: PanelSize): number {
  return (Math.atan2(px / size.pxPerM, size.distanceM) * 180) / Math.PI;
}

/** Lesson text is held to a higher standard: at least 1.0 degree (there is a lot of it). */
export const LESSON_TEXT_DEG = 1.0;

/** Smallest comfortable text: capital letters at least this many degrees tall (Meta suggests about 1). */
export const MIN_TEXT_DEG = 0.9;

/** Angular height in degrees of capital letters drawn at fontPx on a panel. */
export function capDegrees(fontPx: number, size: PanelSize): number {
  const capM = (fontPx * 0.7) / size.pxPerM;
  return (Math.atan2(capM, size.distanceM) * 180) / Math.PI;
}
