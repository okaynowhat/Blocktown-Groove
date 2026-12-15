import { describe, expect, it } from 'vitest';
import { checkAllPanels, recordText, usedKeys, type RecordingContext } from './panelCheck';
import { ACADEMY_EN } from '../../src/i18n/academyStrings';

/**
 * A stand-in for a 2D canvas: text width is estimated from the font size (0.6 em per
 * character, a little wider than typical system fonts, so the check errs on the safe side).
 * The browser end-to-end test runs the same checks with real fonts.
 */
function fakeCtx(): RecordingContext {
  const state = { font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic' };
  const noop = () => undefined;
  const ctx = {
    ...state,
    get font() { return state.font; },
    set font(v: string) { state.font = v; },
    measureText: (s: string) => ({ width: s.length * 0.6 * Number(/(\d+)px/.exec(state.font)?.[1] ?? 10) }),
    fillText: noop, clearRect: noop, fillRect: noop, beginPath: noop, moveTo: noop, arcTo: noop, closePath: noop, fill: noop, stroke: noop,
    arc: noop, lineTo: noop, ellipse: noop, quadraticCurveTo: noop, strokeRect: noop,
    fillStyle: '', strokeStyle: '', lineWidth: 1,
  };
  return recordText(ctx as unknown as CanvasRenderingContext2D);
}

describe('panel layout (H2)', () => {
  const reports = checkAllPanels(() => fakeCtx());

  it('shows every Block Academy string on some page (every lesson part and every mini-game line)', () => {
    expect(Object.keys(ACADEMY_EN).filter((k) => !usedKeys.has(k))).toEqual([]);
  });

  it('checks every panel in both languages', () => {
    expect(reports.length).toBeGreaterThan(60);
  });

  it.each(reports.map((r) => [r.name, r]))('%s: text fits, nothing overlaps, letters are big enough', (_name, r) => {
    expect(r.problems).toEqual([]);
  });
});
