import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMatch,getCardDef,placeMinionInSlot,type GameState} from '@/engine';
import {LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {BoardKeepChoiceModal} from '../BoardKeepChoiceModal';

const original = useGameStore.getState();
afterEach(() => act(() => useGameStore.setState(original,true)));

function stateFor(playerId:'ai'|'player'):GameState {
  const {state} = createMatch({playerDeckId:'green_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:8});
  state.phase='PLAYING';
  state.pendingBoardKeepChoice={casterId:'ai',playerId,sourceInstanceId:'source',limit:3,
    outcome:'BOUNCE',opponentMustMaximize:true};
  for(let i=0;i<4;i++) placeMinionInSlot(state,'player',getCardDef('squire_token'),'player'+i,i);
  return state;
}

describe('Board keep modal', () => {
  it('confirms only maximum valid selection and cannot Escape', () => {
    const resolve = vi.fn();
    act(() => useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    render(<LocaleProvider><BoardKeepChoiceModal state={stateFor('player')}/></LocaleProvider>);
    const modal=screen.getByRole('dialog');
    const cancelEvent=new Event('cancel',{cancelable:true,bubbles:true});
    expect(modal.dispatchEvent(cancelEvent)).toBe(false);
    const choices=screen.getAllByRole('button');
    const confirm=choices[4] as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    choices.slice(0,3).forEach(button => fireEvent.click(button));
    expect(confirm.disabled).toBe(false);
    expect((choices[3] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(confirm);
    expect(resolve).toHaveBeenCalledWith(['player0','player1','player2']);
  });

  it('only exposes waiting copy when the other seat chooses', () => {
    render(<LocaleProvider><BoardKeepChoiceModal state={stateFor('ai')}/></LocaleProvider>);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
  it('shows the actual damage and explains that it follows both choices', () => {
    const state=stateFor('player');
    state.pendingBoardKeepChoice={...state.pendingBoardKeepChoice!, outcome:'DAMAGE_UNSELECTED', damage:8};
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    expect(screen.getByText(/หลังทั้งสองฝั่งเลือกแล้ว.*8 หน่วย|After both sides choose.*8 damage/)).toBeTruthy();
  });

});
