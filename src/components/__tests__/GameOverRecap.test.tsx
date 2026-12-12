// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameOverModal } from '@/components/GameOverModal';
import { createMatch } from '@/engine';
import { LocaleProvider } from '@/i18n/Locale';
import * as matchRecap from '@/store/matchRecap';
import { useGameStore } from '@/store/useGameStore';

afterEach(() => {
  cleanup();
  useGameStore.setState({ recapLog: [], gameMode:'BOT', pveActiveNpcId:null, pveLastResult:null });
  vi.restoreAllMocks();
});

describe('post-match screen recap', () => {
  it('starts collapsed, opens a turning point’s card details, and keeps the original match actions', () => {
    const { state } = createMatch({ playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:'hard', seed:4 });
    useGameStore.setState({
      gameMode:'BOT',
      recapLog:[{id:'one',turn:5,kind:'damage',side:'player',heroSide:'ai',amount:6,cardId:'lightning_bolt'}],
    });
    const { unmount }=render(<LocaleProvider><GameOverModal gameState={{...state,phase:'GAME_OVER',winner:'PLAYER_WIN'}} /></LocaleProvider>);
    const button=screen.getByRole('button',{name:/สรุปจุดเปลี่ยน|Match turning points/});
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(screen.getByText(/เทิร์น 5|Turn 5/)).toBeTruthy();
    const detailButton=within(screen.getByRole('region',{name:/สรุปจุดเปลี่ยน|Match turning points/}))
      .getAllByRole('button',{name:/ดูการ์ด|View card/})[0];
    fireEvent.click(detailButton);
    expect(screen.getByRole('dialog',{name:/สายฟ้า|Lightning Bolt/})).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'),{key:'Escape'});
    expect(screen.queryByRole('dialog',{name:/สายฟ้า|Lightning Bolt/})).toBeNull();
    expect(screen.getByRole('button',{name:/เล่นซ้ำเด็คเดิม|Rematch/})).toBeTruthy();
    unmount();
  });

  it('does not fabricate a highlight if the match has no usable public events', () => {
    const { state } = createMatch({ playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:'hard',seed:4 });
    render(<LocaleProvider><GameOverModal gameState={{ ...state, phase:'GAME_OVER', winner:'AI_WIN', endReason:'CONCEDE' }} /></LocaleProvider>);
    act(() => fireEvent.click(screen.getByRole('button',{name:/สรุปจุดเปลี่ยน|Match turning points/})));
    expect(screen.getByText(/ยังไม่มีจุดเปลี่ยน|No turning points recorded/)).toBeTruthy();
  });
});


it('settles PvE results without cinematic particles or initial recap calculation', () => {
  const { state } = createMatch({ playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:'hard', seed:4 });
  const summarize = vi.spyOn(matchRecap, 'summarizeMatch');
  useGameStore.setState({
    pveActiveNpcId:'white-10',
    pveLastResult:{npcId:'white-10', won:true, advanced:true, goldAwarded:100},
    recapLog:[{id:'one',turn:5,kind:'damage',side:'player',heroSide:'ai',amount:6}],
  });
  const { container } = render(<LocaleProvider><GameOverModal gameState={{...state,
    phase:'GAME_OVER', winner:'PLAYER_WIN', pveObjective:{id:'white-10',kind:'duel',label:'Clear',description:'Clear',progress:1,goal:1,elapsedAiTurns:0,status:'WON'}
  }} /></LocaleProvider>);
  expect(container.querySelector('.match-end-overlay')?.getAttribute('data-pve-result')).toBe('true');
  expect(container.querySelector('.match-end-motes')).toBeNull();
  expect(screen.getByText(/รางวัลเคลียร์บทครั้งแรก/)).toBeTruthy();
  expect(summarize).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:/สรุปจุดเปลี่ยน/}));
  expect(summarize).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/เทิร์น 5/)).toBeTruthy();
});
