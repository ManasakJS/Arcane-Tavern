import {afterEach,expect,it} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {createCardPractice} from '@/engine/cardPractice';
import {getCardDef} from '@/engine';
import {placeMinionInSlot} from '@/engine/effects';
import {useGameStore} from '@/store/useGameStore';
import {TimeCastPicker} from '../TimeCastPicker';
import {TimeBellReadout,TimeDragonWakeReadout,TimeFlowerResult,TimeTaxReadout,TimeTravelerReadout} from '../TimeWaveReadouts';
const original=useGameStore.getState();
afterEach(()=>{cleanup();original.returnToLobby();useGameStore.setState(original);});
function setup(id:string){
 const state=createCardPractice(id,77)!;
 state.players.player.manaPool.GRAY=state.players.player.maxManaPool.GRAY=20;
 useGameStore.setState({gameState:state,displayState:state,gameMode:'BOT',screen:'GAME',
   practiceCardId:id,isAnimating:false,timeCastPicker:null,interaction:{mode:'IDLE'}});
 return {state,instanceId:state.players.player.hand.find(c=>c.cardId===id)!.instanceId,store:useGameStore.getState()};
}
it('requires a face and valid seconds before casting the active time wager',()=>{
 const {state,instanceId,store}=setup('gray-v2-154');
 act(()=>store.selectHandCard(instanceId));render(<TimeCastPicker state={state}/>);
 const confirm=screen.getByRole('button',{name:'ยืนยันและร่าย'}) as HTMLButtonElement;
 expect(confirm.disabled).toBe(true);
 fireEvent.change(screen.getByRole('spinbutton'),{target:{value:'7'}});
 fireEvent.click(screen.getByRole('button',{name:'หัว'}));
 expect(confirm.disabled).toBe(false);
 fireEvent.click(confirm);
 const next=useGameStore.getState().gameState!;
 expect(next.players.player.hand.some(c=>c.instanceId===instanceId)).toBe(false);
 expect(Math.abs(next.clock.remainingMs.player-state.clock.remainingMs.player)).toBe(7000);
});
it('allows the wager field to be cleared and re-entered without restoring 1',()=>{
 const {state,instanceId,store}=setup('gray-v2-154');
 act(()=>store.selectHandCard(instanceId));render(<TimeCastPicker state={state}/>);
 const field=screen.getByRole('spinbutton') as HTMLInputElement;
 const confirm=screen.getByRole('button',{name:'ยืนยันและร่าย'}) as HTMLButtonElement;
 fireEvent.click(screen.getByRole('button',{name:'หัว'}));
 expect(field.value).toBe('1');
 expect(field.max).toBe('360');
 fireEvent.change(field,{target:{value:''}});
 expect(field.value).toBe('');
 fireEvent.blur(field);
 expect(field.value).toBe('');
 expect(confirm.disabled).toBe(true);
 fireEvent.change(field,{target:{value:'25'}});
 expect(field.value).toBe('25');
 expect(confirm.disabled).toBe(false);
 fireEvent.click(confirm);
 expect(Math.abs(useGameStore.getState().gameState!.clock.remainingMs.player-state.clock.remainingMs.player)).toBe(25000);
});
it('caps typed wagers at the current available seconds and never silently submits a stale amount',()=>{
 const {state,instanceId,store}=setup('gray-v2-154');
 state.clock.remainingMs.player=18900;
 act(()=>store.selectHandCard(instanceId));
 const view=render(<TimeCastPicker state={state}/>);
 const field=screen.getByRole('spinbutton') as HTMLInputElement;
 const confirm=screen.getByRole('button',{name:'ยืนยันและร่าย'}) as HTMLButtonElement;
 expect(field.max).toBe('18');
 fireEvent.click(screen.getByRole('button',{name:'หัว'}));
 fireEvent.change(field,{target:{value:'999'}});
 expect(field.value).toBe('18');
 expect(confirm.disabled).toBe(false);
 state.clock.remainingMs.player=12900;
 view.rerender(<TimeCastPicker state={{...state}}/>);
 expect(field.max).toBe('12');
 expect(confirm.disabled).toBe(true);
 fireEvent.change(field,{target:{value:''}});
 fireEvent.change(field,{target:{value:'12'}});
 expect(confirm.disabled).toBe(false);
 fireEvent.change(field,{target:{value:'0'}});
 expect(field.value).toBe('0');
 expect(confirm.disabled).toBe(true);
 fireEvent.change(field,{target:{value:'8.5'}});
 expect(confirm.disabled).toBe(true);
});
it('accepts a watch prediction and never needs a number',()=>{
 const {state,instanceId,store}=setup('dec13-time-012');
 act(()=>store.selectHandCard(instanceId));render(<TimeCastPicker state={state}/>);
 expect(screen.queryByRole('spinbutton')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'มากกว่า 45 วินาที'}));
 fireEvent.click(screen.getByRole('button',{name:'ยืนยันและร่าย'}));
 expect(useGameStore.getState().gameState?.players.player.timeJobs?.find(j=>j.kind==='WATCH')).toMatchObject({guess:'OVER'});
});
it('displays the exact rolled Flower resources, Bell number, Tax reserve and traveler refund',()=>{
 render(<><TimeFlowerResult card={{cardId:'dec13-time-020',instanceId:'flower',timeFlower:{color:'BLUE',amount:3}}}/>
 <TimeBellReadout target={5}/><TimeTaxReadout seconds={24}/>
 <TimeTravelerReadout amount={4}/></>);
 expect(screen.getByLabelText('ผลดอกไม้รอบนี้: หยดน้ำ +3')).toBeTruthy();
 expect(screen.getByLabelText('ระฆังเวลา: เทิร์นนี้ต้องเล่น 5 ใบ')).toBeTruthy();
 expect(screen.getByLabelText('เวลาภาษีสะสม 24/60 วินาที')).toBeTruthy();
 expect(screen.getByLabelText('ร่ายฟรี: คืน Max Mana เทา 4 และรับมานาเทาชั่วคราว 4')).toBeTruthy();
});
it('shows the correct manual dragon chance and awakened state',()=>{
 const {state}=setup('dec13-time-007');
 state.players.player.board[3]=null;
 const m=placeMinionInSlot(state,'player',getCardDef('dec13-time-007'),'testdragon',3);
 m.timeDragonFailedAttempts=2;
 const view=render(<TimeDragonWakeReadout minion={m}/>);
 expect(screen.getByLabelText('ยังหลับ • โอกาสปลุกด้วยสกิล 2%')).toBeTruthy();
 m.timeDragonAwake=true;
 view.rerender(<TimeDragonWakeReadout minion={m}/>);
 expect(screen.getByLabelText('มังกรตื่นแล้ว')).toBeTruthy();
});
