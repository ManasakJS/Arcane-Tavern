import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {VAMPIRE_MANOR_ID,planManorEntry,planManorResult,drawVampireManor,manorDuration} from '../vampireManor';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='VAMPIRE_MANOR_RESOLVED');
const other=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const anchors={hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),slot:(s:PlayerId,i:number)=>({x:160+i*100,y:s==='player'?460:180}),field:()=>({x:850,y:460}),draw:(s:PlayerId)=>({x:480,y:s==='player'?650:50})};
function fixture(side:PlayerId,occupied=0,hp=20){
 const s=buildCardScenario(getCardDef(VAMPIRE_MANOR_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.graveyard=[];p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.deck=[];}
 const p=s.players[side];p.hero.hp=hp;p.field={cardId:VAMPIRE_MANOR_ID,instanceId:'field',ownerId:side,biome:'STONE',tapped:false,activatedUsedThisTurn:false};
 for(let i=0;i<occupied;i++)placeMinionInSlot(s,side,getCardDef('dawn_squire'),'unit'+i,i);
 return s;
}
describe('Vampire Manor authoritative choice cinematic',()=>{
 it.each([['player','valerian'],['player','evangeline'],['ai','valerian'],['ai','evangeline']] as const)('shows exact %s choice %s and only public data',(side,choice)=>{
  const r=dispatchAction(fixture(side),{type:'ACTIVATE_ABILITY',playerId:side,sourceKind:'FIELD',instanceId:'field',abilityId:'manor-'+choice});
  const m=marks(r.events)[0]!;expect(m).toMatchObject({playerId:side,choice,hpPaid:4,rewardCount:1});
  const summoned=r.events.filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.cardId===(choice==='valerian'?'manor-v2-058':'manor-v2-059'));
  expect(m.summonSlots).toEqual(summoned.map(e=>e.slotIndex));expect(m.summonSlots).toHaveLength(2);expect(r.events.indexOf(m)).toBeLessThan(r.events.indexOf(summoned[0]!));
  expect(r.state.players[side].hero.hp).toBe(16);expect(r.state.players[side].hand).toHaveLength(1);
  const reward=getCardDef(r.state.players[side].hand[0]!.cardId);expect(reward.rarity).not.toBe('LEGENDARY');expect(reward.cost%2).toBe(choice==='valerian'?0:1);
  expect(JSON.stringify(m)).not.toContain(reward.id);
  const mirrored=marks(projectEventsForSeat(r.events,'ai'))[0]!;expect(mirrored).toEqual({...m,playerId:other(side)});
  const cue=planManorResult(mirrored,anchors)!;expect(cue.manorMark?.slots).toEqual(m.summonSlots.map(i=>anchors.slot(other(side),i)));
  expect(spellMotionLifetime(cue,false)).toBe(manorDuration(choice,false));
 });
 it('shows just one summon when there is one open slot, reward still one',()=>{
  const r=dispatchAction(fixture('player',6),{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:'manor-valerian'});
  expect(marks(r.events)[0]).toMatchObject({summonSlots:[6],hpPaid:4,rewardCount:1});
 });
 it('rejects insufficient HP and creates no fake successful result',()=>{
  const s=fixture('player',0,4);
  expect(()=>dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:'manor-valerian'})).toThrow();
  expect(s.players.player.hero.hp).toBe(4);
 });
 it('entry creates no phantom servant',()=>{
  const s=fixture('player');s.players.player.field=null;s.players.player.hand=[{cardId:VAMPIRE_MANOR_ID,instanceId:'field'}];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'field'}),e=r.events.find(e=>e.type==='FIELD_PLAYED');
  if(e?.type!=='FIELD_PLAYED')throw Error('missing field');expect(planManorEntry(e,anchors)?.manorMark).toMatchObject({mode:'enter',slots:[],hpPaid:0,rewardCount:0});
 });
 it.each([[1280,720],[390,720],[720,390]])('renders actual labels and finite motion %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const mode of ['enter','valerian','evangeline'] as const)for(const reduced of [false,true])for(const ms of [0,90,350,610,1200,2200,3100,4000])drawVampireManor(ctx,{x:w/2,y:h/2},w*.8,{mode,field:{x:w*.81,y:h*.64},hero:{x:w/2,y:h*.88},hand:{x:w/2,y:h*.95},slots:[{x:w*.25,y:h*.72},{x:w*.50,y:h*.72}],hpPaid:4,rewardCount:1},ms,w<560,reduced);
  expect(labels).toContain('VAMPIRE MANOR');expect(labels).toContain('VALERIAN · EVEN');expect(labels).toContain('EVANGELINE · ODD');expect(labels).toContain('−4 HP');expect(labels).toContain('+1 CARD');
 });
});
