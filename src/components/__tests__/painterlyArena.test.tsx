import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMatch } from '@/engine';
import { Arena3DCanvas, ArenaCssFallback } from '../arena3d';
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
});
