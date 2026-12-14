// Runs the panel layout checks in a real browser, with real fonts (see test/unit/panelCheck.ts).
import { checkAllPanels, recordText } from '../unit/panelCheck';

const reports = checkAllPanels((w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('no 2D canvas');
  return recordText(ctx);
});
(window as unknown as { __panelReports: unknown }).__panelReports = reports;
