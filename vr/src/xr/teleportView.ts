import {
  BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, RingGeometry,
} from 'three';
import { ARC_MAX_POINTS, type ArcResult } from './arc';

const VALID = '#51cf66';
const INVALID = '#ff6b6b';

/** The visible teleport arc and landing ring. Buffers are allocated once. */
export class TeleportView {
  readonly group = new Group();
  readonly points = new Float32Array(ARC_MAX_POINTS * 3);
  private readonly line: Line;
  private readonly lineMat = new LineBasicMaterial({ color: VALID, fog: false });
  private readonly marker: Mesh;
  private readonly markerMat = new MeshBasicMaterial({ color: VALID, fog: false, transparent: true, opacity: 0.9 });
  private readonly attr: BufferAttribute;

  constructor() {
    const g = new BufferGeometry();
    this.attr = new BufferAttribute(this.points, 3);
    g.setAttribute('position', this.attr);
    this.line = new Line(g, this.lineMat);
    this.line.frustumCulled = false;
    const ring = new RingGeometry(0.22, 0.32, 24);
    ring.rotateX(-Math.PI / 2);
    this.marker = new Mesh(ring, this.markerMat);
    this.group.add(this.line, this.marker);
    this.group.visible = false;
  }

  show(arc: ArcResult): void {
    this.group.visible = true;
    this.line.geometry.setDrawRange(0, arc.count);
    this.attr.needsUpdate = true;
    const c = arc.valid ? VALID : INVALID;
    this.lineMat.color.set(c);
    this.marker.visible = arc.valid;
    this.markerMat.color.set(c);
    this.marker.position.set(arc.x, 0.02, arc.z);
  }

  hide(): void {
    this.group.visible = false;
  }
}
