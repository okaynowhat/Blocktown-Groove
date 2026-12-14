import { Group, Mesh, MeshBasicMaterial, BoxGeometry } from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';

/** The player's node: a small blocky machine with a lamp that lights while a block waits. */
export class NodeMachine {
  readonly group = new Group();
  private readonly lampOn = new MeshBasicMaterial({ color: '#f7931a' });
  private readonly lampOff = new MeshBasicMaterial({ color: '#5c4a33' });
  private readonly lamp: Mesh;

  constructor() {
    const g = new GeometryBuilder();
    g.box(-0.5, 0, -0.4, 0.5, 1.2, 0.4, '#3a3d4d');
    g.box(-0.5, 1.2, -0.4, 0.5, 1.3, 0.4, '#5c6078');
    for (const y of [0.85, 0.55]) g.box(-0.38, y, 0.4, 0.38, y + 0.18, 0.43, '#22252e');
    g.box(-0.34, 0.9, 0.43, -0.26, 0.98, 0.45, '#51cf66');
    g.box(-0.2, 0.9, 0.43, -0.12, 0.98, 0.45, '#f7931a');
    g.box(0.26, 0.6, 0.43, 0.34, 0.68, 0.45, '#ffd43b');
    g.box(-0.03, 1.3, -0.03, 0.03, 1.65, 0.03, '#8a8fa8');
    this.group.add(new Mesh(g.build(), blockyMaterial));
    this.lamp = new Mesh(new BoxGeometry(0.14, 0.1, 0.14), this.lampOff);
    this.lamp.position.set(0, 1.7, 0);
    this.group.add(this.lamp);
  }

  setWaiting(waiting: boolean): void {
    this.lamp.material = waiting ? this.lampOn : this.lampOff;
  }
}
