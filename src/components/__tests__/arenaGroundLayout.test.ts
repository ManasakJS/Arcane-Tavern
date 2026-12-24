import { describe, expect, it } from 'vitest';
import {
  groundCssMatrix,
  resolveBoardFitRect,
  type ArenaCameraAngle,
} from '../arena3d/ArenaGroundLayout';
import { useGameStore } from '@/store/useGameStore';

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

describe('arena camera angle presets', () => {
  const desktopViewport = { width: 1920, height: 912 };
  const desktopFrame = { left: 240, top: 110, width: 1440, height: 560 };

  it('orders top anchor and board height across cinematic, balanced, and tactical presets', () => {
    const cinematic = resolveBoardFitRect(desktopFrame, desktopViewport, 'cinematic');
    const balanced = resolveBoardFitRect(desktopFrame, desktopViewport, 'balanced');
    const tactical = resolveBoardFitRect(desktopFrame, desktopViewport, 'tactical');

    expect(cinematic.top).toBeCloseTo(desktopViewport.height * 0.285, 1);
    expect(balanced.top).toBeCloseTo(desktopViewport.height * 0.185, 1);
    expect(tactical.top).toBeCloseTo(desktopFrame.top + 10, 1);

    expect(cinematic.top).toBeGreaterThan(balanced.top);
    expect(balanced.top).toBeGreaterThan(tactical.top);
    expect(tactical.height).toBeGreaterThan(balanced.height);
    expect(balanced.height).toBeGreaterThan(cinematic.height);
  });

  it('keeps backward compatibility with boolean vistaHeadroom flag', () => {
    const trueRect = resolveBoardFitRect(desktopFrame, desktopViewport, true);
    const falseRect = resolveBoardFitRect(desktopFrame, desktopViewport, false);
    const cinematicRect = resolveBoardFitRect(desktopFrame, desktopViewport, 'cinematic');
    const tacticalRect = resolveBoardFitRect(desktopFrame, desktopViewport, 'tactical');

    expect(trueRect).toEqual(cinematicRect);
    expect(falseRect).toEqual(tacticalRect);
  });

  it('locks compact mobile viewports (< 540px tall) to tactical framing regardless of preset', () => {
    const mobileViewport = { width: 844, height: 390 };
    const mobileFrame = { left: 40, top: 44, width: 760, height: 290 };
    const angles: ArenaCameraAngle[] = ['cinematic', 'balanced', 'tactical'];
    const rects = angles.map((angle) => resolveBoardFitRect(mobileFrame, mobileViewport, angle));

    expect(rects[0]).toEqual(rects[2]);
    expect(rects[1]).toEqual(rects[2]);
  });

  it('persists arenaCameraAngle changes through game store settings', () => {
    window.localStorage.removeItem('arcane-tcg-arena-camera-angle');
    useGameStore.getState().updateSettings({ arenaCameraAngle: 'tactical' });
    expect(useGameStore.getState().settings.arenaCameraAngle).toBe('tactical');
    expect(window.localStorage.getItem('arcane-tcg-arena-camera-angle')).toBe('tactical');

    useGameStore.getState().updateSettings({ arenaCameraAngle: 'balanced' });
    expect(useGameStore.getState().settings.arenaCameraAngle).toBe('balanced');
    expect(window.localStorage.getItem('arcane-tcg-arena-camera-angle')).toBe('balanced');
  });
});
