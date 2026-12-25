/** Keyboard and mouse for desktop play: pointer-lock mouse look, with a drag-to-look fallback. */

export type DesktopAction = 'place' | 'break' | 'interact' | 'menu' | 'debug' | 'accept' | 'reject';

const DRAG_THRESHOLD = 6;
const LOOK_SPEED = 0.0025;

export class DesktopControls {
  private readonly keys = new Set<string>();
  private readonly actions: DesktopAction[] = [];
  /** A non-repeating steering press. A short tap can begin and end between rendered frames. */
  turnPress = 0;
  private lookDX = 0;
  private lookDY = 0;
  private dragging = false;
  private downX = 0;
  private downY = 0;
  private downButton = -1;
  /** Mouse position in normalised device coordinates, for aiming when the mouse is free. */
  mouseX = 0;
  mouseY = 0;
  enabled = false;
  /** Set once the browser has refused pointer lock: then a click builds and dragging looks. */
  lockRefused = false;

  /** Called straight from the key event, so a dance press is timed when it happens, not at the next frame. */
  onLane: (lane: number) => void = () => {};

  /** Called when the mouse is captured or released. */
  onLockChange: (locked: boolean) => void = () => {};

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.turnPress = 0; });
    canvas.addEventListener('mousedown', (e) => this.mouseDown(e));
    window.addEventListener('mousemove', (e) => this.mouseMove(e));
    window.addEventListener('mouseup', (e) => this.mouseUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => this.onLockChange(this.locked));
    document.addEventListener('pointerlockerror', () => {
      this.lockRefused = true;
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestLock(): void {
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      // Newer browsers return a promise that rejects when lock is refused; the free mouse still works.
      if (r instanceof Promise) r.catch(() => { this.lockRefused = true; });
    } catch {
      this.lockRefused = true;
    }
  }

  releaseLock(): void {
    if (this.locked) document.exitPointerLock();
  }

  /** -1..1 movement input: x strafes right, y moves forward. */
  moveAxes(out: { x: number; y: number }): void {
    const k = this.keys;
    out.x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    out.y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  }

  takeLook(out: { x: number; y: number }): void {
    out.x = this.lookDX * LOOK_SPEED;
    out.y = this.lookDY * LOOK_SPEED;
    this.lookDX = 0;
    this.lookDY = 0;
  }

  takeAction(): DesktopAction | undefined {
    return this.actions.shift();
  }

  clear(): void {
    this.actions.length = 0;
    this.turnPress = 0;
    this.lookDX = this.lookDY = 0;
  }

  private keyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
    this.keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    const lane = LANE_KEYS[e.code];
    if (lane !== undefined) this.onLane(lane);
    if (lane === 0 || lane === 3) this.turnPress = lane === 0 ? 1 : -1;
    const action = ACTION_KEYS[e.code];
    if (action) this.actions.push(action);
  }

  private mouseDown(e: MouseEvent): void {
    if (!this.enabled) return;
    this.downButton = e.button;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.dragging = false;
    this.updateMouse(e);
  }

  private mouseMove(e: MouseEvent): void {
    if (!this.enabled) return;
    this.updateMouse(e);
    if (this.locked) {
      this.lookDX += e.movementX;
      this.lookDY += e.movementY;
      return;
    }
    if (this.downButton !== 0) return;
    if (!this.dragging && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > DRAG_THRESHOLD) this.dragging = true;
    if (this.dragging) {
      this.lookDX += e.movementX;
      this.lookDY += e.movementY;
    }
  }

  private mouseUp(e: MouseEvent): void {
    if (!this.enabled || e.button !== this.downButton) return;
    const wasDrag = this.dragging;
    this.downButton = -1;
    this.dragging = false;
    if (wasDrag) return;
    // Without the mouse captured, the first click captures it (as the hint says) and builds nothing.
    if (!this.locked && !this.lockRefused) {
      this.requestLock();
      return;
    }
    if (e.button === 0) this.actions.push('place');
    else if (e.button === 2) this.actions.push('break');
  }

  private updateMouse(e: MouseEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.mouseY = -((e.clientY - r.top) / r.height) * 2 + 1;
  }
}

const LANE_KEYS: Record<string, number> = {
  ArrowLeft: 0, KeyA: 0, ArrowDown: 1, KeyS: 1, ArrowUp: 2, KeyW: 2, ArrowRight: 3, KeyD: 3,
};

const ACTION_KEYS: Record<string, DesktopAction> = {
  KeyE: 'interact', Enter: 'interact', Space: 'interact', Escape: 'menu', KeyP: 'menu', Backquote: 'debug',
  Digit1: 'accept', Digit2: 'reject', Numpad1: 'accept', Numpad2: 'reject',
};
