import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMatch,dispatchAction,type GameState} from '@/engine';
import {grayV2TimelineOptions,type GrayV2TimelinePower} from '@/engine/grayV2Timeline';
import {LocaleProvider,localeKey} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {projectStateForSeat} from '../../../server/projection';
import {BoardKeepChoiceModal} from '../BoardKeepChoiceModal';
import {ConditionTracker,getConditionTrackers} from '../ConditionTracker';

const original=useGameStore.getState();
afterEach(()=>{cleanup();localStorage.removeItem(localeKey);act(()=>useGameStore.setState(original,true));});

function timelineSetup():GameState{
 const ids=Array(39).fill('gray-v2-012').concat('gray-v2-155');
 let state=createMatch({playerDeckId:'gray-timeline',aiDeckId:'gray-timeline',aiDifficulty:'hard',playerColor:'GRAY',aiColor:'GRAY',playerDeckCardIds:ids,aiDeckCardIds:ids,seed:26}).state;
 for(const seat of ['player','ai'] as const)state=dispatchAction(state,{type:'CONFIRM_MULLIGAN',playerId:seat,replaceInstanceIds:[]}).state;
 while(state.pendingBoardKeepChoice?.playerId==='ai'){
  const pending=state.pendingBoardKeepChoice;
  state=dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[pending.eligibleInstanceIds![0]]}).state;
 }
 return state;
}

function assign(state:GameState,power:GrayV2TimelinePower){
 return dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[power]}).state;
}

describe('Sacred Timeline choice details',()=>{
 it('explains all four effects for the real first assignment and preserves the selected outcome',()=>{
  let state=timelineSetup();
  expect(state.pendingBoardKeepChoice?.outcome).toBe('GRAY_V2_TIMELINE_SETUP');
  const resolve=vi.fn((powers:string[])=>{state=assign(state,powers[0] as GrayV2TimelinePower);});
  act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
  render(<BoardKeepChoiceModal state={state}/>);
  expect(screen.getByRole('heading',{name:/11:15/})).toBeTruthy();
  expect(screen.getByText('เลือก 1 พลัง · 0/1')).toBeTruthy();
  const buttons=screen.getAllByRole('button');
  const roar=buttons.find(b=>b.textContent?.includes('เสียงคำรามแห่งมังกรเวลา'))!;
  expect(roar.textContent).toContain('+2/+2');
  expect(roar.textContent).toContain('ถาวร');
  const jester=buttons.find(b=>b.textContent?.includes('เทพแห่งตัวตลกเส้นเวลา'))!;
  expect(jester.textContent).toContain('อย่างละ 1 ใบ');
  expect(jester.textContent).toContain('ค่าร่าย 1');
  const idle=buttons.find(b=>b.textContent?.includes('เทพกาลเวลาที่ไม่เล่นเวลา'))!;
  expect(idle.textContent).toContain('3 ใบ');
  expect(idle.textContent).toContain('ไม่รวม Legendary');
  const giants=buttons.find(b=>b.textContent?.includes('เส้นเวลาผันผวน'))!;
  expect(giants.textContent).toContain('1–3 ตัว');
  expect(giants.textContent).toContain('เกราะ 3–5');
  fireEvent.click(roar);
  fireEvent.click(screen.getByRole('button',{name:'ยืนยันการเลือก'}));
  expect(state.players.player.grayV2Timeline?.powers).toEqual(['ROAR']);
 });
 it('shows previous assignments and updates available effects to the actual second stage',()=>{
  const state=assign(timelineSetup(),'ROAR');
  render(<BoardKeepChoiceModal state={state}/>);
  expect(screen.getByRole('heading',{name:/7:30/})).toBeTruthy();
  const assigned=screen.getByRole('list',{name:'พลังที่กำหนดแล้ว'});
  expect(assigned.textContent).toContain('11:15');
  expect(assigned.textContent).toContain('+2/+2');
  const buttons=screen.getAllByRole('button');
  expect(buttons.some(b=>b.textContent?.includes('เสียงคำรามแห่งมังกรเวลา'))).toBe(false);
  expect(buttons.find(b=>b.textContent?.includes('เทพแห่งตัวตลกเส้นเวลา'))?.textContent).toContain('อย่างละ 2 ใบ');
  expect(buttons.find(b=>b.textContent?.includes('เทพกาลเวลาที่ไม่เล่นเวลา'))?.textContent).toContain('4 ใบ');
  expect(buttons.find(b=>b.textContent?.includes('เส้นเวลาผันผวน'))?.textContent).toContain('เกราะ 4–6');
 });
 it('uses the third-stage buff and giant ranges at 3:45',()=>{
  const state=assign(assign(timelineSetup(),'JESTER'),'IDLE');
  render(<BoardKeepChoiceModal state={state}/>);
  expect(screen.getByRole('heading',{name:/3:45/})).toBeTruthy();
  const buttons=screen.getAllByRole('button');
  expect(buttons.find(b=>b.textContent?.includes('เสียงคำรามแห่งมังกรเวลา'))?.textContent).toContain('+4/+4');
  const giants=buttons.find(b=>b.textContent?.includes('เส้นเวลาผันผวน'))!;
  expect(giants.textContent).toContain('3–5 ตัว');
  expect(giants.textContent).toContain('เกราะ 5–7');
 });
 it.each(['ROAR','JESTER','IDLE','GIANTS'] as const)('explains the stronger last-stage %s in English',power=>{
  let state=timelineSetup();
  for(const prior of grayV2TimelineOptions.filter(o=>o.id!==power))state=assign(state,prior.id);
  localStorage.setItem(localeKey,'en');
  render(<LocaleProvider><BoardKeepChoiceModal state={state}/></LocaleProvider>);
  expect(screen.getByRole('heading',{name:/0:45/})).toBeTruthy();
  expect(screen.getByText('Choose one power · 0/1')).toBeTruthy();
  const button=screen.getByRole('button',{name:new RegExp(grayV2TimelineOptions.find(o=>o.id===power)!.en)});
  const detail={ROAR:'+5/+5',JESTER:'1 Legendary',IDLE:'6 random cards',GIANTS:'5–7 allied creatures'}[power];
  expect(button.textContent).toContain(detail);
  if(power==='GIANTS')expect(button.textContent).toContain('6–8 armor');
  if(power==='JESTER')expect(button.textContent).toContain('cost 1');
  if(power==='IDLE')expect(button.textContent).toContain('Legendary possible');
 });
 it('does not reveal another seat’s unfinished choices',()=>{
  const state=timelineSetup();
  state.pendingBoardKeepChoice={...state.pendingBoardKeepChoice!,playerId:'ai',casterId:'ai'};
  render(<BoardKeepChoiceModal state={state}/>);
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(screen.getByRole('dialog').textContent).not.toContain('เสียงคำรามแห่งมังกรเวลา');
  expect(screen.getByRole('dialog').textContent).not.toContain('ถาวร');
 });
 it('tracks the next assigned effect with stage values only for its controller, and not as turns',()=>{
  const state=timelineSetup();
  delete state.pendingBoardKeepChoice;
  state.players.player.grayV2Timeline={powers:['ROAR','GIANTS','JESTER','IDLE'],fired:1};
  state.players.ai.grayV2Timeline={powers:['GIANTS','ROAR','IDLE','JESTER'],fired:0};
  const own=getConditionTrackers(state).filter(r=>r.cardId==='gray-v2-155');
  expect(own).toHaveLength(1);
  expect(own[0]).toMatchObject({side:'player',progress:1,goal:4,remaining:3});
  const {rerender}=render(<ConditionTracker state={state}/>);
  const tracker=screen.getByRole('article');
  expect(tracker.textContent).toContain('7:30');
  expect(tracker.textContent).toContain('เกราะ 4–6');
  expect(tracker.textContent).toContain('1/4 พลัง');
  expect(tracker.textContent).not.toContain('1/4 เทิร์น');
  expect(tracker.textContent).not.toContain('เหลือ 3 เทิร์น');
  const opponentView=projectStateForSeat(state,'ai');
  expect(opponentView.players.ai.grayV2Timeline).toBeUndefined();
  expect(getConditionTrackers(opponentView).filter(r=>r.cardId==='gray-v2-155')).toEqual([expect.objectContaining({side:'player',progress:0})]);
  state.players.player.grayV2Timeline.fired=4;
  rerender(<ConditionTracker state={state}/>);
  expect(screen.queryByRole('article')).toBeNull();
 });
});
