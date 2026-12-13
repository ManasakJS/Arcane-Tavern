import {act,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {createMatch,getCardDef,placeMinionInSlot} from '@/engine';
import {LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {BoardKeepChoiceModal} from '../BoardKeepChoiceModal';

const original = useGameStore.getState();
afterEach(() => act(() => useGameStore.setState(original,true)));

it('offers one switchable Excalibur choice and lists only enemy legendary targets',()=>{
  const {state}=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:21});
  state.pendingBoardKeepChoice={casterId:'player',playerId:'player',sourceInstanceId:'sword',casterCardId:'dec13-midas-037',
    limit:1,outcome:'EXCALIBUR_CHOICE',casterMustMaximize:true};
  placeMinionInSlot(state,'player',getCardDef('dec13-midas-036'),'friendly',1);
  placeMinionInSlot(state,'ai',getCardDef('glo-yel-010'),'normal',1);
  placeMinionInSlot(state,'ai',getCardDef('dec13-midas-036'),'enemy',2);
  const resolve=vi.fn();
  act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
  render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
  const [wave,target,confirm]=screen.getAllByRole('button') as HTMLButtonElement[];
  expect(screen.getAllByRole('button')).toHaveLength(3);
  expect(confirm.disabled).toBe(true);
  expect(target.getAttribute('aria-label')).toContain('#3');
  fireEvent.click(wave);
  expect(wave.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(target);
  expect(wave.getAttribute('aria-pressed')).toBe('false');
  expect(target.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(confirm);
  expect(resolve).toHaveBeenCalledWith(['enemy']);
});
