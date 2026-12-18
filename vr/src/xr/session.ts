import type { WebGLRenderer } from 'three';

export async function vrSupported(): Promise<boolean> {
  if (!navigator.xr) return false;
  try {
    return await navigator.xr.isSessionSupported('immersive-vr');
  } catch {
    return false;
  }
}

export interface VrCallbacks {
  onEnd(): void;
  /**
   * Called when the headset is taken off ('hidden') or a system menu covers the app
   * ('visible-blurred': the app's frames may still show behind it).
   */
  onHidden(state: 'hidden' | 'visible-blurred'): void;
  /** Called when the system recentres the view (the reference space's reset event). */
  onRecentred(): void;
}

/**
 * Starts an immersive VR session. Must be called straight from a click handler:
 * requestSession needs the user's gesture.
 */
export async function startVr(renderer: WebGLRenderer, cb: VrCallbacks): Promise<XRSession> {
  if (!navigator.xr) throw new Error('WebXR is not available');
  // Hand tracking is asked for as optional (0.9.0) so tracked hands can be seen: the game uses them
  // only when the player has switched the experimental setting on (src/xr/controllers.ts, useHands).
  const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  session.addEventListener('end', () => cb.onEnd());
  session.addEventListener('visibilitychange', () => {
    const state = session.visibilityState;
    if (state !== 'visible') cb.onHidden(state === 'visible-blurred' ? 'visible-blurred' : 'hidden');
  });
  renderer.xr.setReferenceSpaceType('local-floor');
  // Fixed foveated rendering: sharp in the middle, cheaper at the edges (Quest supports it).
  renderer.xr.setFoveation(1);
  await renderer.xr.setSession(session);
  renderer.xr.getReferenceSpace()?.addEventListener('reset', () => cb.onRecentred());
  return session;
}
