/** Downtown's groove, pattern data ported from the 2D game. Steps are sixteenth notes. */
export interface SongPattern {
  /** Bass offsets in semitones from the bar's root, -1 for rest. */
  bass: readonly number[];
  /** Root frequency (Hz) for each of the 8 bars. */
  roots: readonly number[];
  kick: readonly number[];
}

export const DOWNTOWN_SONG: SongPattern = {
  bass: [0, -1, -1, 0, -1, -1, 12, -1, 0, -1, 10, 12, -1, -1, 7, -1],
  roots: [82.4, 82.4, 110, 82.4, 82.4, 82.4, 98, 110],
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
};

const CHORD = [4, 4.8, 6] as const;

export type Voice =
  | { kind: 'tone'; wave: OscillatorType; f0: number; f1: number; dur: number; vol: number }
  | { kind: 'noise'; dur: number; vol: number; highpass: number };

/**
 * The sounds to play on one step, written into `out` (cleared first).
 * Mirrors the 2D game's schedStep for a song without a melody line.
 */
export function stepVoices(song: SongPattern, step: number, out: Voice[]): Voice[] {
  out.length = 0;
  const st = step % 16;
  const bar = Math.floor(step / 16) % 8;
  const root = song.roots[bar] ?? 82.4;
  if (song.kick[st]) out.push({ kind: 'tone', wave: 'sine', f0: 150, f1: 45, dur: 0.16, vol: 0.9 });
  if (st === 4 || st === 12) out.push({ kind: 'noise', dur: 0.14, vol: 0.5, highpass: 1500 });
  if (st % 2 === 0) out.push({ kind: 'noise', dur: 0.04, vol: st % 4 === 2 ? 0.22 : 0.08, highpass: 7000 });
  const b = song.bass[st] ?? -1;
  if (b >= 0) {
    const f = root * Math.pow(2, b / 12);
    out.push({ kind: 'tone', wave: 'sawtooth', f0: f, f1: f, dur: 0.14, vol: 0.28 });
  }
  if (st === 3 || st === 10) {
    for (const m of CHORD) {
      out.push({ kind: 'tone', wave: 'triangle', f0: root * m, f1: root * m, dur: 0.1, vol: m === 4 ? 0.12 : 0.1 });
    }
  }
  return out;
}
