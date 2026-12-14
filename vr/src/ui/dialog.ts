import type { Painter } from './panel';
import { PANEL_SIZES } from './panelSizes';
import { UI } from './theme';

/** A dialog described once and shown either as a 3D panel (VR) or as HTML (desktop). */
export interface DialogButton {
  id: string;
  label: string;
  primary?: boolean;
}

export interface DialogOption {
  id: string;
  label: string;
  selected: boolean;
  /** A colour shown on the button (the look creator's choices). */
  swatch?: string;
  /** Shown but not pressable (for example a locked song). */
  disabled?: boolean;
}

export interface DialogRow {
  label: string;
  options: DialogOption[];
}

export interface DialogModel {
  title: string;
  lines: string[];
  rows: DialogRow[];
  buttons: DialogButton[];
}

/** The VR dialog panel: 1.5 m by 1.2 m at 800 px per metre, shown 1.6 m away. */
export const DIALOG_PANEL = PANEL_SIZES.dialog;

const PAD = 50;
const LABEL_W = 520;
const LABEL_SIZE = 36;
const ROW_MIN = 92;
const GAP = 14;

/** Lays a dialog out on a panel canvas, centred vertically. */
export function paintDialog(p: Painter, d: DialogModel): void {
  p.background();
  const used = layout(p, d, 0, false);
  layout(p, d, Math.max(0, (p.h - used) / 2), true);
}

/** Draws (or with draw false, only measures) the dialog from y0. Returns the height used. */
function layout(p: Painter, d: DialogModel, y0: number, draw: boolean): number {
  const w = p.w - PAD * 2;
  const text = (s: string, x: number, y: number, size: number, color: string, align: 'left' | 'center', maxW: number, weight?: string) =>
    draw ? p.text(s, x, y, size, color, align, maxW, weight) : p.measure(s, y, size, maxW, weight);
  let y = text(d.title, p.w / 2, y0 + 30, 62, UI.accent, 'center', w) + 10;
  for (const line of d.lines) y = text(line, PAD, y, 38, UI.text, 'left', w, 'normal') + 10;
  for (const row of d.rows) {
    // Each row is as tall as its (possibly wrapped) label, and never shorter than ROW_MIN.
    const labelH = p.measure(row.label, 0, LABEL_SIZE, LABEL_W, 'normal');
    const rowH = Math.max(ROW_MIN, labelH + 24);
    if (draw) {
      p.text(row.label, PAD, y + (rowH - 12 - labelH) / 2, LABEL_SIZE, UI.soft, 'left', LABEL_W, 'normal');
      const n = row.options.length;
      const bx = PAD + LABEL_W + 20;
      const bw = (p.w - PAD - bx - (n - 1) * GAP) / n;
      row.options.forEach((o, i) => p.button(o.id, o.label, bx + i * (bw + GAP), y, bw, rowH - 12, o.selected ? 'selected' : 'normal', optionLook(o)));
    }
    y += rowH;
  }
  const n = d.buttons.length;
  const bh = 100;
  const cols = n > 2 ? 2 : Math.max(1, n);
  const rows = Math.ceil(n / cols);
  const bw = (w - (cols - 1) * 24) / cols;
  const top = y + 20;
  if (draw) {
    d.buttons.forEach((b, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      p.button(b.id, b.label, PAD + c * (bw + 24), top + r * (bh + 18), bw, bh, b.primary ? 'primary' : 'normal');
    });
  }
  return top + rows * (bh + 18) + 20 - y0;
}

function optionLook(o: DialogOption): { swatch?: string; disabled?: boolean } {
  const out: { swatch?: string; disabled?: boolean } = {};
  if (o.swatch) out.swatch = o.swatch;
  if (o.disabled) out.disabled = true;
  return out;
}
