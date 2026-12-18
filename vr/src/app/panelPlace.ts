import type { Panel } from '../ui/panel';
import type { Eye, PlaceFn, Placer } from './placement';

/**
 * The one way a world panel is placed (0.9.0 review H1, N1, N2): its Placer fits it at the text
 * size asked for, or a smaller one down to 100 percent where that does not fit, and the panel is
 * drawn at the size found. `upright` keeps it vertical (boards and panels placed in front).
 */
export function placePanel(panel: Panel, placer: Placer, eye: Eye, fn: PlaceFn, upright = false): void {
  const p = placer.place(eye, panel.baseBox, panel.wantedScale, fn);
  panel.setFitScale(placer.scale);
  panel.mesh.position.set(p.x, p.y, p.z);
  panel.mesh.rotation.set(upright ? 0 : p.pitch, p.yaw, 0, 'YXZ');
}
