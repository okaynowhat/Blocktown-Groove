import {
  BoxGeometry, Color, DynamicDrawUsage, EdgesGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4,
} from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import { CELL, MAX_PLACED, type BlockGrid } from './blocks';
import { hash2 } from './layout';
import { BLOCK_COLORS } from './palette';

const m4 = new Matrix4();
const col = new Color();

/** All placed blocks in one instanced draw call, plus outlines for the build target. */
export class BlockMeshes {
  readonly mesh: InstancedMesh;
  readonly placeOutline: LineSegments;
  readonly breakOutline: LineSegments;

  constructor() {
    const g = new GeometryBuilder();
    g.box(0, 0, 0, CELL, CELL, CELL, '#ffffff', []);
    this.mesh = new InstancedMesh(g.build(), blockyMaterial, MAX_PLACED);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'placed-blocks';
    this.mesh.visible = false;
    const edges = new EdgesGeometry(new BoxGeometry(CELL * 1.02, CELL * 1.02, CELL * 1.02));
    this.placeOutline = new LineSegments(edges, new LineBasicMaterial({ color: '#ffffff', fog: false }));
    this.breakOutline = new LineSegments(edges, new LineBasicMaterial({ color: '#ff6b6b', fog: false }));
    this.placeOutline.visible = false;
    this.breakOutline.visible = false;
  }

  /** Rebuilds the instances from the grid (only when blocks change). */
  sync(grid: BlockGrid): void {
    const cells = grid.cells();
    cells.forEach(([x, y, z], i) => {
      this.mesh.setMatrixAt(i, m4.makeTranslation(x * CELL, y * CELL, z * CELL));
      this.mesh.setColorAt(i, col.set(BLOCK_COLORS[hash2(x, z + y * 977) % BLOCK_COLORS.length] ?? '#ffffff'));
    });
    this.mesh.count = cells.length;
    // No blocks, no draw call (0.9.0).
    this.mesh.visible = cells.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  showPlace(x: number, y: number, z: number): void {
    this.placeOutline.visible = true;
    this.placeOutline.position.set((x + 0.5) * CELL, (y + 0.5) * CELL, (z + 0.5) * CELL);
  }

  showBreak(x: number, y: number, z: number): void {
    this.breakOutline.visible = true;
    this.breakOutline.position.set((x + 0.5) * CELL, (y + 0.5) * CELL, (z + 0.5) * CELL);
  }

  hideTargets(): void {
    this.placeOutline.visible = false;
    this.breakOutline.visible = false;
  }
}
