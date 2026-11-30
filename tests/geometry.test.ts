import { describe, expect, it } from 'vitest';
import { clipLineToCube, orderPolygon, planeNormal } from '../src/model/geometry';

describe('planeNormal / orderPolygon', () => {
  it('finds a normal even when the first two points coincide', () => {
    const n = planeNormal([
      [1, 1, 0],
      [1, 1, 0],
      [3, 1, 0],
      [1, 4, 0],
    ]);
    expect(n).not.toBeNull();
    expect(Math.abs(n![0]) + Math.abs(n![1])).toBeLessThan(1e-12);
  });

  it('returns null for collinear or coincident points', () => {
    expect(planeNormal([[0, 0, 0], [0, 0, 0], [1, 0, 0], [2, 0, 0]])).toBeNull();
    expect(planeNormal([[1, 1, 1], [1, 1, 1], [1, 1, 1]])).toBeNull();
  });

  it('orders a polygon whose first two points coincide', () => {
    // Crossing order (bow-tie) with a duplicated start: ordering must still run and change it.
    const pts: [number, number, number][] = [
      [0, 0, 0],
      [0, 0, 0],
      [2, 2, 0],
      [2, 0, 0],
      [0, 2, 0],
    ];
    expect(orderPolygon(pts)).not.toEqual(pts);
  });
});

describe('clipLineToCube', () => {
  it('extends a segment along an axis to the cube faces', () => {
    expect(clipLineToCube([0, 0, 0], [1, 0, 0], 5)).toEqual([
      [-5, 0, 0],
      [5, 0, 0],
    ]);
  });

  it('clips a diagonal line to the corners', () => {
    const r = clipLineToCube([0, 0, 0], [1, 1, 1], 2)!;
    expect(r[0]).toEqual([-2, -2, -2]);
    expect(r[1]).toEqual([2, 2, 2]);
  });

  it('returns null when the line misses the cube or is degenerate', () => {
    expect(clipLineToCube([10, 10, 0], [10, 11, 0], 5)).toBeNull();
    expect(clipLineToCube([1, 1, 1], [1, 1, 1], 5)).toBeNull();
  });
});
