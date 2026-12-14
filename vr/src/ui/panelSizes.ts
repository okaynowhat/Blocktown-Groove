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
}

export const PANEL_SIZES = {
  dialog: { widthM: 1.5, heightM: 1.2, pxPerM: 800, distanceM: 1.6 },
  sam: { widthM: 1.1, heightM: 0.62, pxPerM: 700, distanceM: 1.9 },
  speech: { widthM: 1.1, heightM: 0.42, pxPerM: 700, distanceM: 1.9 },
  node: { widthM: 1.3, heightM: 1.25, pxPerM: 800, distanceM: 1.6 },
  wrist: { widthM: 0.24, heightM: 0.2, pxPerM: 2600, distanceM: 0.45 },
  battle: { widthM: 1.5, heightM: 0.8, pxPerM: 700, distanceM: 2.0 },
  toast: { widthM: 1.4, heightM: 0.42, pxPerM: 700, distanceM: 1.7 },
  label: { widthM: 0.9, heightM: 0.18, pxPerM: 500, distanceM: 4 },
} as const satisfies Record<string, PanelSize>;

/** Smallest comfortable text: capital letters at least this many degrees tall (Meta suggests about 1). */
export const MIN_TEXT_DEG = 0.9;

/** Angular height in degrees of capital letters drawn at fontPx on a panel. */
export function capDegrees(fontPx: number, size: PanelSize): number {
  const capM = (fontPx * 0.7) / size.pxPerM;
  return (Math.atan2(capM, size.distanceM) * 180) / Math.PI;
}
