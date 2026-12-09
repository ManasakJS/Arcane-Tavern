import { describe, expect, it } from 'vitest';
import { groundCssMatrix } from '../arena3d/ArenaGroundLayout';

describe('arena ground projection', () => {
  it('maps all four corners and converges towards the far edge', () => {
    const points = [{ x: 17, y: 5 }, { x: 83, y: 5 }, { x: 98, y: 70 }, { x: 2, y: 70 }];
    const matrix = groundCssMatrix(points, 100, 80);
    expect(matrix).not.toBeNull();
    const m = matrix!.slice(9, -1).split(',').map(Number);
    const project = (x: number, y: number) => {
      const w = m[3] * x + m[7] * y + m[15];
      return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
    };
    [[0, 0], [100, 0], [100, 80], [0, 80]].forEach(([x, y], i) => {
      const [px, py] = project(x, y);
      expect(px).toBeCloseTo(points[i].x);
      expect(py).toBeCloseTo(points[i].y);
    });
    expect(project(50, 60)[0]).toBeCloseTo(50);
    expect(project(50, 40)[1]).toBeLessThan(37.5);
  });

  it('rejects a collapsed viewport or floor', () => {
    const points = Array.from({ length: 4 }, () => ({ x: 0, y: 0 }));
    expect(groundCssMatrix(points, 100, 100)).toBeNull();
    expect(groundCssMatrix(points, 0, 0)).toBeNull();
  });
});
