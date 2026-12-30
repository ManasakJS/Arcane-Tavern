import{describe,it,expect}from 'vitest';
import{createCardPractice}from '@/engine/cardPractice';
import{getCardDef}from '@/engine/cardRegistry';
import{dispatchAction}from '@/engine/reducer';
import type{PlayerId}from '@/engine/types';
import{MIDAS_CASTLE_ID,planMidasCastleEntry,drawMidasCastle}from '../midasCastle';
const a={hero:(s:PlayerId)=>({x:480,y:s==='player'?515:25}),board:(s:PlayerId)=>({x:480,y:s==='player'?420:130,width:720}),field:()=>({x:870,y:400}),slot:(s:PlayerId,i:number)=>({x:100+i*110,y:s==='player'?420:130})};
describe('Midas Golden Castle Field',()=>{
 it('shows the castle entry without phantom worker summons or a legacy gamble',()=>{
   const s=createCardPractice(MIDAS_CASTLE_ID,42)!;
   const instanceId=s.players.player.hand.find(c=>c.cardId===MIDAS_CASTLE_ID)!.instanceId;
   const play=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId});
   const entry=play.events.find(e=>e.type==='FIELD_PLAYED');if(entry?.type!=='FIELD_PLAYED')throw Error('field not played');
   expect(planMidasCastleEntry(entry,a)?.castleMark?.mode).toBe('enter');
   expect(play.state.players.player.midasMoltenGold).toBe(20);
   expect(play.events.some(e=>e.type==='MIDAS_CASTLE_RESOLVED')).toBe(false);
   expect(play.events.some(e=>e.type==='MINION_SUMMONED')).toBe(false);
 });
 it('completes a lawful melt at Burn 9 before destroying the field and emits no old roll cue',()=>{
   const s=createCardPractice(MIDAS_CASTLE_ID,42)!;
   const instanceId=s.players.player.hand.find(c=>c.cardId===MIDAS_CASTLE_ID)!.instanceId;
   const cast=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId}).state;
   const p=cast.players.player;p.midasCastleBurn=9;p.hand=[{cardId:'midas-campaign-aux-70',instanceId:'small'},{cardId:'midas-campaign-aux-71',instanceId:'large'}];
   const tap=dispatchAction(cast,{type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',instanceId,abilityId:getCardDef(MIDAS_CASTLE_ID).activatedAbility!.id});
   const mode=dispatchAction(tap.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['midas-melt']});
   const result=dispatchAction(mode.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['small','large']});
   expect(result.state.players.player.midasMoltenGold).toBe(28);
   expect(result.state.players.player.midasCastleDestroyed).toBe(true);
   expect(result.state.players.player.field).toBeNull();
   expect(result.events.some(e=>e.type==='MIDAS_CASTLE_RESOLVED'||e.type==='MINION_SUMMONED')).toBe(false);
 });
 it.each([[960,540],[390,720]])('finite renderer %i %i',(w,h)=>{
  const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
  for(const reduced of [true,false])for(const t of [200,450,1000,2300,3200])drawMidasCastle(c,{x:w/2,y:h/2},w*.85,{mode:'enter',field:{x:w*.92,y:h*.80},small:0,large:0,odds:0,success:false,slots:[]},t,w<560,reduced);
  expect(labels).toContain('FIELD ESTABLISHED · +20 MOLTEN GOLD');expect(labels.some(t=>t.includes('MINERS SUMMONED'))).toBe(false);
 });
});
