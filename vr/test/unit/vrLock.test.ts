/**
 * 0.6.0 ships driving for a computer screen only (VR_DRIVING false): in a headset the driving row and
 * page say so, so nobody hunts for the feature. On a computer they are as before.
 */
import { describe, expect, it } from 'vitest';
import { VR_DRIVING } from '../../src/game/drive';
import { overlayDialog, type DialogContext } from '../../src/app/dialogs';
import { defaultSettings } from '../../src/save/schema';

function ctx(xr: boolean): DialogContext {
  return { t: (k) => k, settings: { ...defaultSettings(), drive: true }, lang: 'en', xr, breakMinutes: 20, inBattle: false };
}

describe('driving is locked in the headset (0.6.0)', () => {
  it('the constant is false in this release', () => {
    expect(VR_DRIVING).toBe(false);
  });

  it('in a headset the driving page carries the note, and the settings row says computer only', () => {
    // Only the note: no driving instructions that cannot be followed in the headset (review 6, L4e).
    expect(overlayDialog('driving', ctx(true)).lines).toEqual(['carVrLocked']);
    const rows = overlayDialog('settings', ctx(true)).rows.map((r) => r.label);
    expect(rows).toContain('driveSettingVr');
    expect(rows).not.toContain('driveSetting');
  });

  it('on a computer screen nothing changes', () => {
    expect(overlayDialog('driving', ctx(false)).lines).not.toContain('carVrLocked');
    expect(overlayDialog('settings', ctx(false)).rows.map((r) => r.label)).toContain('driveSetting');
  });
});
