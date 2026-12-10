import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMatch } from '@/engine';
import { Arena3DCanvas, ArenaCssFallback, SunMoonDial } from '../arena3d';
import { PAINTERLY_ARENA_URLS } from '../arena3d/painterlyAssets';

afterEach(() => {
  cleanup();
});

describe('Painterly Sky-Sanctuary Arena & Reactive Fallback', () => {
  it('exposes all 12 painterly stone, astrolabe, foliage, and sky-sanctuary assets', () => {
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
  });

  it('renders painterly sky-castle, corner foliage, and astrolabe in DAY and NIGHT fallback modes', () => {
    const { container, rerender } = render(
      <ArenaCssFallback timeOfDay="DAY" playerBiome="STONE" aiBiome="STONE" />,
    );
    const dayImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.skyCastleDay);
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.foliageDayCorner);
    expect(dayImgs).toContain(PAINTERLY_ARENA_URLS.astrolabeSeal);

    rerender(<ArenaCssFallback timeOfDay="NIGHT" playerBiome="STONE" aiBiome="STONE" />);
    const nightImgs = Array.from(container.querySelectorAll('img')).map((img) =>
      img.getAttribute('src'),
    );
    expect(nightImgs).toContain(PAINTERLY_ARENA_URLS.skyCastleNight);
    expect(nightImgs).toContain(PAINTERLY_ARENA_URLS.foliageNightBlossom);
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
});
