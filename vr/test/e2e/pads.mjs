/**
 * Dance with real IWER inputs. A short setTimeout can move to a pad and back between
 * successive XR frames on software GL. Keep each pose until the game has judged it.
 * Lead the beat by at most 170 ms (inside the normal 180 ms window), based on the
 * last rendered frame interval. Do not write notes, dispatch game actions or retime audio.
 */
export function playPads(page, input = 'controller') {
  return page.evaluate((input) => {
    const pads = window.__btg.padsInRig();
    const fingers = input === 'fingers';
    const devices = fingers ? window.__iwer.hands : window.__iwer.controllers;
    const hands = fingers || input === 'both' ? [devices.right, devices.left] : [devices.right];
    if (input === 'oneHand') window.__iwer.controllers.left.position.set(-0.35, 0.7, 0.05);
    const move = (i, pad) => {
      const target = pad ? [pad.x, pad.y, pad.z + (fingers ? 0.03 : 0.05)] : [i ? -0.35 : 0.35, 0.7, 0.05];
      if (fingers) hands[i].setPin({ anchor: 'index-tip', target });
      else hands[i].position.set(...target);
    };
    const held = hands.map((_, i) => { move(i, null); return -1; });
    let lastFrame = -1;
    let lastTime = performance.now();
    const tick = () => {
      const s = window.__btg.snapshot();
      if (!s.battle || s.battleResult) {
        hands.forEach((_, i) => move(i, null));
        return;
      }
      setTimeout(tick, 10);
      if (s.frames === lastFrame || s.overlay) return;
      lastFrame = s.frames;
      const now = performance.now();
      const lead = Math.min(0.17, Math.max(0.03, (now - lastTime) / 1000));
      lastTime = now;
      const { time, notes } = window.__btg.battleNotes();
      const first = notes.findIndex(n => n.state === 0 && n.t >= time - 0.18 && n.t <= time + lead);
      for (let i = 0; i < hands.length; i++) {
        // Only a second input can play the second half of a simultaneous pair.
        // The one-handed test leaves the game's pair judgement entirely to one touch.
        const index = first >= 0 && notes[first + i]?.t === notes[first].t ? first + i : -1;
        if (held[i] === index) continue;
        if (held[i] >= 0 && index >= 0 && notes[held[i]].lane === notes[index].lane) {
          move(i, null); // release before a repeated note on the same pad
          held[i] = -1;
        } else {
          move(i, index < 0 ? null : pads[notes[index].lane]);
          held[i] = index;
        }
      }
    };
    tick();
  }, input);
}
