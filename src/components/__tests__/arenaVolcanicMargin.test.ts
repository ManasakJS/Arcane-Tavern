import { describe, expect, it } from 'vitest';
import { sculptVolcanicMargin } from '../arena3d/arenaWorldGeometry';

describe('Volcano Field margin', () => {
  it.each([[-1, true], [1, true], [-1, false], [1, false]] as const)
  ('keeps the low relief outside the play rectangle on half %i (high detail: %s)', (half, high) => {
    const { stone, embers } = sculptVolcanicMargin(half, high);
    try {
      for (const geometry of [stone, embers]) {
        geometry.computeBoundingBox();
        expect(geometry.boundingBox!.max.y).toBeLessThan(0.52);
        const positions = geometry.getAttribute('position');
        // Bound each half to 16k triangles on High and 13k on Medium.
        expect(positions.count).toBeLessThan(high ? 48000 : 39000);
        for (let i = 0; i < positions.count; i++) {
          const x = positions.getX(i), z = positions.getZ(i);
          if (half * z < 0 || (Math.abs(x) < 5.13 && Math.abs(z) < 3.58)) {
            throw new Error(`Decoration inside the play area: ${x}, ${z}`);
          }
        }
      }
    } finally {
      stone.dispose();
      embers.dispose();
    }
  });
});
