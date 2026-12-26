import { BEAT } from '../game/chart';
import { PausableClock } from './clock';
import { stepVoices, type SongPattern, type Voice } from '../game/song';
import { DOWNTOWN } from '../game/districts';

const STEP = BEAT / 4;
const BAR = BEAT * 4;
/** Music is scheduled this far ahead, enough to ride out a long frame. */
const LOOKAHEAD = 0.3;

export type Sfx = 'hit' | 'miss' | 'coin' | 'block' | 'win' | 'click';
export type MusicLevel = 'city' | 'battle';

/**
 * Web Audio synth and game clock. City music follows the district. Guest dances use the visiting rival’s district.
 * While the audio clock runs, it is the battle clock too, so arrows stay in time with the beat;
 * if audio never starts (blocked or missing), a pausable performance clock is used instead.
 */
export class AudioEngine {
  private ac: AudioContext | null = null;
  /** The song of the district on show (set when a district is shown). */
  song: SongPattern = DOWNTOWN.song;
  private master: GainNode | null = null;
  /** The volume setting as a share of the full master level (0.9.0): 0.25, 0.5, 0.75 or 1. */
  private volume = 1;
  /** Called for every sound effect played (the captions listen, 0.9.0). */
  onSfx: (kind: Sfx) => void = () => undefined;
  private music: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  /** Game time of step 0 of the music. */
  private musicT0 = 0;
  private nextStep = -1;
  private readonly voices: Voice[] = [];
  private audioClock = false;
  private clockLocked = false;
  private musicLevel: MusicLevel = 'city';
  /** Game time. Pausing it freezes battles, while the audio device keeps running for clicks. */
  private readonly clock = new PausableClock(() => performance.now() / 1000);
  /** The heard time when the game was paused. A real sound device keeps revising its latency, and a paused battle must not move. */
  private pausedHeard: number | null = null;

  /** Must be called from a user gesture (a click or the Enter VR button). */
  start(): void {
    if (this.ac) {
      void this.ac.resume().catch(() => undefined);
      return;
    }
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    try {
      const ac = new Ctx();
      this.ac = ac;
      this.master = ac.createGain();
      this.master.gain.value = 0.3 * this.volume;
      this.master.connect(ac.destination);
      this.music = ac.createGain();
      this.music.gain.value = 0.35;
      this.music.connect(this.master);
      const n = Math.floor(ac.sampleRate * 0.3);
      this.noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      void ac.resume().catch(() => undefined);
      this.nextStep = -1;
    } catch {
      this.ac = null;
    }
  }

  /** While a battle runs, the clock source must not change. */
  lockClock(locked: boolean): void {
    this.clockLocked = locked;
  }

  get usingAudioClock(): boolean {
    return this.audioClock;
  }

  get paused(): boolean {
    return this.clock.paused;
  }

  /** Game time in seconds. Stops while paused. */
  now(): number {
    return this.clock.now();
  }

  /** The game time the player is hearing now (output latency removed), for judging and drawing notes. */
  heardTime(): number {
    if (this.pausedHeard !== null) return this.pausedHeard;
    if (!this.audioClock || !this.ac) return this.now();
    return this.now() - (this.ac.outputLatency || this.ac.baseLatency || 0);
  }

  /** Start of the next bar of music, so a battle begins on the downbeat. */
  nextBarStart(minLead: number): number {
    const now = this.now();
    if (!this.audioClock) return now + minLead;
    const bars = Math.ceil((now + minLead - this.musicT0) / BAR);
    return this.musicT0 + bars * BAR;
  }

  /** Freezes game time and silences the music; sound effects (menu clicks) still play. */
  pause(): void {
    if (!this.clock.paused) {
      const heard = this.heardTime();
      this.clock.pause();
      this.pausedHeard = heard;
    }
    if (this.ac && this.music) this.music.gain.setTargetAtTime(0, this.ac.currentTime, 0.03);
  }

  resume(): void {
    if (this.ac) void this.ac.resume().catch(() => undefined);
    this.pausedHeard = null;
    this.clock.resume();
    this.setMusic(this.musicLevel);
  }

  setMusic(level: MusicLevel): void {
    this.musicLevel = level;
    if (!this.ac || !this.music || this.clock.paused) return;
    this.music.gain.setTargetAtTime(level === 'battle' ? 1 : 0.35, this.ac.currentTime, 0.2);
  }

  /** Called every frame: switches to the audio clock once it runs, and schedules music. */
  update(): void {
    const ac = this.ac;
    if (!ac || ac.state !== 'running') return;
    if (!this.audioClock && !this.clockLocked && ac.currentTime > 0) {
      this.audioClock = true;
      this.clock.setSource(() => ac.currentTime);
    }
    if (!this.audioClock || this.clock.paused) return;
    const now = this.now();
    if (this.nextStep < 0) {
      this.musicT0 = now + 0.1;
      this.nextStep = 0;
    }
    if (this.musicT0 + this.nextStep * STEP < now - 0.1) this.nextStep = Math.ceil((now - this.musicT0) / STEP);
    while (this.musicT0 + this.nextStep * STEP < now + LOOKAHEAD) {
      const t = this.clock.toRaw(this.musicT0 + this.nextStep * STEP);
      for (const v of stepVoices(this.song, this.nextStep, this.voices)) this.play(v, t, this.music);
      this.nextStep++;
    }
  }

  /** Sets the volume (0 to 3, a quarter to all of the full level). */
  setVolume(step: number): void {
    this.volume = (Math.max(0, Math.min(3, step)) + 1) / 4;
    if (this.master && this.ac) this.master.gain.setTargetAtTime(0.3 * this.volume, this.ac.currentTime, 0.05);
  }

  /** The master level now (for the tests). */
  get level(): number {
    return 0.3 * this.volume;
  }

  sfx(kind: Sfx): void {
    this.onSfx(kind);
    const ac = this.ac;
    if (!ac || ac.state !== 'running' || !this.master) return;
    const t = ac.currentTime;
    const m = this.master;
    switch (kind) {
      case 'hit': this.tone('square', 660, 990, t, 0.08, 0.18, m); break;
      case 'miss': this.tone('sawtooth', 160, 90, t, 0.15, 0.2, m); break;
      case 'click': this.tone('triangle', 880, 880, t, 0.05, 0.15, m); break;
      case 'coin':
        this.tone('square', 880, 880, t, 0.07, 0.2, m);
        this.tone('square', 1320, 1320, t + 0.07, 0.12, 0.2, m);
        break;
      case 'block': this.noise(t, 0.06, 0.4, 900, m); break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f, t + i * 0.12, i === 3 ? 0.3 : 0.12, 0.2, m));
        break;
    }
  }

  private play(v: Voice, t: number, dest: AudioNode | null): void {
    if (!dest) return;
    if (v.kind === 'tone') this.tone(v.wave, v.f0, v.f1, t, v.dur, v.vol, dest);
    else this.noise(t, v.dur, v.vol, v.highpass, dest);
  }

  private tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, dest: AudioNode): void {
    const ac = this.ac;
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(t: number, dur: number, vol: number, hp: number, dest: AudioNode): void {
    const ac = this.ac;
    if (!ac || !this.noiseBuf) return;
    const s = ac.createBufferSource();
    const g = ac.createGain();
    const f = ac.createBiquadFilter();
    s.buffer = this.noiseBuf;
    f.type = 'highpass';
    f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(dest);
    s.start(t);
    s.stop(t + dur + 0.02);
  }
}
