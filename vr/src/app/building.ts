import type { Vector3 } from 'three';
import { CELL, GRID_Y, breakWithFallout, placeRefusal, rebuildPlaced, type PlaceContext } from '../world/blocks';
import { BlockMeshes } from '../world/blockMeshes';
import { castBlockRay, emptyHit } from '../world/raycast';
import type { Core, Feature } from './core';

/** How far the build ray reaches (metres). */
export const BUILD_REACH = 6;

const blockHit = emptyHit();

/**
 * Placing and breaking blocks: the grid of the current player in the district on show, its meshes
 * and the build ray. Each district keeps its own blocks, as the 2D game keeps s.mods per district.
 */
export class Building implements Feature {
  readonly meshes = new BlockMeshes();
  private readonly target: [number, number, number] = [0, 0, 0];
  private readonly placeCtx: PlaceContext;
  private readonly rayWorld;
  /** Whose blocks, and which district's, the grid holds now (null before any are loaded). */
  private loadedFor: { profile: object; district: string } | null = null;
  private droppedCount = 0;

  constructor(private readonly core: Core) {
    this.placeCtx = { layout: core.layout, grid: core.grid, player: core.head, reserved: core.layout.reserved };
    this.syncContext();
    this.rayWorld = {
      hasBlock: (x: number, y: number, z: number) => core.grid.has(x, y, z),
      obstacle: (tx: number, ty: number) => core.obstacle(tx, ty),
    };
    core.scene.add(this.meshes.mesh, this.meshes.placeOutline, this.meshes.breakOutline);
  }

  /**
   * Fills the grid from the current player's save, keeping only blocks the placement rules
   * allow. Blocks that had to go are given back to the player's supply, once: the cleaned list
   * is written back to the save at once; takeDropped() says how many.
   */
  /** Called after the placed blocks were adopted (the cars check their places against them). */
  onAdopt: () => void = () => undefined;

  adoptPlaced(): void {
    this.syncContext();
    if (!this.core.hasProfile) {
      this.loadedFor = null;
      this.core.grid.clear();
      this.meshes.sync(this.core.grid);
      this.onAdopt();
      return;
    }
    const { grid, dropped } = rebuildPlaced(this.core.layout, this.core.profile.placed[this.core.district.id], this.core.layout.reserved);
    this.core.grid.clear();
    for (const [x, y, z] of grid.cells()) this.core.grid.add(x, y, z);
    this.core.profile.blocks += dropped;
    this.droppedCount += dropped;
    this.loadedFor = { profile: this.core.profile, district: this.core.district.id };
    if (dropped > 0) {
      this.writeBack();
      this.core.persist();
    }
    this.meshes.sync(this.core.grid);
    this.onAdopt();
  }

  /**
   * Shows a visited build (online play) instead of the player's own blocks: the district's own
   * placement rules drop any cell they would refuse (inside buildings, on kept-clear tiles, floating).
   * Nothing of it is ever written to the save. Returns how many cells were dropped.
   */
  showVisit(cells: readonly [number, number, number][]): number {
    this.syncContext();
    this.loadedFor = null;
    const { grid, dropped } = rebuildPlaced(this.core.layout, cells, this.core.layout.reserved);
    this.core.grid.clear();
    for (const [x, y, z] of grid.cells()) this.core.grid.add(x, y, z);
    this.meshes.sync(this.core.grid);
    this.onAdopt();
    return dropped;
  }

  /** How many blocks adoption has given back since this was last asked (the boot warning). */
  takeDropped(): number {
    const n = this.droppedCount;
    this.droppedCount = 0;
    return n;
  }

  /** Copies the grid into the current player's save, for the district on show. */
  writeBack(): void {
    const c = this.core;
    // Only the blocks this grid was loaded with go back, to the same player and district.
    if (!c.hasProfile || this.loadedFor?.profile !== c.profile || this.loadedFor.district !== c.district.id) return;
    c.profile.placed[c.district.id] = c.grid.cells().map(([x, y, z]) => [x, y, z]);
  }

  /** The placement rules follow the district on show (its layout and the tiles kept clear in it). */
  private syncContext(): void {
    this.placeCtx.layout = this.core.layout;
    this.placeCtx.reserved = this.core.layout.reserved;
  }

  /** Another district is on show: its own blocks are loaded (the blocks of the one left were written back before). */
  district(): void {
    this.adoptPlaced();
  }

  reset(): void {
    this.meshes.hideTargets();
  }

  /** Finds what the build ray points at and shows the outlines. Returns the ray length to draw. */
  aim(o: Vector3, d: Vector3): number {
    castBlockRay(this.rayWorld, o.x, o.y, o.z, d.x, d.y, d.z, BUILD_REACH, blockHit);
    this.meshes.hideTargets();
    if (blockHit.kind === 'block') this.meshes.showBreak(...blockHit.cell);
    const target = this.placeCell();
    if (target && this.allowed(target)) this.meshes.showPlace(target[0], target[1], target[2]);
    return blockHit.kind === 'none' ? BUILD_REACH : blockHit.distance;
  }

  /** The placement rules, and no block in or right beside a parked car (2D: 30 px round a car, play.html line 2392). */
  allowed(c: readonly [number, number, number]): boolean {
    if (placeRefusal(this.placeCtx, c[0], c[1], c[2]) !== 'none') return false;
    const x = (c[0] + 0.5) * CELL;
    const z = (c[2] + 0.5) * CELL;
    return c[1] >= 2 || !(this.core.carAt(x, z) || this.core.carAt(x - 0.5, z - 0.5) || this.core.carAt(x + 0.5, z + 0.5) || this.core.carAt(x - 0.5, z + 0.5) || this.core.carAt(x + 0.5, z - 0.5));
  }

  /** Where a block would go: on the ground cell hit, or against the face of the block hit. */
  private placeCell(): [number, number, number] | null {
    const c = blockHit.cell;
    const t = this.target;
    if (blockHit.kind === 'ground') {
      t[0] = c[0]; t[1] = 0; t[2] = c[2];
      return t;
    }
    if (blockHit.kind !== 'block') return null;
    t[0] = c[0] + blockHit.normal[0]; t[1] = c[1] + blockHit.normal[1]; t[2] = c[2] + blockHit.normal[2];
    return t;
  }

  /** Places a block where the last aim pointed. Returns true if a block was placed. */
  place(): boolean {
    // Never on a tour or a visited build (the pointer does not build there either; this is the second layer).
    if (this.core.tour || this.core.visit) return false;
    const c = this.placeCell();
    if (!c) return false;
    const p = this.core.profile;
    if (p.blocks <= 0) {
      this.core.toast(this.core.t('noBlocks'), 3);
      return false;
    }
    if (!this.allowed(c)) {
      this.core.toast(this.core.t('cantBuild'), 2);
      return false;
    }
    this.core.grid.add(c[0], c[1], c[2]);
    p.blocks--;
    this.changed();
    return true;
  }

  /** Breaks the block the last aim pointed at. Returns true if one was broken. */
  break(): boolean {
    // A visited build can never be edited, and breaking its blocks would pay blocks.
    if (this.core.tour || this.core.visit || blockHit.kind !== 'block') return false;
    const [x, y, z] = blockHit.cell;
    this.core.profile.blocks += breakWithFallout(this.core.layout, this.core.grid, this.core.layout.reserved, x, y, z);
    this.changed();
    return true;
  }

  private changed(): void {
    this.meshes.sync(this.core.grid);
    this.core.audio.sfx('block');
    const h = this.core.pointerHand();
    if (this.core.xr && h) this.core.controllers.pulse(h, 0.3, 30);
    this.core.persist();
  }

  /** Top of the placed blocks in the cell under (x, z), in metres (0 if none). */
  columnTop(x: number, z: number): number {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let y = GRID_Y - 1; y >= 0; y--) if (this.core.grid.has(cx, y, cz)) return (y + 1) * CELL;
    return 0;
  }
}
