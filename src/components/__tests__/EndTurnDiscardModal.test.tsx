import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMatch,dispatchAction,type GameState} from '@/engine';
import {LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {DrawHandChoiceModal} from '../DrawHandChoiceModal';

vi.mock('../CardView',()=>({CardView:()=>null}));
const original=useGameStore.getState();
afterEach(()=>act(()=>useGameStore.setState(original,true)));
function ending(owner:'player'|'ai') {
  const s=createMatch({playerDeckId:'white_deck',aiDeckId:'gray_deck',aiDifficulty:'normal',seed:8}).state;
  Object.assign(s,{phase:'PLAYING',activePlayer:owner,turnStep:'MAIN_2'});
  s.players[owner].hand=Array.from({length:13},(_,i)=>({instanceId:'held-'+i,cardId:'dawn_squire'}));
  return dispatchAction(s,{type:'END_TURN',playerId:owner}).state;
}
function show(s:GameState) {
  return render(<LocaleProvider><DrawHandChoiceModal state={s}/></LocaleProvider>);
}
describe('End-turn discard dialog',()=>{
  it('player must select exactly the requested count and can deselect a duplicate-name instance',()=>{
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveDrawHandChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    show(ending('player'));
    const dialog=screen.getByRole('dialog');
    expect(dialog.dispatchEvent(new Event('cancel',{cancelable:true,bubbles:true}))).toBe(false);
    expect(screen.getByText(/เลือกทิ้ง 3 ใบ ให้เหลือ 10 ใบ|Discard 3 cards to keep 10/)).toBeTruthy();
    const buttons=screen.getAllByRole('button');
    expect(buttons).toHaveLength(14);
    const confirm=buttons[13] as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(buttons[0]);fireEvent.click(buttons[1]);fireEvent.click(buttons[2]);
    expect(confirm.disabled).toBe(false);
    fireEvent.click(buttons[3]);
    expect(buttons[3].getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(buttons[0]);fireEvent.click(buttons[12]);
    fireEvent.click(confirm);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(['held-1','held-2','held-12']);
  });

  it('renders a generic waiting view for the other player',()=>{
    show(ending('ai'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
