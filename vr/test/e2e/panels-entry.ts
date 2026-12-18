// Runs the panel layout checks in a real browser, with real fonts (see test/unit/panelCheck.ts), at
// every text size (0.9.0: a panel grows as a whole with its text).
import { checkAllPanels, recordText } from '../unit/panelCheck';
import { TEXT_SCALES } from '../../src/ui/panelSizes';

const make = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('no 2D canvas');
  return recordText(ctx);
};
const reports = TEXT_SCALES.flatMap((s) => checkAllPanels(make, s));
(window as unknown as { __panelReports: unknown }).__panelReports = reports;
