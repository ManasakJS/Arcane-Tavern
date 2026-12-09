import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { fitGroundCamera } from '../arena3d/ArenaGroundLayout';

describe('arena optics', () => {
  it.each([
    [1280, 800, 80, 120, 1120, 406],
    [1100, 650, 28, 116, 1044, 213],
    [390, 844, 13, 254, 365, 279],
  ])('keeps scene proportions and fits the four corners at %i × %i',
    (width, height, left, top, boardWidth, boardHeight) => {
      const camera = new PerspectiveCamera(36, width / height, 0.5, 80);
      const original = camera.projectionMatrix.clone();
      const corners = fitGroundCamera(camera, { width, height }, { left, top, width: boardWidth, height: boardHeight });
      const m = camera.projectionMatrix.elements;
      expect(m[0] / original.elements[0]).toBeCloseTo(m[5] / original.elements[5], 10);
      for (const p of corners) {
        expect(p.x).toBeGreaterThanOrEqual(left - 0.01);
        expect(p.x).toBeLessThanOrEqual(left + boardWidth + 0.01);
        expect(p.y).toBeGreaterThanOrEqual(top - 0.01);
        expect(p.y).toBeLessThanOrEqual(top + boardHeight + 0.01);
      }
      expect(corners[2].x - corners[3].x).toBeGreaterThan(boardWidth * 0.63);
      expect(corners[2].y - corners[0].y).toBeGreaterThan(boardHeight * 0.75);
    });
});
