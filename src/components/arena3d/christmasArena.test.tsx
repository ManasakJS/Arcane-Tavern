import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BiomeStage25D } from './BiomeStage25D';
import { ArenaCssFallback } from './Arena3DCanvas';
import {
  CHRISTMAS_ARENA_THEME,
  CHRISTMAS_REAR_CLIFF_Z,
  isChristmasStarterActive,
} from './christmasArenaConfig';
import {
  CHRISTMAS_MODEL_ASSETS,
  CHRISTMAS_MODEL_PLACEMENTS,
} from './christmasModelRegistry';
import { PAINTERLY_ARENA_URLS } from './painterlyAssets';

describe('Christmas Arena 3D theme & carved vista backdrop', () => {
  it('activates only for pure STONE starter arena when not shifting', () => {
    expect(CHRISTMAS_ARENA_THEME).toBe(true);
    expect(CHRISTMAS_REAR_CLIFF_Z).toBeLessThan(-4.1);
    expect(isChristmasStarterActive('STONE', 'STONE', false)).toBe(true);
    expect(isChristmasStarterActive('STONE', 'STONE', true)).toBe(false);
    expect(isChristmasStarterActive('VOLCANO', 'STONE', false)).toBe(false);
    expect(isChristmasStarterActive('STONE', 'OCEAN', false)).toBe(false);
  });

  it('renders Day and Night Christmas vista images in BiomeStage25D skyOnly mode', () => {
    const { container, rerender } = render(
      <BiomeStage25D biome="STONE" timeOfDay="DAY" fxQuality="high" skyOnly={true} />,
    );
    const dayImg = container.querySelector('img[data-biome-sky="christmas-day"]') as HTMLImageElement | null;
    const nightImg = container.querySelector('img[data-biome-sky="christmas-night"]') as HTMLImageElement | null;
    expect(dayImg).toBeTruthy();
    expect(nightImg).toBeTruthy();
    expect(dayImg?.getAttribute('src')).toBe(PAINTERLY_ARENA_URLS.christmasVistaDay);
    expect(nightImg?.getAttribute('src')).toBe(PAINTERLY_ARENA_URLS.christmasVistaNight);
    expect(dayImg?.className).toContain('opacity-100');

    rerender(<BiomeStage25D biome="STONE" timeOfDay="NIGHT" fxQuality="high" skyOnly={true} />);
    expect(dayImg?.className).toContain('opacity-0');
  });

  it('uses Christmas Day/Night vista images in Low-FX ArenaCssFallback for STONE starter', () => {
    const { container, rerender } = render(
      <ArenaCssFallback timeOfDay="DAY" playerBiome="STONE" aiBiome="STONE" />,
    );
    const imgs = Array.from(container.querySelectorAll('img'));
    expect(imgs.some((img) => img.getAttribute('src') === PAINTERLY_ARENA_URLS.christmasVistaDay)).toBe(true);

    rerender(<ArenaCssFallback timeOfDay="NIGHT" playerBiome="STONE" aiBiome="STONE" />);
    const nightImgs = Array.from(container.querySelectorAll('img'));
    expect(nightImgs.some((img) => img.getAttribute('src') === PAINTERLY_ARENA_URLS.christmasVistaNight)).toBe(true);
  });

  it('verifies every CC0 Christmas GLB placement and colormap texture exist on disk and stay outside the playboard', () => {
    expect(existsSync(resolve(process.cwd(), 'public/models/christmas/Textures/colormap.png'))).toBe(true);
    for (const placement of CHRISTMAS_MODEL_PLACEMENTS) {
      const asset = CHRISTMAS_MODEL_ASSETS[placement.assetId];
      expect(asset).toBeDefined();
      const relUrl = asset.url.replace(/^.*?(models\/christmas\/)/, '$1');
      const diskPath = resolve(process.cwd(), 'public', relUrl);
      expect(existsSync(diskPath)).toBe(true);

      const [x, , z] = placement.position;
      const insidePlayboard = Math.abs(x) < 5.95 && z > -4.15 && z < 4.25;
      expect(insidePlayboard).toBe(false);
    }
  });
});
