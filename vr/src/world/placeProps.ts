/**
 * What stands at the six places: the hut's table, the vault and the notice board as one merged
 * mesh; the hut's big die (it tumbles in place when rolled, never flies off); a "?" sign above every
 * place, all in one instanced mesh that does not move or blink; and the node key, which hangs at
 * the node or rides in the player's other hand.
 */
import {
  BoxGeometry, CanvasTexture, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, SRGBColorSpace, Vector3,
} from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import type { PlaceId } from '../game/places';

/** Where the hut's die sits, from the hut's tile centre: on the street side (+x), at hand height. */
export const DIE_OFFSET = { x: 0.72, y: 1.04, z: 0 } as const;
export const DIE_SIZE = 0.36;
/** Height of the "?" sign above a keeper's spot and above a prop. */
const SIGN_Y = { keeper: 2.6, prop: 2.3 } as const;
const SIGN_SIZE = 0.42;

/** The props, centred on their tiles (x, z in metres), added to the city's merged mesh (one draw call). */
export function addPlaceProps(g: GeometryBuilder, at: Partial<Record<PlaceId, { x: number; z: number }>>): void {
  const hut = at.hut;
  if (hut) {
    // A small miner's hut with a table on the street side for the die.
    g.box(hut.x - 0.7, 0, hut.z - 0.7, hut.x + 0.5, 1.5, hut.z + 0.7, '#8a5a2b');
    g.box(hut.x - 0.8, 1.5, hut.z - 0.8, hut.x + 0.6, 1.7, hut.z + 0.8, '#5c3a21');
    g.box(hut.x - 0.1, 0.5, hut.z - 0.25, hut.x + 0.51, 1.0, hut.z + 0.25, '#3a2416');
    g.box(hut.x + 0.45, 0, hut.z - 0.35, hut.x + 0.98, 0.86, hut.z + 0.35, '#b98b57');
  }
  const vault = at.vault;
  if (vault) {
    g.box(vault.x - 0.7, 0, vault.z - 0.6, vault.x + 0.6, 1.8, vault.z + 0.6, '#5c6078');
    g.box(vault.x + 0.6, 0.25, vault.z - 0.45, vault.x + 0.64, 1.6, vault.z + 0.45, '#8a8fa8');
    // Three key holes on the door: you, your node, a companion.
    for (const [z, y] of [[-0.25, 1.1], [0.25, 1.1], [0, 0.7]] as const) g.box(vault.x + 0.64, y, vault.z + z - 0.06, vault.x + 0.67, y + 0.12, vault.z + z + 0.06, '#22252e');
  }
  const board = at.board;
  if (board) {
    for (const z of [-0.6, 0.6]) g.box(board.x - 0.06, 0, board.z + z - 0.06, board.x + 0.06, 1.9, board.z + z + 0.06, '#5c3a21');
    g.box(board.x - 0.05, 0.85, board.z - 0.75, board.x + 0.05, 1.85, board.z + 0.75, '#b98b57');
    for (const z of [-0.45, 0, 0.45]) g.box(board.x + 0.05, 1.1, board.z + z - 0.18, board.x + 0.07, 1.6, board.z + z + 0.18, '#f2e6c8');
  }
}

function signTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    x.fillStyle = '#f7931a';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#1a0b00';
    x.font = 'bold 50px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('?', 32, 35);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const m4 = new Matrix4();
const q = new Quaternion();
const s1 = new Vector3(1, 1, 1);
const s0 = new Vector3(0, 0, 0);
const v = new Vector3();

/** The "?" signs: one cube per place, the same from every side. */
export class PlaceSigns {
  readonly mesh: InstancedMesh;
  private readonly ids: PlaceId[] = [];
  private readonly shown: boolean[] = [];

  constructor(places: readonly { id: PlaceId; x: number; z: number; keeper: boolean }[]) {
    this.mesh = new InstancedMesh(new BoxGeometry(SIGN_SIZE, SIGN_SIZE, SIGN_SIZE), new MeshBasicMaterial({ map: signTexture() }), places.length);
    places.forEach((p, i) => {
      this.ids.push(p.id);
      this.shown.push(true);
      m4.compose(v.set(p.x, p.keeper ? SIGN_Y.keeper : SIGN_Y.prop, p.z), q, s1);
      this.mesh.setMatrixAt(i, m4);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Shows or hides one sign (Copycat Cody's goes with him). Uploads only when something changes. */
  show(id: PlaceId, on: boolean): void {
    const i = this.ids.indexOf(id);
    if (i < 0 || this.shown[i] === on) return;
    this.shown[i] = on;
    this.mesh.getMatrixAt(i, m4);
    v.setFromMatrixPosition(m4);
    m4.compose(v, q, on ? s1 : s0);
    this.mesh.setMatrixAt(i, m4);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function dieTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d');
  if (x) {
    x.fillStyle = '#f2f2f2';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#8a8fa8';
    x.lineWidth = 6;
    x.strokeRect(3, 3, 122, 122);
    x.fillStyle = '#22252e';
    for (const [px, py] of [[34, 34], [94, 94], [64, 64], [94, 34], [34, 94]] as const) {
      x.beginPath();
      x.arc(px, py, 11, 0, Math.PI * 2);
      x.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The hut's big die. roll() starts a short tumble about its own centre. */
export class BigDie {
  readonly mesh: Mesh;
  private t = 0;
  private spinX = 0;
  private spinZ = 0;
  static readonly TUMBLE_S = 0.9;

  constructor(x: number, z: number) {
    this.mesh = new Mesh(new BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE), new MeshBasicMaterial({ map: dieTexture() }));
    this.mesh.position.set(x, DIE_OFFSET.y, z);
  }

  get tumbling(): boolean {
    return this.t > 0;
  }

  /** A tumble of a few quarter turns, chosen by the caller (from the roll), so it looks different each time. */
  roll(quarterTurnsX: number, quarterTurnsZ: number): void {
    this.t = BigDie.TUMBLE_S;
    this.spinX = (quarterTurnsX * Math.PI) / 2;
    this.spinZ = (quarterTurnsZ * Math.PI) / 2;
  }

  update(dt: number): void {
    if (this.t <= 0) return;
    this.t = Math.max(0, this.t - dt);
    // Eases out, and ends on whole quarter turns so the die rests flat.
    const k = 1 - this.t / BigDie.TUMBLE_S;
    const e = 1 - (1 - k) * (1 - k);
    this.mesh.rotation.set(this.spinX * e, 0, this.spinZ * e);
  }
}

/** The node key: a small gold key, built once and shown at the node or in the hand. */
export function buildKey(): Group {
  const g = new GeometryBuilder();
  g.box(-0.035, -0.035, -0.012, 0.035, 0.035, 0.012, '#ffcf33');
  g.box(-0.012, -0.16, -0.01, 0.012, -0.035, 0.01, '#ffcf33');
  g.box(0.012, -0.15, -0.01, 0.045, -0.125, 0.01, '#ffcf33');
  g.box(0.012, -0.11, -0.01, 0.035, -0.09, 0.01, '#ffcf33');
  const group = new Group();
  group.add(new Mesh(g.build(), blockyMaterial));
  return group;
}
