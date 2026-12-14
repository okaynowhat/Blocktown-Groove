import { describe, expect, it } from 'vitest';
import { ARC_MAX_POINTS, emptyArc, traceArc, type ArcWorld } from '../../src/xr/arc';

const open: ArcWorld = { solidHeight: () => 0, canStand: () => true };
const pts = new Float32Array(ARC_MAX_POINTS * 3);

describe('teleport arc', () => {
  it('lands on open ground in front of the controller', () => {
    const r = traceArc(open, 0, 1.2, 0, 0, 0.5, -Math.sqrt(0.75), 0, pts, emptyArc());
    expect(r.valid).toBe(true);
    expect(r.z).toBeLessThan(-3);
    expect(r.z).toBeGreaterThan(-10);
    expect(Math.abs(r.x)).toBeLessThan(1e-6);
    expect(pts[(r.count - 1) * 3 + 1]).toBe(0);
  });

  it('is invalid where the player may not stand', () => {
    const r = traceArc({ ...open, canStand: () => false }, 0, 1.2, 0, 0, 0, -1, 0, pts, emptyArc());
    expect(r.valid).toBe(false);
    expect(r.count).toBeGreaterThan(1);
  });

  it('stops when it runs into a wall', () => {
    const wall: ArcWorld = { solidHeight: (_x, z) => (z < -2 ? 10 : 0), canStand: () => true };
    const r = traceArc(wall, 0, 1.2, 0, 0, 0.3, -0.95, 0, pts, emptyArc());
    expect(r.valid).toBe(false);
  });

  it('gives up when pointed at the sky long enough', () => {
    const r = traceArc(open, 0, 1, 0, 0, 1, 0, -100, pts, emptyArc());
    expect(r.valid).toBe(false);
    expect(r.count).toBe(ARC_MAX_POINTS);
  });
});
