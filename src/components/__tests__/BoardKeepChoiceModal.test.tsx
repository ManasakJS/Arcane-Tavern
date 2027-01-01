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
  it('Cook shows live good/junk counts, rejects one good ingredient, then accepts two',()=>{
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    const state=stateFor('player'),hand=[{cardId:'dec11-white-057',instanceId:'tofu-a'},{cardId:'tofu-campaign-072',instanceId:'tofu-b'},{cardId:'squire_token',instanceId:'junk'}];
    state.players.player.hand=hand;
    state.pendingBoardKeepChoice={playerId:'player',casterId:'player',sourceInstanceId:'kitchen',casterCardId:'tofu-campaign-009',outcome:'GRAY_V2_PICK',limit:3,privateCards:hand,tofuPick:'COOK'};
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    const [a,b,junk,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
    expect(submit.disabled).toBe(false); // cancel before consuming
    fireEvent.click(a);expect(submit.disabled).toBe(true);
    fireEvent.click(junk);expect(submit.disabled).toBe(true);
    fireEvent.click(b);expect(submit.disabled).toBe(false);
    expect(screen.getByText(/33%/)).toBeTruthy();
    fireEvent.click(submit);expect(resolve).toHaveBeenCalledWith(['tofu-a','junk','tofu-b']);
  });

  it('allows one to four Valkarian discards and previews exact printed-cost HP',()=>{
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    const state=stateFor('player'), hand=Array.from({length:5},(_,i)=>({cardId:'gbr-v2-red-017',instanceId:'vhand'+i}));
    state.players.player.hand=hand;
    state.pendingBoardKeepChoice={playerId:'player',casterId:'player',sourceInstanceId:'valkarian',casterCardId:'gbr-v2-red-124',outcome:'GBR_RED_VALKARIAN_HAND',limit:4,privateCards:hand};
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    expect(screen.getByText(/เลือกทิ้งการ์ดบนมือ 1–4 ใบ|Discard 1–4 cards from hand/)).toBeTruthy();
    const buttons=screen.getAllByRole('button') as HTMLButtonElement[], submit=buttons[5];
    expect(submit.disabled).toBe(true);
    fireEvent.click(buttons[0]);expect(submit.disabled).toBe(false);
    buttons.slice(1,4).forEach(b=>fireEvent.click(b));
    expect(submit.disabled).toBe(false);expect(buttons[4].disabled).toBe(true);
    expect(screen.getByText(new RegExp('\\+0/\\+'+4*getCardDef(hand[0].cardId).cost+' '))).toBeTruthy();
    buttons.slice(1,4).forEach(b=>fireEvent.click(b));
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);expect(resolve).toHaveBeenCalledWith([hand[0].instanceId]);
  });

  it('shows the actual Jurassic Field payment outcomes without NaN and submits the exact key',()=>{
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    const state=stateFor('player'), options=['time','hand','fossil'];
    state.pendingBoardKeepChoice={playerId:'player',casterId:'player',sourceInstanceId:'field',casterCardId:'million-year-003',
      outcome:'GRAY_MODE_CHOICE',limit:1,casterMustMaximize:true,opponentMustMaximize:true,eligibleInstanceIds:options,
      myr:{owner:'player',cardId:'million-year-003',source:'field',kind:'field-action',options}};
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    const [time,hand,fossil,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
    expect(time.textContent).toMatch(/45 วินาที|45 seconds/);
    expect(time.textContent).toMatch(/เร่งไข่ฝ่ายเรา|advance every owned egg/);
    expect(hand.textContent).toMatch(/ทรัพยากรเขียว 10|10 Green resources/);
    expect(hand.textContent).toMatch(/\+1\/\+1/);
    expect(hand.textContent).toContain('60%');
    expect(fossil.textContent).toMatch(/1–4.*5–6/);
    expect(screen.queryByText(/NaN/)).toBeNull();
    expect(submit.disabled).toBe(true);
    fireEvent.click(hand);fireEvent.click(submit);
    expect(resolve).toHaveBeenCalledWith(['hand']);
  });

  it('shows exactly one enemy target for a summoned Vampire Attendant ETB',()=>{
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    const state=stateFor('player');
    state.pendingBoardKeepChoice={playerId:'player',casterId:'player',sourceInstanceId:'attendant1',
      casterCardId:'ccr-black-022',outcome:'MANOR_MARK_THREE',limit:1,casterMustMaximize:true,eligibleInstanceIds:['enemy0','enemy1']};
    for(let i=0;i<2;i++)placeMinionInSlot(state,'ai',getCardDef('squire_token'),'enemy'+i,i);
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    expect(screen.getByText(/ETB คนรับใช้แวมไพร์: เลือกศัตรู 1 ตัว|Vampire Attendant ETB: choose one enemy creature/)).toBeTruthy();
    const [one,two,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
    expect(submit.disabled).toBe(true);
    fireEvent.click(one);expect(two.disabled).toBe(true);expect(submit.disabled).toBe(false);
    fireEvent.click(submit);expect(resolve).toHaveBeenCalledWith(['enemy0']);
  });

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

  it('selects grave cards by instance and permits 0 or several, never board slots', () => {
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    const state=stateFor('player');
    state.pendingBoardKeepChoice={playerId:'player',casterId:'player',sourceInstanceId:'spell',
      outcome:'HYDRA_GRAVE',limit:2,eligibleInstanceIds:['g1','g2']};
    state.players.player.graveyard=[
      {cardId:'dec11-grn-hydra-one-head',instanceId:'g1'},
      {cardId:'dec11-grn-hydra-one-head',instanceId:'g2'},
      {cardId:'glo-grn-007',instanceId:'other'},
    ];
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    const [one,two,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(submit.disabled).toBe(false);
    fireEvent.click(one);fireEvent.click(two);fireEvent.click(one);
    fireEvent.click(submit);
    expect(resolve).toHaveBeenCalledWith(['g2']);
  });

  it('shows distinct illustrated coin options and submits the chosen face unchanged', () => {
    const resolve=vi.fn();
    act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
    const state=stateFor('player');
    state.pendingBoardKeepChoice={playerId:'player',casterId:'player',sourceInstanceId:'coin',
      casterCardId:'gbr-v2-red-134',outcome:'GRAY_MODE_CHOICE',limit:1,casterMustMaximize:true,opponentMustMaximize:true,eligibleInstanceIds:['gbr-heads','gbr-tails']};
    render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
    const [head,tail,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
    expect(head.querySelector('img')?.getAttribute('src')).toContain('fate-coin-heads');
    expect(tail.querySelector('img')?.getAttribute('src')).toContain('fate-coin-tails');
    expect(submit.disabled).toBe(true);
    fireEvent.click(tail);fireEvent.click(submit);
    expect(resolve).toHaveBeenCalledWith(['gbr-tails']);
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
