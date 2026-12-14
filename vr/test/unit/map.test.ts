import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, Tile, cornerTile, genDowntown, isWalkableTile, tileAt, tileCenter, worldToTile } from '../../src/world/map';
import { hasPlay, loadOriginal } from './parity';

describe('Downtown map', () => {
  const map = genDowntown();

  it('has the 2D grid size and water all round the edge', () => {
    expect(map.length).toBe(MAP_W * MAP_H);
    for (let x = 0; x < MAP_W; x++) {
      expect(tileAt(map, x, 0)).toBe(Tile.Water);
      expect(tileAt(map, x, MAP_H - 1)).toBe(Tile.Water);
    }
    for (let y = 0; y < MAP_H; y++) {
      expect(tileAt(map, 0, y)).toBe(Tile.Water);
      expect(tileAt(map, MAP_W - 1, y)).toBe(Tile.Water);
    }
  });

  it('is the same on every run', () => {
    expect(Array.from(genDowntown())).toEqual(Array.from(map));
  });

  it('treats anything off the map as water', () => {
    expect(tileAt(map, -1, 5)).toBe(Tile.Water);
    expect(tileAt(map, MAP_W, 5)).toBe(Tile.Water);
  });

  it('puts roads, the stage and the 2D landmarks where the 2D game has them', () => {
    expect(tileAt(map, 4, 10)).toBe(Tile.Road);
    expect(tileAt(map, 30, 18)).toBe(Tile.Stage);
    const sam = cornerTile(2, 2);
    expect(sam).toEqual({ x: 16, y: 15 });
    expect(tileAt(map, sam.x, sam.y)).toBe(Tile.Pavement);
    expect(tileAt(map, 30, 21)).toBe(Tile.Pavement);
  });

  it.runIf(hasPlay)('matches the 2D genDown tile for tile', () => {
    expect(Array.from(map)).toEqual(loadOriginal().genDown());
  });

  it('knows which tiles can be walked on', () => {
    expect(isWalkableTile(Tile.Road)).toBe(true);
    expect(isWalkableTile(Tile.Pavement)).toBe(true);
    expect(isWalkableTile(Tile.Grass)).toBe(true);
    expect(isWalkableTile(Tile.Stage)).toBe(true);
    expect(isWalkableTile(Tile.Building)).toBe(false);
    expect(isWalkableTile(Tile.Tree)).toBe(false);
    expect(isWalkableTile(Tile.Water)).toBe(false);
  });

  it('converts between tiles and metres', () => {
    expect(tileCenter(0, 0)).toEqual({ x: 1, z: 1 });
    expect(worldToTile(1.99)).toBe(0);
    expect(worldToTile(2)).toBe(1);
    expect(worldToTile(-0.1)).toBe(-1);
  });
});
