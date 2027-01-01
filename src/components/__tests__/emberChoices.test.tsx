import {afterEach,expect,it} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {getCardDef,type GameState} from '@/engine';
import {buildCardScenario,createCardPractice} from '@/engine/cardPractice';
import {placeMinionInSlot} from '@/engine/effects';
import {useGameStore} from '@/store/useGameStore';
import {EmberChoiceModal} from '../EmberChoiceModal';
import {EmberCardTags} from '../EmberCardTags';
const original=useGameStore.getState();
afterEach(()=>{cleanup();original.returnToLobby();useGameStore.setState(original);});
function setup(id:string,hp=25){
 const def=getCardDef(id);
 const practice=createCardPractice(id,77);
 if(def.retired)expect(practice).toBeNull(); // Archive fixture only: never re-enable public practice.
 const state=practice??buildCardScenario(def,77);const p=state.players.player;
 p.hero.hp=hp;p.maxManaPool.RED=p.manaPool.RED=30;
 useGameStore.setState({gameState:state,displayState:state,gameMode:'BOT',screen:'GAME',
  practiceCardId:id,isAnimating:false,emberChoice:null,interaction:{mode:'IDLE'}});
 return {state,instanceId:p.hand.find(c=>c.cardId===id)!.instanceId,store:useGameStore.getState()};
}
function renderState(state:GameState){return render(<EmberChoiceModal state={state}/>);}
it('offers optional Overheat and cancel leaves the card in hand',()=>{
 const {state,instanceId,store}=setup('dec13-ember-015');
 act(()=>store.selectHandCard(instanceId));renderState(state);
 expect(screen.getByRole('button',{name:'จ่าย 3 HP • เปิด Overheat'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'ร่ายปกติ ไม่เปิด Overheat'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ยกเลิก'}));
 expect(useGameStore.getState().gameState?.players.player.hand.some(c=>c.instanceId===instanceId)).toBe(true);
 expect(useGameStore.getState().emberChoice).toBeNull();
});
it.each([[true,22],[false,25]] as const)('casts Ashen Deathstorm with Overheat=%s',(pay,hp)=>{
 const {state,instanceId,store}=setup('dec13-ember-015');
 act(()=>store.selectHandCard(instanceId));renderState(state);
 fireEvent.click(screen.getByRole('button',{name:pay?'จ่าย 3 HP • เปิด Overheat':'ร่ายปกติ ไม่เปิด Overheat'}));
 const p=useGameStore.getState().gameState!.players.player;
 expect(p.hero.hp).toBe(hp);expect(p.hand.some(c=>c.instanceId===instanceId)).toBe(false);
});
it('offers Flame even when HP cannot cover Overheat',()=>{
 const {state,instanceId,store}=setup('dec13-ember-015',3);
 state.players.player.resources.RED=3;
 act(()=>store.selectHandCard(instanceId));renderState(state);
 expect((screen.getByRole('button',{name:'จ่าย 3 HP • เปิด Overheat'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'จ่าย 3 Flame • เปิด Overheat'}));
 const p=useGameStore.getState().gameState!.players.player;
 expect(p.hero.hp).toBe(3);expect(p.resources.RED).toBe(1); // One Flame gained after the red spell resolves.
});
it('does not offer to spend the last HP on Overheat',()=>{
 const {state,instanceId,store}=setup('dec13-ember-015',3);
 state.players.player.resources.RED=0;
 act(()=>store.selectHandCard(instanceId));
 expect(useGameStore.getState().emberChoice).toBeNull();
 expect(useGameStore.getState().gameState?.players.player.hero.hp).toBe(3);
});
it('requires enough explicit Spirit fuel to cover Red mana',()=>{
 const {state,instanceId,store}=setup('dec13-ember-011');const p=state.players.player;
 p.manaPool.RED=10;
 p.graveyard=[{instanceId:'knight',cardId:'dec13-ember-001'},{instanceId:'titan',cardId:'dec13-ember-008'},{instanceId:'other',cardId:'dec11-white-060'}];
 act(()=>store.playCardToBoard(instanceId,3));renderState(state);
 const confirm=screen.getByRole('button',{name:'ยืนยันและร่าย'}) as HTMLButtonElement;
 expect(confirm.disabled).toBe(true);
 expect(screen.queryByRole('button',{name:getCardDef('dec11-white-060').name})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:getCardDef('dec13-ember-001').name}));expect(confirm.disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:getCardDef('dec13-ember-008').name}));expect(confirm.disabled).toBe(false);
 fireEvent.click(confirm);expect(useGameStore.getState().gameState?.players.player.manaPool.RED).toBe(0);
});
it('shows the three imperial command options for five Flame at 8 HP',()=>{
 const id='dec13-ember-014',{state,store}=setup(id,8),p=state.players.player;
 p.board.fill(null);
 const m=placeMinionInSlot(state,'player',getCardDef(id),'emperor',3);
 m.enteredBoardAtTurn=state.turnNumber-1;m.summoningSickness=false;p.resources.RED=5;
 act(()=>store.activateAbility('MINION',m.instanceId,getCardDef(id).activatedAbility!.id));
 renderState(state);expect(screen.getByText(/ใช้ Flame 5/)).toBeTruthy();
 expect(screen.getAllByRole('button')).toHaveLength(4);
 expect((screen.getByRole('button',{name:'เรียกอัศวินเกราะลาวา (ไม่เปิด ETB)'}) as HTMLButtonElement).disabled).toBe(false);
});
it('displays new ranked tags without granting unrelated tags',()=>{
 render(<EmberCardTags card={getCardDef('dec13-ember-012')}/>);
 for(const label of ['Desperation 15','Detonate','Molten Armor 2'])expect(screen.getByText(label)).toBeTruthy();
 expect(screen.queryByText('Meltdown')).toBeNull();
});

it('new R73 Overheat only offers spendable HP, never Flame',()=>{
 const {state,instanceId,store}=setup('gbr-v2-red-073',25);
 state.players.player.resources.RED=20;
 act(()=>store.selectHandCard(instanceId));renderState(state);
 expect((screen.getByRole('button',{name:'จ่าย 4 Flame • เปิด Overheat'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'จ่าย 4 HP • เปิด Overheat'}));
 expect(useGameStore.getState().gameState?.players.player.hero.hp).toBe(21);
});
