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
  /** Called when the headset is taken off or a system menu covers the app. */
  onHidden(): void;
}

/**
 * Starts an immersive VR session. Must be called straight from a click handler:
 * requestSession needs the user's gesture.
 */
export async function startVr(renderer: WebGLRenderer, cb: VrCallbacks): Promise<XRSession> {
  if (!navigator.xr) throw new Error('WebXR is not available');
  const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
  session.addEventListener('end', () => cb.onEnd());
  session.addEventListener('visibilitychange', () => {
    if (session.visibilityState !== 'visible') cb.onHidden();
  });
  renderer.xr.setReferenceSpaceType('local-floor');
  // Fixed foveated rendering: sharp in the middle, cheaper at the edges (Quest supports it).
  renderer.xr.setFoveation(1);
  await renderer.xr.setSession(session);
  return session;
}
