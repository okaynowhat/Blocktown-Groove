// Scripted Block Academy sessions: all six courses, every lesson in order, every mini-game with
// wrong tries where it has them, one wrong answer per question, and attempts to open locked
// lessons and courses. run2dAcademy() plays them through the 2D code (academy2d in parity2d.mjs);
// the outcomes are stored in the committed fixture, and test/unit/academy.test.ts plays the same
// steps through the VR rules and compares.

/** Random numbers each mini-game is given, in the 2D order (mine guesses, dice rolls). */
const MINE_RANDS = [0.5, 0.3, 0.1, 0.5, 0.05];
const DICE_RANDS = [0.1, 0.5, 0.95, 0.3, 0.7, 0.0];

/** The steps of one mini-game, as 2D actions. */
function miniSteps(kind, scams) {
  const next = { act: 'next' };
  switch (kind) {
    case 'mine':
      return [
        { act: 'next', rand: [MINE_RANDS[0]] }, { act: 'next', rand: [MINE_RANDS[1]] }, { act: 'next', rand: [MINE_RANDS[2]] },
        next, { act: 'next', rand: [MINE_RANDS[3]] }, { act: 'next', rand: [MINE_RANDS[4]] }, next,
      ];
    case 'fee':
      return [{ act: 'fee', arg: 0 }, next, next, { act: 'fee', arg: 2 }, next, next];
    case 'ln':
      return [next, next, next, next, next, next, next, next];
    case 'diff':
      return [{ act: 'diff', arg: 1 }, next, next, { act: 'diff', arg: 0 }, next, next, { act: 'diff', arg: 1 }, next, next];
    case 'hash':
      return [next, next, next, next];
    case 'dice':
      return [...DICE_RANDS.map((r) => ({ act: 'next', rand: [r] })), next];
    case 'halv':
      return [next, next, next, next, next];
    default:
      return scams.flatMap((s, i) => {
        const right = s ? 0 : 1;
        // A wrong pick first on the first message, then the right ones.
        const wrong = i === 0 ? [{ act: 'scam', arg: 1 - right }, next, next] : [];
        return [...wrong, { act: 'scam', arg: right }, next, next];
      });
  }
}

/** Every step of every course, in order. */
export function academySteps(courses, scams) {
  const steps = [];
  courses.forEach((C, c) => {
    // Opening the course's second lesson before the first is done is refused, as is the next course.
    steps.push({ act: 'open', c, i: 1 });
    if (c < courses.length - 1) steps.push({ act: 'open', c: c + 1, i: 0 });
    C.L.forEach((L2, i) => {
      steps.push({ act: 'open', c, i });
      steps.push({ act: 'next' }, { act: 'next' }, { act: 'next' });
      if (L2.mini) steps.push(...miniSteps(L2.mini, scams));
      steps.push({ act: 'opt', arg: (L2.r + 1) % 3 }, { act: 'opt', arg: L2.r }, { act: 'next' });
    });
    // A lesson done before is played again: no second reward.
    steps.push({ act: 'open', c, i: 0 }, { act: 'next' }, { act: 'next' }, { act: 'next' });
    if (C.L[0].mini) steps.push(...miniSteps(C.L[0].mini, scams));
    steps.push({ act: 'opt', arg: C.L[0].r }, { act: 'next' });
  });
  return steps;
}

const KEYS = ['acad', 'acad2', 'acad3', 'acad4', 'acad5', 'acad6'];

/** The part of a 2D lesson the VR lesson must match after a step (the mini-game's own state only). */
function lessonView(les, courses) {
  if (!les) return null;
  const kind = courses[les.c].L[les.i].mini;
  return { c: les.c, i: les.i, step: les.step, wrong: les.wrong, doneNow: les.doneNow, mini: kind ? les[kind] : null };
}

/** Plays the steps through the 2D academy. Returns one outcome per step. */
export function run2dAcademy(sim) {
  const save = { coins: 0, owned: {}, wear: {} };
  sim.scope.save = save;
  sim.acadInit();
  const steps = academySteps(sim.COURSES, sim.SCAMS);
  return steps.map((s) => {
    if (s.act === 'open') {
      sim.setCourse(s.c);
      sim.acadAct(s.i);
    } else {
      sim.random(...(s.rand ?? []));
      if (s.act === 'next') sim.lesNext();
      else if (s.act === 'opt') sim.fOpt(s.arg)();
      else if (s.act === 'fee') sim.fFee(s.arg)();
      else if (s.act === 'scam') sim.fScam(s.arg)();
      else if (s.act === 'diff') sim.fDiff(s.arg)();
      sim.drain();
    }
    const played = sim.sounds();
    return {
      sound: played.length ? played[played.length - 1] : null,
      les: JSON.parse(JSON.stringify(lessonView(sim.les, sim.COURSES))),
      coins: save.coins,
      owned: Object.keys(save.owned).sort(),
      done: KEYS.map((k) => save[k].reduce((m, v, i) => m | (v ? 1 << i : 0), 0)),
    };
  });
}
