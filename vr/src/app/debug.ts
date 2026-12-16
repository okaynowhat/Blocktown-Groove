import type { WebGLRenderer } from 'three';

/** Frame time, draw calls and triangles, smoothed so the readout is steady. */
export class FrameStats {
  frameMs = 0;
  cpuMs = 0;
  calls = 0;
  triangles = 0;
  frames = 0;
  private last = -1;

  begin(now: number): void {
    if (this.last >= 0) this.frameMs += (now - this.last - this.frameMs) * 0.05;
    this.last = now;
  }

  end(renderer: WebGLRenderer, started: number): void {
    this.cpuMs += (performance.now() - started - this.cpuMs) * 0.05;
    this.calls = renderer.info.render.calls;
    this.triangles = renderer.info.render.triangles;
    this.frames++;
  }

  text(): string {
    const fps = this.frameMs > 0 ? 1000 / this.frameMs : 0;
    return `frame ${this.frameMs.toFixed(1)} ms (${fps.toFixed(0)} fps)\ncpu ${this.cpuMs.toFixed(1)} ms\ncalls ${this.calls}\ntris ${this.triangles}`;
  }
}

/** The test hook is only exposed with ?debug=1, or when served from this machine or a file. */
export function debugAllowed(loc: Location): boolean {
  if (new URLSearchParams(loc.search).get('debug') === '1') return true;
  return debugLocal(loc);
}

/** Served from this machine or a file: the test hook may also change the game (0.6.0). */
export function debugLocal(loc: Location): boolean {
  if (loc.protocol === 'file:') return true;
  return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(loc.hostname);
}

export function debugShownAtStart(loc: Location): boolean {
  return new URLSearchParams(loc.search).get('debug') === '1';
}
