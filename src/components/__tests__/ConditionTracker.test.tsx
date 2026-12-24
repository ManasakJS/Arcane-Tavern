import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,describe,expect,it} from 'vitest';
import {getCardDef,getCollectibleCards} from '@/engine/cardRegistry';
import {createCardPractice} from '@/engine/cardPractice';
import {applyDamage,resolveEffects,resolveWhiteEndTurn,placeMinionInSlot,healTarget,settleCoreWhitePacts} from '@/engine/effects';
import {projectStateForSeat} from '../../../server/projection';
import {ConditionTracker,getConditionTrackers,isTrackedConditionCard} from '../ConditionTracker';
afterEach(cleanup);
const fixture=()=>{const s=createCardPractice('dec11-white-043',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hero.hp=20;p.hero.armor=0;p.deck=[];p.hand=[];}return s;};
describe('public condition tracker',()=>{
 it('audits only the 20 currently playable sources, excluding retired and instant offers',()=>{
  const ids=getCollectibleCards().filter(isTrackedConditionCard).map(c=>c.id).sort();
  expect(ids).toEqual(['032','033','034','046','070','081','082','083','090','096','097','116','126','137','138','146'].map(n=>'core-white-v2-'+n).concat(['dec11-white-034','dec11-white-036','dec11-white-043','dec11-white-045']).sort());
 });
 it('counts both players’ global turns including the casting turn, updates and disappears after expiry',()=>{
  const s=fixture(),c=getCardDef('dec11-white-043');
  resolveEffects(s,'player',c,'covenant',undefined,[]);
  const view=render(<ConditionTracker state={s}/>);
  expect(screen.getByText(c.name)).toBeTruthy();
  expect(screen.getByText('0/3 เทิร์น')).toBeTruthy();
  resolveWhiteEndTurn(s,[]);s.turnNumber++;s.activePlayer='ai';
  view.rerender(<ConditionTracker state={s}/>);
  expect(screen.getByText('1/3 เทิร์น')).toBeTruthy();
  resolveWhiteEndTurn(s,[]);s.turnNumber++;s.activePlayer='player';
  view.rerender(<ConditionTracker state={s}/>);
  expect(screen.getByText('2/3 เทิร์น')).toBeTruthy();
  resolveWhiteEndTurn(s,[]);
  view.rerender(<ConditionTracker state={s}/>);
  expect(screen.queryByText(c.name)).toBeNull();
 });
 it('removes covenant immediately after real violation, not self damage',()=>{
  const s=fixture();resolveEffects(s,'ai',getCardDef('dec11-white-043'),'covenant',undefined,[]);
  applyDamage(s,'player',undefined,'test',{kind:'HERO',playerId:'player'},1,[]);
  expect(getConditionTrackers(s)).toHaveLength(1);
  applyDamage(s,'player',undefined,'test',{kind:'HERO',playerId:'ai'},1,[]);
  expect(getConditionTrackers(s)).toHaveLength(0);
 });
 it('shows actual heal progress and counts only the specified side turns',()=>{
  const s=fixture();resolveEffects(s,'player',getCardDef('core-white-v2-033'),'heal',undefined,[]);
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},1,[]);
  s.turnNumber++;s.activePlayer='ai';
  const row=getConditionTrackers(s)[0];
  expect(row).toMatchObject({side:'player',progress:1,goal:3,remaining:2,clock:'player'});
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},2,[]);
  expect(getConditionTrackers(s)).toHaveLength(0);
 });
 it('tracks each opponent and player pact separately for simultaneous peace',()=>{
  const s=fixture();resolveEffects(s,'player',getCardDef('dec11-white-034'),'peace',undefined,[]);
  expect(getConditionTrackers(s).map(r=>[r.side,r.remaining])).toEqual([['player',1],['ai',1]]);
  settleCoreWhitePacts(s,'player',[]);
  expect(getConditionTrackers(s).map(r=>r.side)).toEqual(['ai']);
 });
 it('tracks oath per creature and clears when creature leaves (including entire game over)',()=>{
  const s=fixture();const m=placeMinionInSlot(s,'ai',getCardDef('dec11-white-036'),'oath',0);
  expect(getConditionTrackers(s)[0]).toMatchObject({side:'ai',remaining:3,goal:3,progress:0});
  m.coreWhiteOath!.remaining=1;
  expect(getConditionTrackers(s)[0]).toMatchObject({progress:2,remaining:1});
  s.players.ai.board[0]=null;
  expect(getConditionTrackers(s)).toHaveLength(0);
  s.whiteCovenants=[{caster:'player',cardId:'dec11-white-043',throughTurn:s.turnNumber+2}];s.phase='GAME_OVER';
  expect(getConditionTrackers(s)).toHaveLength(0);
 });
 it('mirrors public side labels in PvP without exposing opponent hand contents',()=>{
  const s=fixture();resolveEffects(s,'player',getCardDef('core-white-v2-033'),'heal',undefined,[]);
  const normal=getConditionTrackers(projectStateForSeat(s,'player'))[0];
  const mirrored=getConditionTrackers(projectStateForSeat(s,'ai'))[0];
  expect(normal).toMatchObject({side:'player',clock:'player',remaining:3});
  expect(mirrored).toMatchObject({side:'ai',clock:'ai',remaining:3});
 });
 it('shows targeted attack sentence and a priest survival trial only on the battlefield',()=>{
  const s=fixture();const m=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'target',0);
  resolveEffects(s,'player',getCardDef('core-white-v2-046'),'sentence',{kind:'MINION',instanceId:m.instanceId},[]);
  resolveEffects(s,'player',getCardDef('core-white-v2-083'),'priest',undefined,[]);
  expect(getConditionTrackers(s)).toEqual(expect.arrayContaining([
   expect.objectContaining({cardId:'core-white-v2-046',side:'ai',remaining:1,targetId:'target'}),
   expect.objectContaining({cardId:'core-white-v2-083',side:'player',remaining:2})
  ]));
  s.players.ai.board[0]=null;s.players.player.board.fill(null);
  expect(getConditionTrackers(s)).toHaveLength(0);
 });

 it('shows remaining Frostwater waves for either seat and removes the tracker when completed',()=>{
  const s=fixture();resolveEffects(s,'ai',getCardDef('gbr-v2-blue-153'),'frostwater',undefined,[]);
  const view=render(<ConditionTracker state={s}/>);
  expect(screen.getByText('มหาวิบัติพายุดาบเหมันต์วารี')).toBeTruthy();
  expect(screen.getByText('1/7 ระลอก')).toBeTruthy();
  s.players.ai.scheduledBlueEffects![0].turns=1;
  view.rerender(<ConditionTracker state={s}/>);
  expect(screen.getByText('6/7 ระลอก')).toBeTruthy();
  s.players.ai.scheduledBlueEffects=[];
  view.rerender(<ConditionTracker state={s}/>);
  expect(screen.queryByText('มหาวิบัติพายุดาบเหมันต์วารี')).toBeNull();
 });

});

it('shows public Gray AFK and appointments with progress per owner, including the ready blast',()=>{
 const s=fixture();
 s.players.player.grayV2AfkJobs=[{kind:'BLAST',remaining:2,sourceInstanceId:'blast'},{kind:'ARMOR',remaining:1,sourceInstanceId:'armor'}];
 s.players.ai.grayV2SlotJobs=[{slot:2,dueTurn:s.turnNumber+4,cardId:'gray-v2-104'}];
 expect(getConditionTrackers(s)).toEqual(expect.arrayContaining([
  expect.objectContaining({cardId:'gray-v2-118',progress:1,remaining:2,side:'player'}),
  expect.objectContaining({cardId:'gray-v2-119',progress:2,remaining:1,side:'player'}),
  expect.objectContaining({cardId:'gray-v2-104',progress:0,remaining:2,side:'ai'}),
 ]));
 const mirrored=getConditionTrackers(projectStateForSeat(s,'ai'));
 expect(mirrored).toContainEqual(expect.objectContaining({cardId:'gray-v2-118',side:'ai',progress:1}));
 s.players.player.grayV2AfkJobs=[];s.players.ai.grayV2SlotJobs=[];
 expect(getConditionTrackers(s)).toHaveLength(0);
});
