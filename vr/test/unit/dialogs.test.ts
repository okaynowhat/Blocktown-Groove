import { describe, expect, it } from 'vitest';
import { applySettingAction, overlayDialog, type DialogContext } from '../../src/app/dialogs';
import { translate } from '../../src/i18n/i18n';
import { defaultSettings } from '../../src/save/schema';

/** The settings added in 0.9.0, at their defaults (an older save gets these). */
const SETTINGS_09 = { calmBattles: false, calmWorld: false, textSize: 0, contrast: false, captions: false, volume: 3, oneHand: false, seatLift: 45, lowDetail: false, hands: false } as const;

const ctx = (over: Partial<DialogContext> = {}): DialogContext => ({
  t: (k, ...a) => translate('en', k, ...a), settings: defaultSettings(), lang: 'en', xr: false, breakMinutes: 20, inBattle: false, ...over,
});

describe('menu dialogs', () => {
  it('offers Exit VR in VR and Back to the start screen on desktop', () => {
    expect(overlayDialog('menu', ctx({ xr: true })).buttons.map((b) => b.label)).toContain('Exit VR');
    expect(overlayDialog('menu', ctx()).buttons.map((b) => b.label)).toContain('Back to the start screen');
  });

  it('marks the current settings as selected', () => {
    const s = { ...defaultSettings(), move: 'smooth' as const, turn: 45 as const };
    const rows = overlayDialog('settings', ctx({ settings: s })).rows;
    const selected = rows.flatMap((r) => r.options.filter((o) => o.selected).map((o) => o.id));
    expect(selected).toEqual(['set:posture:standing', 'set:move:smooth', 'set:turn:45', 'set:vignette:true', 'set:hand:right']);
  });

  it('explains the pause after an interruption and names the break length', () => {
    expect(overlayDialog('paused', ctx()).lines).toHaveLength(1);
    expect(overlayDialog('break', ctx()).lines[0]).toContain('20 minutes');
  });

  it('does not tell desktop players to take a headset off (L9)', () => {
    expect(overlayDialog('break', ctx({ xr: true })).lines[0]).toContain('headset');
    expect(overlayDialog('break', ctx({ xr: false })).lines[0]).not.toContain('headset');
  });

  it('uses short option labels in VR with the explanation on its own line (H2)', () => {
    const d = overlayDialog('settings', ctx({ xr: true }));
    const labels = d.rows.flatMap((r) => r.options.map((o) => o.label));
    expect(labels).toContain('Teleport');
    expect(labels).toContain('30°');
    expect(d.lines.join(' ')).toContain('most comfortable');
  });

  it('hides sitting or standing during a battle (L1)', () => {
    const d = overlayDialog('settings', ctx({ xr: true, inBattle: true }));
    expect(d.rows.some((r) => r.options.some((o) => o.id.startsWith('set:posture')))).toBe(false);
    expect(d.lines.join(' ')).toContain('after the dance battle');
  });

  it('shows the language page in the current language', () => {
    const d = overlayDialog('language', ctx({ lang: 'et', t: (k, ...a) => translate('et', k, ...a) }));
    expect(d.title).toBe('Keel');
    expect(d.rows[0]?.options.find((o) => o.selected)?.id).toBe('lang:et');
  });
});

describe('applySettingAction', () => {
  it('applies each known setting', () => {
    const s = defaultSettings();
    for (const id of ['set:posture:seated', 'set:move:smooth', 'set:turn:45', 'set:vignette:false', 'set:hand:left', 'set:drive:true']) {
      expect(applySettingAction(id, s)).toBe(true);
    }
    // Online play (0.8.0) is not a settings action: it is switched on only through the notice for grown-ups.
    expect(s).toEqual({ posture: 'seated', move: 'smooth', turn: 45, vignette: false, hand: 'left', drive: true, online: false, ...SETTINGS_09 });
    expect(applySettingAction('set:online:true', s)).toBe(false);
    expect(s.online).toBe(false);
    expect(applySettingAction('set:drive:false', s)).toBe(true);
    expect(s.drive).toBe(false);
    expect(applySettingAction('set:drive:yes', s)).toBe(false);
  });

  it('ignores unknown keys and values', () => {
    const s = defaultSettings();
    expect(applySettingAction('set:turn:90', s)).toBe(false);
    expect(applySettingAction('set:colour:red', s)).toBe(false);
    expect(applySettingAction('set:drive:1', s)).toBe(false);
    expect(applySettingAction('set', s)).toBe(false);
    expect(s).toEqual(defaultSettings());
  });
});
