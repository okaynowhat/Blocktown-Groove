import { Color, Group, Mesh } from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import type { Look } from '../game/rivals';

/** Size of one 2D drawing unit in metres; a figure is about 13 units tall. */
const U = 0.125;
const EYE = '#222222';
const SHOE = '#1a1a1a';
const NEON_CAP = { top: '#19d3da', brim: '#0fa3a9' } as const;

/**
 * A blocky character in the style of the 2D guy(): shoes, legs, body, arms, hands,
 * head with eyes and one of four hair styles. Faces +Z.
 */
export function buildFigureMesh(look: Look): Mesh {
  const g = new GeometryBuilder();
  const b = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) =>
    g.box(x0 * U, y0 * U, z0 * U, x1 * U, y1 * U, z1 * U, c);
  // Legs and shoes
  b(-2, 0, -1, -0.4, 1, 1.4, SHOE);
  b(0.4, 0, -1, 2, 1, 1.4, SHOE);
  b(-1.9, 1, -0.8, -0.5, 4.2, 0.8, look.pants);
  b(0.5, 1, -0.8, 1.9, 4.2, 0.8, look.pants);
  // Body, arms and hands
  b(-3, 4, -1.3, 3, 8.2, 1.3, look.shirt);
  b(-4, 4.6, -0.6, -3, 8, 0.6, look.shirt);
  b(3, 4.6, -0.6, 4, 8, 0.6, look.shirt);
  b(-4.1, 3.4, -0.6, -2.9, 4.6, 0.6, look.skin);
  b(2.9, 3.4, -0.6, 4.1, 4.6, 0.6, look.skin);
  // Head and eyes
  b(-2, 8.2, -2, 2, 12.2, 2, look.skin);
  const eye = new Color(EYE);
  for (const x of [-1.3, 0.5]) {
    g.quad(x * U, 9.7 * U, 2.02 * U, (x + 0.8) * U, 9.7 * U, 2.02 * U, (x + 0.8) * U, 10.5 * U, 2.02 * U, x * U, 10.5 * U, 2.02 * U, eye, 1);
  }
  addHair(b, look);
  const mesh = new Mesh(g.build(), blockyMaterial);
  mesh.name = 'figure';
  return mesh;
}

type BoxFn = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string) => void;

function addHair(b: BoxFn, look: Look): void {
  const c = look.hairColor;
  switch (look.hair) {
    case 1:
      b(-2.1, 12.2, -2.1, 2.1, 12.9, 2.1, c);
      b(-2.1, 10, -2.1, 2.1, 12.2, -1.6, c);
      break;
    case 2:
      b(-2.1, 12.2, -2.1, 2.1, 14.4, 2.1, c);
      b(-2.1, 10, -2.1, 2.1, 12.2, -1.6, c);
      break;
    case 3:
      b(-2.5, 12.2, -2.3, 2.5, 12.9, 2.3, c);
      b(-2.7, 8.6, -2.3, -2, 12.2, 1.2, c);
      b(2, 8.6, -2.3, 2.7, 12.2, 1.2, c);
      b(-2, 8.6, -2.3, 2, 12.2, -1.8, c);
      break;
    default:
      break;
  }
}

/** The Neon Cap as a separate small mesh, so a character can take it off (Sam gives it away). */
function buildCapMesh(): Mesh {
  const g = new GeometryBuilder();
  g.box(-2.2 * U, 12.6 * U, -2.2 * U, 2.2 * U, 13.8 * U, 2.2 * U, NEON_CAP.top);
  g.box(-1.8 * U, 12.6 * U, 2.2 * U, 1.8 * U, 13.0 * U, 3.6 * U, NEON_CAP.brim);
  return new Mesh(g.build(), blockyMaterial);
}

export type DancePose = 'idle' | 'left' | 'down' | 'up' | 'right';

/** A character in the world: body mesh inside a group, with idle bob and simple dance poses. */
export class Figure {
  readonly group = new Group();
  readonly body: Mesh;
  private pose: DancePose = 'idle';
  private poseStart = 0;
  private readonly phase: number;

  private hat: Mesh | null = null;

  constructor(look: Look) {
    this.body = buildFigureMesh(look);
    this.group.add(this.body);
    this.phase = (look.shirt.charCodeAt(1) % 10) / 3;
  }

  /** Shows or hides the Neon Cap on this figure's head (it moves with the body). */
  setCap(on: boolean): void {
    if (on && !this.hat) {
      this.hat = buildCapMesh();
      this.body.add(this.hat);
    }
    if (this.hat) this.hat.visible = on;
  }

  setPose(p: DancePose, now: number): void {
    this.pose = p;
    this.poseStart = now;
  }

  /** Gentle idle bob, or a short move like the 2D poses (slide, squat, jump, spin). */
  update(now: number): void {
    const b = this.body;
    const ph = Math.min(1, (now - this.poseStart) / 0.4);
    const s = Math.sin(ph * Math.PI);
    b.position.set(0, 0.03 * Math.sin(now * 2.4 + this.phase) + 0.03, 0);
    b.rotation.set(0, 0, 0);
    b.scale.set(1, 1, 1);
    if (ph >= 1) return;
    switch (this.pose) {
      case 'left': b.position.x = -0.35 * s; break;
      case 'right': b.rotation.y = ph * Math.PI * 2; break;
      case 'up': b.position.y += 0.4 * s; break;
      case 'down': b.scale.y = 1 - 0.15 * s; break;
      default: break;
    }
  }
}
