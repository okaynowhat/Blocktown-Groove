/** Input is drained once per game frame. Wall time alone does not mean a frame ran.
 * Poll the game counter, including in XR where a window animation frame can be suspended. */
export async function nextFrame(page) {
  const frame = await page.evaluate(() => window.__btg.snapshot().frames);
  await page.waitForFunction(n => window.__btg.snapshot().frames > n, frame, { polling: 25, timeout: 10000 });
}

/** Use the desktop mouse, checking both projection and the actual raycast. A stale
 * camera after turning, or a button on an old page, must never receive the click. */
export async function clickPanel(page, panel, id) {
  const p = await page.evaluate(([panel, id]) => window.__btg.buttonOnScreen(panel, id), [panel, id]);
  const { width, height } = page.viewportSize();
  if (!p || p.x < 0 || p.y < 0 || p.x >= width || p.y >= height) throw new Error(`no visible button ${id} on ${panel}`);
  await page.mouse.move(p.x, p.y);
  await page.waitForFunction(key => window.__btg.snapshot().hover === key, id, { timeout: 10000 });
  await page.mouse.click(p.x, p.y);
  await nextFrame(page);
}

/** Send both arrows of a pair together, on the game's audio clock. Keyboard
 * presses are timed directly by the input handler, independent of rendering. */
export function playKeys(page) {
  return page.evaluate(() => {
    const arrows = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];
    let cursor = 0;
    const tick = () => {
      const s = window.__btg.snapshot();
      if (!s.battle || s.battleResult) return;
      const { time, notes } = window.__btg.battleNotes();
      while (cursor < notes.length && notes[cursor].t <= time + 0.001) {
        const note = notes[cursor++];
        if (note.state !== 0 || time - note.t > 0.18) continue;
        const code = arrows[note.lane];
        window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
      }
      if (cursor < notes.length) setTimeout(tick, Math.max(1, (notes[cursor].t - time) * 1000));
    };
    tick();
  });
}
