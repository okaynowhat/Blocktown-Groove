import { Raycaster, Vector2, Vector3 } from 'three';
import type { Panel } from '../ui/panel';
import { Button } from '../xr/controllers';
import type { Building } from './building';
import type { Core } from './core';

/** The pointer ray reaches panels up to this far (metres). */
export const UI_RAY = 8;

const rayO = new Vector3();
const rayD = new Vector3();
const ndc = new Vector2();
const caster = new Raycaster();
const uiHit = { button: null as string | null };

interface PanelPick {
  panel: Panel | null;
  button: string | null;
  dist: number;
}

/**
 * The pointer: the main controller's ray in VR, the crosshair or the free mouse on desktop.
 * Panels come first; when no panel is under it, it builds.
 */
export class Pointer {
  /** A click waiting for this frame (desktop): place or break. */
  pendingClick: 'place' | 'break' | null = null;
  hoverPanel: Panel | null = null;
  hoveredButton: string | null = null;
  private readonly pick: PanelPick = { panel: null, button: null, dist: 0 };
  private readonly list: Panel[] = [];

  constructor(
    private readonly core: Core,
    private readonly building: Building,
    /** Fills the list of panels the pointer can press now. */
    private readonly collectPanels: (out: Panel[]) => void,
    /** Runs a pressed button's action. */
    private readonly act: (id: string) => void,
    /** Whether building is allowed right now. */
    private readonly canBuild: () => boolean,
  ) {}

  update(): void {
    const c = this.core;
    const ok = this.ray();
    const hand = c.pointerHand();
    const pressed = c.xr ? !!hand && c.controllers.justPressed(hand, Button.Trigger) : this.pendingClick === 'place';
    // A tracked hand (experimental) has one pinch: its wrist panel switches it between placing and breaking.
    const handBreak = c.xr && !!hand && c.controllers.hands[hand].isHand && c.handBreak;
    const select = pressed && !handBreak;
    const breakPress = c.xr ? (!!hand && c.controllers.justPressed(hand, Button.Grip)) || (pressed && handBreak) : this.pendingClick === 'break';
    this.pendingClick = null;
    if (!ok) {
      this.setHover(null, null);
      this.building.meshes.hideTargets();
      c.controllers.showPointer(null, 0);
      return;
    }
    const ui = this.pickPanel();
    if (ui) {
      c.controllers.showPointer(hand, ui.dist);
      this.building.meshes.hideTargets();
      this.setHover(ui.panel, ui.button);
      if (pressed && ui.button) this.act(ui.button);
      return;
    }
    this.setHover(null, null);
    const build = this.canBuild();
    c.controllers.showPointer(build || c.overlay ? hand : null, build ? this.building.aim(rayO, rayD) : UI_RAY);
    if (!build) {
      this.building.meshes.hideTargets();
      return;
    }
    if (select) this.building.place();
    if (breakPress) this.building.break();
  }

  /** Sets the ray from the pointing controller (VR) or the camera (desktop). */
  private ray(): boolean {
    const c = this.core;
    if (c.xr) {
      const h = c.pointerHand();
      if (!h) return false;
      const ray = c.controllers.hands[h].ray;
      rayO.setFromMatrixPosition(ray.matrixWorld);
      rayD.set(0, 0, -1).transformDirection(ray.matrixWorld);
      return true;
    }
    if (c.overlay) return false;
    if (c.desktop.locked) ndc.set(0, 0);
    else ndc.set(c.desktop.mouseX, c.desktop.mouseY);
    c.player.camera.updateMatrixWorld();
    caster.setFromCamera(ndc, c.player.camera);
    rayO.copy(caster.ray.origin);
    rayD.copy(caster.ray.direction);
    return true;
  }

  private pickPanel(): PanelPick | null {
    const best = this.pick;
    best.panel = null;
    this.list.length = 0;
    this.collectPanels(this.list);
    for (const p of this.list) {
      const d = p.raycast(rayO, rayD, uiHit);
      if (d < 0 || d > UI_RAY || (best.panel && d >= best.dist)) continue;
      best.panel = p;
      best.button = uiHit.button;
      best.dist = d;
    }
    return best.panel ? best : null;
  }

  private setHover(panel: Panel | null, button: string | null): void {
    if (this.hoverPanel && this.hoverPanel !== panel) this.hoverPanel.setHover(null);
    this.hoverPanel = panel;
    this.hoveredButton = button;
    panel?.setHover(button);
  }

  /** Clears the hover highlight (when play ends). */
  reset(): void {
    this.setHover(null, null);
    this.pendingClick = null;
  }
}
