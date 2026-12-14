/**
 * Paints every text panel in both languages and checks the layout: text stays on the panel,
 * nothing overlaps, button labels fit their buttons, and every letter is big enough in
 * degrees at the distance the panel is read from. Runs with a fake canvas in vitest and with
 * a real canvas (real fonts) in the browser end-to-end test.
 */
import { overlayDialog, type Overlay } from '../../src/app/dialogs';
import { paintMessage, paintNode, paintResult, paintSam, paintSpeech, paintWrist } from '../../src/app/worldPanels';
import { translate } from '../../src/i18n/i18n';
import type { StringKey } from '../../src/i18n/strings';
import { defaultSettings, type Lang } from '../../src/save/schema';
import { paintDialog } from '../../src/ui/dialog';
import { Painter } from '../../src/ui/panel';
import { MIN_TEXT_DEG, PANEL_SIZES, capDegrees, type PanelSize } from '../../src/ui/panelSizes';

export interface TextRec {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  size: number;
}

/** A canvas context that records what text is drawn and where. */
export type RecordingContext = CanvasRenderingContext2D & { texts: TextRec[] };

export interface PanelReport {
  name: string;
  minFontPx: number;
  minDeg: number;
  problems: string[];
}

/** Wraps fillText on a real or fake context so every call is recorded with its box. */
export function recordText(ctx: CanvasRenderingContext2D): RecordingContext {
  const rec = ctx as RecordingContext;
  rec.texts = [];
  const fill = ctx.fillText.bind(ctx);
  rec.fillText = (s: string, x: number, y: number) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 0);
    const w = ctx.measureText(s).width;
    const x0 = ctx.textAlign === 'center' ? x - w / 2 : ctx.textAlign === 'right' ? x - w : x;
    const y0 = ctx.textBaseline === 'middle' ? y - size / 2 : y;
    if (s.trim()) rec.texts.push({ text: s, x0, x1: x0 + w, y0, y1: y0 + size, size });
    fill(s, x, y);
  };
  return rec;
}

function overlap(a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }): boolean {
  return a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;
}

function check(name: string, size: PanelSize, makeCtx: (w: number, h: number) => RecordingContext, paint: (p: Painter) => void): PanelReport {
  const w = Math.round(size.widthM * size.pxPerM);
  const h = Math.round(size.heightM * size.pxPerM);
  const ctx = makeCtx(w, h);
  const p = new Painter(ctx, w, h);
  paint(p);
  const problems: string[] = [];
  const texts = ctx.texts;
  const minFontPx = Math.min(...texts.map((t) => t.size));
  const minDeg = capDegrees(minFontPx, size);
  if (minDeg < MIN_TEXT_DEG) problems.push(`smallest text ${minFontPx}px is ${minDeg.toFixed(2)} degrees`);
  for (const t of texts) {
    if (t.x0 < 0 || t.x1 > w || t.y0 < 0 || t.y1 > h) problems.push(`"${t.text}" runs off the panel`);
  }
  const buttons = p.buttons.map((b) => ({ id: b.id, x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h }));
  for (const b of buttons) if (b.x0 < 0 || b.x1 > w || b.y0 < 0 || b.y1 > h) problems.push(`button ${b.id} runs off the panel`);
  for (let i = 0; i < buttons.length; i++) {
    for (let j = i + 1; j < buttons.length; j++) if (overlap(buttons[i]!, buttons[j]!)) problems.push(`buttons ${buttons[i]!.id} and ${buttons[j]!.id} overlap`);
  }
  for (const t of texts) {
    const home = buttons.find((b) => t.x0 >= b.x0 - 1 && t.x1 <= b.x1 + 1 && t.y0 >= b.y0 - 1 && t.y1 <= b.y1 + 1);
    if (home) {
      if (t.x1 - t.x0 > home.x1 - home.x0 - 10) problems.push(`label "${t.text}" does not fit button ${home.id}`);
      continue;
    }
    const hit = buttons.find((b) => overlap(t, b));
    if (hit) problems.push(`"${t.text}" overlaps button ${hit.id}`);
  }
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      if (overlap(texts[i]!, texts[j]!)) problems.push(`"${texts[i]!.text}" overlaps "${texts[j]!.text}"`);
    }
  }
  return { name, minFontPx, minDeg, problems };
}

/** Every panel, in both languages, in the states that hold the most text. */
export function checkAllPanels(makeCtx: (w: number, h: number) => RecordingContext): PanelReport[] {
  const out: PanelReport[] = [];
  const S = PANEL_SIZES;
  for (const lang of ['en', 'et'] as Lang[]) {
    const t = (k: StringKey, ...a: (string | number)[]) => translate(lang, k, ...a);
    for (const xr of [true, false]) {
      if (!xr) continue;
      for (const o of ['menu', 'settings', 'language', 'break', 'paused'] as Overlay[]) {
        for (const inBattle of [false, true]) {
          const d = overlayDialog(o, { t, settings: defaultSettings(), lang, xr, breakMinutes: 20, inBattle });
          out.push(check(`${lang} dialog ${o}${inBattle ? ' (battle)' : ''}`, S.dialog, makeCtx, (p) => paintDialog(p, d)));
        }
      }
    }
    out.push(check(`${lang} sam`, S.sam, makeCtx, (p) => paintSam(p, t)));
    out.push(check(`${lang} speech dj`, S.speech, makeCtx, (p) => paintSpeech(p, t('djSoon'))));
    out.push(check(`${lang} speech stylist`, S.speech, makeCtx, (p) => paintSpeech(p, t('stylistSoon'))));
    for (const flaw of [null, 0, 1, 2, 3] as const) {
      for (const message of [null, 'nodeOopsGood', 'nodeRej2'] as const) {
        out.push(check(`${lang} node flaw ${flaw} ${message}`, S.node, makeCtx, (p) => paintNode(p, t, {
          node: { height: 123, pending: 12, rejected: 4 }, flaw, message, messageOk: false,
        })));
      }
    }
    out.push(check(`${lang} wrist`, S.wrist, makeCtx, (p) => paintWrist(p, t, {
      lines: [t('coins', 12345), t('blocks', 999), t('chain', 123)], goal: t('goal', t('goalFree')), cap: t('capMissing'), capOwned: false, debug: null,
    })));
    for (const won of [true, false]) {
      out.push(check(`${lang} result ${won}`, S.battle, makeCtx, (p) => paintResult(p, t, {
        won, score: 12345, grade: 'S', lines: won ? [t('gotCap'), `${t('coinsWon', 20)}   ${t('blocksWon', 5)}`, t('blockSent')] : [],
      })));
    }
    for (const k of ['needControllers', 'saveWarnOtherTab', 'saveWarnNewer', 'nodeFestival', 'noRoomToDance', 'noBlocks', 'saveWarnFail'] as const) {
      out.push(check(`${lang} message ${k}`, S.toast, makeCtx, (p) => paintMessage(p, t(k))));
    }
  }
  return out;
}
