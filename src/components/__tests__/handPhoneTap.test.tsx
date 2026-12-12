import { createMatch } from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import { fireEvent, render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HandFan } from '../HandFan';

const { viewport } = vi.hoisted(() => ({
  viewport: { width: 320, height: 568, isTouch: true, isMobile: true,
    isTablet: false, isPortrait: true, isCompactLandscape: false, isDesktop: false },
}));
vi.mock('@/hooks/useViewportMode', () => ({ useViewportMode: () => viewport, readViewportMode: () => viewport }));

afterEach(() => {
  cleanup();
  useGameStore.setState({ inspectedCard:null });
});

describe('Phone hand tap', () => {
  it.each([[320,568],[640,360],[844,390]])(
    'opens card details from a native tap without requiring a pointer-up listener at %ix%i',
    (width,height) => {
      Object.assign(viewport,{width,height,isPortrait:height>width,isCompactLandscape:width>height});
      const state=createMatch({playerDeckId:'red_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
      const hand=[{cardId:'dawn_squire',instanceId:'tap-card'}];
      const ui=render(<HandFan hand={hand} gameState={state}/>);
      expect(ui.container.querySelector('.phone-hand-track')).not.toBeNull();
      fireEvent.click(ui.getByRole('button',{name:/cost|ค่าร่าย/i}),{detail:1});
      expect(useGameStore.getState().inspectedCard).toEqual({
        cardId:'dawn_squire',instanceId:'tap-card',source:'HAND',ownerId:'player',
      });
    },
  );

  it.each([[320,568],[640,360],[844,390]])(
    'keeps excess cards in a single compact hand and every card remains available to inspect at %ix%i',
    (width,height) => {
      Object.assign(viewport,{width,height,isPortrait:height>width,isCompactLandscape:width>height});
      const state=createMatch({playerDeckId:'red_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
      const hand=Array.from({ length: 24 }, (_, index) => ({cardId:'dawn_squire',instanceId:`hand-card-${index}`}));
      const ui=render(<HandFan hand={hand} gameState={state}/>);
      const track=ui.container.querySelector<HTMLElement>('.phone-hand-track')!;
      expect(track.classList.contains('overflow-x-auto')).toBe(false);
      expect(track.classList.contains('snap-x')).toBe(false);
      expect(track.style.getPropertyValue('--hand-other-count')).toBe('23');
      expect(track.querySelectorAll('[data-hand-card]')).toHaveLength(24);
      const cards=ui.getAllByRole('button',{name:/cost|ค่าร่าย/i});
      for (const i of [0, 12, 23]) {
        fireEvent.click(cards[i],{detail:1});
        expect(useGameStore.getState().inspectedCard?.instanceId).toBe(`hand-card-${i}`);
      }
    },
  );

});
