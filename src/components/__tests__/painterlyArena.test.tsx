import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Vector2 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatch } from '@/engine';
import { LOCK_PRIMARY_TEMPLE_ARENA } from '../GameBoard';
import {
  ARENA_DIORAMA_ASSETS,
  Arena3DCanvas,
  ArenaCssFallback,
  BiomeBoardToys,
  BiomeStage25D,
  MAX_DIORAMA_INSTANCED_TRIANGLES,
  STONE_DIORAMA_PLACEMENTS,
  SunMoonDial,
  disposeArenaModelCache,
  getTotalInstancedTriangleBudget,
  subscribeBiomeToy,
  triggerBiomeToy,
} from '../arena3d';
import {
  ARENA_HALF_DEPTH,
  ARENA_HALF_WIDTH,
  ARENA_SURFACE_Y,
  BACK_ROW_Z,
  DECK_X,
  FIELD_X,
  GRAVEYARD_X,
} from '../arena3d/arenaSlotCoords';
import { loadArenaModel } from '../arena3d/arenaModelLoader';
import { shouldUseTransparentStarterSurround } from '../arena3d/FieldBiomeTerrain3D';
import type { FlowUniforms } from '../arena3d/fieldFlowMaterial';
import { PAINTERLY_ARENA_URLS } from '../arena3d/painterlyAssets';

afterEach(() => {
  cleanup();
});

describe('Painterly Sunlit Temple Arena & Reactive Fallback', () => {
  it('exposes all 24 painterly stone, sunlit temple, 2D backdrop, astrolabe, foliage, and sky-sanctuary assets', () => {
    expect(PAINTERLY_ARENA_URLS.stoneDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.stoneNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.astrolabeSeal).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.foliageDayCorner).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.foliageNightBlossom).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.foliageNightTree).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.skyCastleDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.skyCastleNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.monumentDayStatue).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.monumentNightCrystal).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.treeDaySanctuary).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.treeNightArcane).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTabletopDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTabletopNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitCourtyardDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitCourtyardNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeColumnPillar).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeBannerLeft).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeWildflowersDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeWildflowersNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeDistantSpireDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeDistantSpireNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTempleBackdropDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTempleBackdropNight).toBeTruthy();
  });

  it('renders painterly 2D sunlit temple backdrop and astrolabe in DAY and NIGHT fallback modes', () => {
    const { container, rerender } = render(
      <ArenaCssFallback timeOfDay="DAY" playerBiome="STONE" aiBiome="STONE" />,
    );
    const dayImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.sunlitTempleBackdropDay);
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.astrolabeSeal);

    rerender(<ArenaCssFallback timeOfDay="NIGHT" playerBiome="STONE" aiBiome="STONE" />);
    const nightImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(nightImgs).toContain(PAINTERLY_ARENA_URLS.sunlitTempleBackdropNight);
    expect(nightImgs).toContain(PAINTERLY_ARENA_URLS.astrolabeSeal);
  });

  it('renders Arena3DCanvas in low-FX mode with 7-color gameState and sky/split biomes', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'normal',
      seed: 101,
    });
    state.players.player.maxManaPool = {
      YELLOW: 1,
      WHITE: 2,
      BLUE: 1,
      BLACK: 1,
      RED: 1,
      GREEN: 1,
      GRAY: 1,
    };

    const { container, rerender } = render(
      <Arena3DCanvas
        gameState={state}
        timeOfDay="DAY"
        playerBiome="STONE"
        aiBiome="STONE"
        fxQuality="low"
        turnsUntilShift={4}
        cycleProgress={0.2}
      />,
    );
    expect(container.querySelector('img')).toBeTruthy();

    rerender(
      <Arena3DCanvas
        gameState={state}
        timeOfDay="DAY"
        playerBiome="SANCTUARY"
        aiBiome="SANCTUARY"
        fxQuality="low"
        turnsUntilShift={3}
        cycleProgress={0.4}
      />,
    );
    expect(container.firstElementChild).toBeTruthy();

    rerender(
      <Arena3DCanvas
        gameState={state}
        timeOfDay="NIGHT"
        playerBiome="FOREST"
        aiBiome="OCEAN"
        fxQuality="low"
        turnsUntilShift={1}
        cycleProgress={0.8}
      />,
    );
    expect(container.firstElementChild).toBeTruthy();
  });

  it('renders SunMoonDial in DAY/NIGHT, docked/anchored modes with countdown and hover/click tooltip', () => {
    const { container, rerender } = render(
      <SunMoonDial timeOfDay="DAY" turnsUntilShift={4} cycleProgress={0.6} />,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain('fixed');
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-label')).toContain('กลางวัน (DAY)');
    expect(button.getAttribute('aria-label')).toContain('4');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.textContent).toContain('4');
    expect(screen.queryByRole('tooltip')).toBeNull();

    // Hover opens and closes tooltip
    fireEvent.mouseEnter(wrapper);
    const hoverTooltip = screen.getByRole('tooltip');
    expect(hoverTooltip.textContent).toContain('อีก 4/10 เทิร์น');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-describedby')).toBe(hoverTooltip.id);

    fireEvent.mouseLeave(wrapper);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    // Click toggles tooltip open and closed
    fireEvent.click(button);
    expect(screen.getByRole('tooltip').textContent).toContain('กลางวัน (DAY)');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    // NIGHT + anchored mode (urgent <= 2 turns)
    rerender(
      <SunMoonDial timeOfDay="NIGHT" turnsUntilShift={2} cycleProgress={0.8} anchored />,
    );
    expect((container.firstElementChild as HTMLElement).className).toContain('absolute');
    const nightBtn = screen.getByRole('button');
    expect(nightBtn.getAttribute('aria-label')).toContain('กลางคืน (NIGHT)');
    expect(nightBtn.getAttribute('aria-label')).toContain('2');
    expect(nightBtn.className).toContain('animate-pulse');
    expect(nightBtn.textContent).toContain('2');

    // docked compact pill mode
    rerender(
      <SunMoonDial timeOfDay="DAY" turnsUntilShift={7} cycleProgress={0.3} docked />,
    );
    expect((container.firstElementChild as HTMLElement).className).toContain('relative');
    const dockedBtn = screen.getByRole('button');
    expect(dockedBtn.textContent).toContain('7');
    expect(dockedBtn.getAttribute('aria-label')).toContain('7');
  });

  it('hides opaque 3D surround floor on pure STONE even when ArenaFieldAssembly3D passes inactive FlowUniforms', () => {
    const makeFlow = (side: number): FlowUniforms => ({
      uFieldFlowOrigin: { value: new Vector2(0, 0) },
      uFieldFlowSide: { value: side },
      uFieldFlowRadius: { value: -0.42 },
      uFieldFlowTime: { value: 0 },
      uFieldFlowLift: { value: 0 },
    });

    // Pure STONE with ArenaFieldAssembly3D's default inactive flow (uFieldFlowSide = 0)
    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(0),
        transparentBackdrop: true,
      }),
    ).toBe(true);

    // Active field transition (first render before useLayoutEffect: transparentBackdrop = false)
    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(0),
        transparentBackdrop: false,
      }),
    ).toBe(false);

    // Active field transition (uFieldFlowSide = 1 or -1)
    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(1),
      }),
    ).toBe(false);

    // Split biome board (STONE + VOLCANO) keeps opaque 3D surround
    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'VOLCANO',
        flow: makeFlow(0),
      }),
    ).toBe(false);

    // Previous terrain overlay (hideInlay = true) keeps opaque 3D surround
    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(0),
        hideInlay: true,
      }),
    ).toBe(false);
  });

  it('renders BiomeStage25D 2.5D parallax planes safely in jsdom for DAY and NIGHT', () => {
    const { container, rerender } = render(
      <BiomeStage25D biome="STONE" timeOfDay="DAY" fxQuality="high" />,
    );
    expect(container.querySelector('[data-biome-stage-25d="STONE"]')).toBeTruthy();
    expect(container.querySelector('[data-parallax-plane="base"]')).toBeTruthy();
    expect(container.querySelector('[data-parallax-plane="banner"]')).toBeTruthy();
    expect(container.querySelector('[data-parallax-plane="wildflowers-left"]')).toBeTruthy();
    expect(container.querySelector('[data-parallax-plane="wildflowers-right"]')).toBeTruthy();
    expect(container.querySelector('[data-parallax-plane="foreground"]')).toBeTruthy();
    expect(container.querySelector('canvas')).toBeTruthy();

    // Low-FX mode disables animated patches & overlay canvas cleanly
    rerender(<BiomeStage25D biome="STONE" timeOfDay="NIGHT" fxQuality="low" />);
    expect(container.querySelector('[data-parallax-plane="base"]')).toBeTruthy();
    expect(container.querySelector('[data-parallax-plane="foreground"]')).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();

    // Unconfigured elemental biome returns null cleanly without breaking
    rerender(<BiomeStage25D biome="VOLCANO" timeOfDay="DAY" fxQuality="high" />);
    expect(container.firstElementChild).toBeNull();
  });

  it('renders 4 interactive BiomeBoardToys on static STONE only and dispatches clicks safely', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    const { container, rerender } = render(
      <>
        <BiomeStage25D biome="STONE" timeOfDay="DAY" fxQuality="high" />
        <BiomeBoardToys playerBiome="STONE" aiBiome="STONE" isFieldShifting={false} />
      </>,
    );

    const toys = container.querySelectorAll('[data-board-toy]');
    expect(toys).toHaveLength(4);
    expect(screen.queryAllByRole('button')).toHaveLength(0);

    toys.forEach((toyEl) => {
      fireEvent.click(toyEl);
    });

    // Hidden while shifting Field or on non-STONE biomes
    rerender(<BiomeBoardToys playerBiome="STONE" aiBiome="STONE" isFieldShifting={true} />);
    expect(container.querySelectorAll('[data-board-toy]')).toHaveLength(0);

    rerender(<BiomeBoardToys playerBiome="VOLCANO" aiBiome="STONE" isFieldShifting={false} />);
    expect(container.querySelectorAll('[data-board-toy]')).toHaveLength(0);

    rafSpy.mockRestore();
  });

  it('defines all 12 LoR diorama GLB assets within the 80,000 instanced triangle budget', () => {
    const expectedIds = [
      'temple_column_tall',
      'temple_pillar_broken',
      'temple_balustrade',
      'heraldic_compass_banner',
      'wildflower_vine_cluster',
      'angel_sanctuary_cliff',
      'astrolabe_compass_ring',
      'board_corner_ornament',
      'deck_pedestal_cradle',
      'graveyard_crypt_tray',
      'field_shrine_pedestal',
      'sun_obelisk_marker',
    ] as const;

    const assets = Object.values(ARENA_DIORAMA_ASSETS);
    expect(assets).toHaveLength(12);
    for (const id of expectedIds) {
      const def = ARENA_DIORAMA_ASSETS[id];
      expect(def.id).toBe(id);
      expect(def.url).toBe(`/models/arena/${id}.glb`);
      expect(def.targetWorldBounds.width).toBeGreaterThan(0);
      expect(def.targetWorldBounds.height).toBeGreaterThan(0);
      expect(def.targetWorldBounds.depth).toBeGreaterThan(0);
    }

    expect(STONE_DIORAMA_PLACEMENTS).toHaveLength(35);
    expect(MAX_DIORAMA_INSTANCED_TRIANGLES).toBe(80_000);
    expect(getTotalInstancedTriangleBudget()).toBeLessThanOrEqual(MAX_DIORAMA_INSTANCED_TRIANGLES);
    expect(getTotalInstancedTriangleBudget()).toBe(78_000);
  });

  it('anchors deck, graveyard, and field diorama pedestals to arenaSlotCoords.ts without blocking card slots', () => {
    const deckCradles = STONE_DIORAMA_PLACEMENTS.filter((p) => p.assetId === 'deck_pedestal_cradle');
    const graveTrays = STONE_DIORAMA_PLACEMENTS.filter((p) => p.assetId === 'graveyard_crypt_tray');
    const fieldShrines = STONE_DIORAMA_PLACEMENTS.filter((p) => p.assetId === 'field_shrine_pedestal');

    expect(deckCradles.map((p) => [p.position[0], p.position[2]])).toEqual([
      [DECK_X, BACK_ROW_Z.ai],
      [DECK_X, BACK_ROW_Z.player],
    ]);
    expect(graveTrays.map((p) => [p.position[0], p.position[2]])).toEqual([
      [GRAVEYARD_X, BACK_ROW_Z.ai],
      [GRAVEYARD_X, BACK_ROW_Z.player],
    ]);
    expect(fieldShrines.map((p) => [p.position[0], p.position[2]])).toEqual([
      [FIELD_X, BACK_ROW_Z.ai],
      [FIELD_X, BACK_ROW_Z.player],
    ]);

    for (const p of [...deckCradles, ...graveTrays, ...fieldShrines]) {
      const topY = p.position[1] + ARENA_DIORAMA_ASSETS[p.assetId].targetWorldBounds.height;
      expect(topY).toBeCloseTo(ARENA_SURFACE_Y, 5);
    }

    // All tall/perimeter diorama props must remain outside the playable board bounds
    const perimeterProps = STONE_DIORAMA_PLACEMENTS.filter(
      (p) =>
        p.assetId !== 'astrolabe_compass_ring' &&
        p.assetId !== 'deck_pedestal_cradle' &&
        p.assetId !== 'graveyard_crypt_tray' &&
        p.assetId !== 'field_shrine_pedestal',
    );
    for (const prop of perimeterProps) {
      const outsideX = Math.abs(prop.position[0]) > ARENA_HALF_WIDTH;
      const outsideZ = Math.abs(prop.position[2]) > ARENA_HALF_DEPTH;
      expect(outsideX || outsideZ).toBe(true);
    }
  });

  it('supports subscribeBiomeToy and BiomeStage25D skyOnly mode without 2D pillar images', () => {
    const received: string[] = [];
    const unsubscribe = subscribeBiomeToy((id) => received.push(id));
    triggerBiomeToy('banner');
    triggerBiomeToy('column-right');
    unsubscribe();
    triggerBiomeToy('wildflowers-left');
    expect(received).toEqual(['banner', 'column-right']);

    const { container } = render(
      <BiomeStage25D biome="STONE" timeOfDay="DAY" fxQuality="high" skyOnly />,
    );
    expect(container.querySelector('[data-biome-stage-25d="STONE"]')).toBeTruthy();
    expect(container.querySelector('[data-biome-sky="day"]')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-parallax-plane="foreground"]')).toBeNull();
    expect(container.querySelector('canvas')).toBeTruthy();
  });

  it('gracefully returns null when loading missing GLBs and disposes cache cleanly', async () => {
    const loaded = await loadArenaModel(ARENA_DIORAMA_ASSETS.temple_column_tall);
    expect(loaded).toBeNull();
    expect(() => disposeArenaModelCache()).not.toThrow();
  });

  it('locks the visual arena to the primary STONE temple until elemental dioramas are complete', () => {
    expect(LOCK_PRIMARY_TEMPLE_ARENA).toBe(true);
  });
});
