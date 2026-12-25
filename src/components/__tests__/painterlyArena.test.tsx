import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Vector2 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createMatch } from '@/engine';
import { LOCK_PRIMARY_TEMPLE_ARENA } from '../GameBoard';
import {
  Arena3DCanvas,
  ArenaCssFallback,
  SunMoonDial,
} from '../arena3d';
import { shouldUseTransparentStarterSurround } from '../arena3d/FieldBiomeTerrain3D';
import type { FlowUniforms } from '../arena3d/fieldFlowMaterial';
import { PAINTERLY_ARENA_URLS } from '../arena3d/painterlyAssets';

afterEach(() => {
  cleanup();
});

describe('Painterly Arena Assets & Reactive Fallback', () => {
  it('exposes all active painterly stone, sunlit temple, 2D backdrop, astrolabe, foliage, and winter vista assets', () => {
    expect(PAINTERLY_ARENA_URLS.stoneDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.stoneNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.astrolabeSeal).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.foliageDayCorner).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.foliageNightBlossom).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.foliageNightTree).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTabletopDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTabletopNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitCourtyardDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitCourtyardNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeWildflowersDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.templeWildflowersNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTempleBackdropDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.sunlitTempleBackdropNight).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.christmasVistaDay).toBeTruthy();
    expect(PAINTERLY_ARENA_URLS.christmasVistaNight).toBeTruthy();
  });

  it('renders theme-matched 2D temple backdrop and astrolabe in DAY and NIGHT fallback modes', () => {
    const { container, rerender } = render(
      <ArenaCssFallback
        timeOfDay="DAY"
        playerBiome="STONE"
        aiBiome="STONE"
        templeThemeId="default"
      />,
    );
    const dayImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.sunlitTempleBackdropDay);
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.astrolabeSeal);

    rerender(
      <ArenaCssFallback
        timeOfDay="NIGHT"
        playerBiome="STONE"
        aiBiome="STONE"
        templeThemeId="default"
      />,
    );
    const nightImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(nightImgs).toContain(PAINTERLY_ARENA_URLS.sunlitTempleBackdropNight);
    expect(nightImgs).toContain(PAINTERLY_ARENA_URLS.astrolabeSeal);

    // Active default theme (christmas) swaps 2D fallback imagery cleanly
    rerender(
      <ArenaCssFallback
        timeOfDay="DAY"
        playerBiome="STONE"
        aiBiome="STONE"
      />,
    );
    const xmasDayImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(xmasDayImgs).toContain(PAINTERLY_ARENA_URLS.christmasVistaDay);
    expect(container.firstElementChild?.getAttribute('data-temple-theme')).toBe('christmas');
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

    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(0),
        transparentBackdrop: true,
      }),
    ).toBe(true);

    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(0),
        transparentBackdrop: false,
      }),
    ).toBe(false);

    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(1),
      }),
    ).toBe(false);

    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'VOLCANO',
        flow: makeFlow(0),
      }),
    ).toBe(false);

    expect(
      shouldUseTransparentStarterSurround({
        topBiome: 'STONE',
        bottomBiome: 'STONE',
        flow: makeFlow(0),
        hideInlay: true,
      }),
    ).toBe(false);
  });

  it('locks the visual arena to the primary STONE temple', () => {
    expect(LOCK_PRIMARY_TEMPLE_ARENA).toBe(true);
  });
});
