import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../../src/audio/audio';

/** A sound device whose clock runs and whose latency estimate keeps changing, as on real hardware. */
function fakeDevice() {
  // Every node method returns another permissive node, so music scheduling can run against it.
  const node = (): unknown => new Proxy(function () { return undefined; }, {
    get: (_t, key) => (key === 'value' ? 0 : node()),
    set: () => true,
    apply: () => node(),
  });
  return {
    state: 'running',
    currentTime: 10,
    outputLatency: 0.02,
    baseLatency: 0.01,
    sampleRate: 100,
    destination: {},
    createGain: node,
    createOscillator: node,
    createBufferSource: node,
    createBiquadFilter: node,
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    resume: () => Promise.resolve(),
  };
}

describe('heard time while paused', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stands still when the device revises its latency or its clock moves on', () => {
    const ac = fakeDevice();
    vi.stubGlobal('window', { AudioContext: function () { return ac; } });
    const audio = new AudioEngine();
    audio.start();
    audio.update();
    expect(audio.usingAudioClock).toBe(true);
    ac.currentTime = 12;
    const before = audio.heardTime();
    expect(before).toBeCloseTo(audio.now() - 0.02, 9);

    audio.pause();
    const paused = audio.heardTime();
    ac.outputLatency = 0.03;
    ac.currentTime = 14;
    expect(audio.heardTime()).toBe(paused);

    audio.resume();
    ac.currentTime = 15;
    // One second of play since the resume, heard with the latency the device reports now.
    expect(audio.heardTime()).toBeCloseTo(paused + 0.02 + 1 - 0.03, 9);
  });
});
