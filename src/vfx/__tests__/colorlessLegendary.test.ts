import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction,getCardDef,createEmptyManaPool,type PlayerId,type GameEvent} from '@/engine';
import {projectEventsForSeat} from '../../../server/projection';
import {planSpellShowcase} from '../spellShowcase';
import {drawSpellMotion,spellMotionLifetime} from '../spellMotion';
import {ARMORY_ID,FRIED_RICE_ID,ARMORY_MS,RICE_MS} from '../colorlessLegendary';
import {LEDGER_ID,LEDGER_DURATION_MS} from '../sevenCities';
const a={hero:(s:PlayerId)=>({x:50,y:s==='player'?500:30}),board:(s:PlayerId)=>({x:480,y:s==='player'?390:130,width:700}),slot:(s:PlayerId,i:number)=>({x:250+i*70,y:s==='player'?390:130}),target:()=>null,draw:(s:PlayerId)=>({x:480,y:s==='player'?520:20}),deck:(s:PlayerId)=>({x:70,y:s==='player'?470:60}),resource:(s:PlayerId)=>({x:90,y:s==='player'?500:35})};
function cue(id:string,events:GameEvent[]){const cast=events.find(e=>e.type==='SPELL_CAST'&&e.cardId===id);if(cast?.type!=='SPELL_CAST')throw Error('no cast');return planSpellShowcase(getCardDef(id),cast,a,events)[0];}
describe('Colorless legendary exact outcomes',()=>{
 it.each([['player',1],['ai',1],['ai',0]] as const)('armory returns to %s and draws %i', (owner,n)=>{
  const s=createCardPractice(ARMORY_ID,11)!;const p=s.players[owner];const m=p.board.find(Boolean)!;expect(m).toBeTruthy();p.deck=n?[{cardId:'dawn_squire',instanceId:'private-drawn'}]:[];
  const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,target:{kind:'MINION',instanceId:m.instanceId}});
  const e=result.events.find(e=>e.type==='ARMORY_RETURN_RESOLVED')!;expect(e).toMatchObject({ownerId:owner,slot:m.slotIndex,returned:true,drawn:n});expect(result.state.players[owner].hand.some(c=>c.instanceId===m.instanceId)).toBe(true);
  const c=cue(ARMORY_ID,result.events);expect(c.armoryMark?.origin).toEqual(a.slot(owner,m.slotIndex));expect(c.armoryMark?.hand()).toEqual(a.draw(owner));expect(c.armoryMark?.drawn).toBe(n);expect(spellMotionLifetime(c,false)).toBe(ARMORY_MS);
  const pe=projectEventsForSeat(result.events,'ai');const ce=cue(ARMORY_ID,pe);expect(ce.armoryMark?.hand()).toEqual(a.draw(owner==='ai'?'player':'ai'));expect(JSON.stringify(pe.find(e=>e.type==='ARMORY_RETURN_RESOLVED'))).not.toContain('private-drawn');
 });
 it('armory does not pretend a soul-harvest-spent creature returned',()=>{
  const s=createCardPractice(ARMORY_ID,11)!;const m=s.players.ai.board.find(Boolean)!;m.soulHarvestSpent=true;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,target:{kind:'MINION',instanceId:m.instanceId}});
  expect(r.events.find(e=>e.type==='ARMORY_RETURN_RESOLVED')).toMatchObject({returned:false});expect(cue(ARMORY_ID,r.events).armoryMark?.returned).toBe(false);
 });
 it.each([2,4,8,11,13,19,24,50])('rice uses exact actual maximum-color mana, seed %i',seed=>{
  const s=createCardPractice(FRIED_RICE_ID,seed)!;s.players.player.maxManaPool={...createEmptyManaPool(),RED:8,BLUE:8,WHITE:1};s.players.player.manaPool=createEmptyManaPool();
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});const e=r.events.find((e):e is Extract<GameEvent,{type:'FRIED_RICE_RESOLVED'}>=>e.type==='FRIED_RICE_RESOLVED')!;
  expect(['RED','BLUE']).toContain(e.color);expect(e.amount).toBeGreaterThanOrEqual(1);expect(e.amount).toBeLessThanOrEqual(4);expect(r.state.players.player.edenTemporaryMana?.[e.color!]).toBe(e.amount);expect(r.state.players.player.manaPool[e.color!]).toBe(e.amount);
  const c=cue(FRIED_RICE_ID,r.events);expect(c.riceMark).toEqual({color:e.color,amount:e.amount,destination:a.resource('player')});expect(spellMotionLifetime(c,false)).toBe(RICE_MS);expect(cue(FRIED_RICE_ID,projectEventsForSeat(r.events,'ai')).riceMark?.destination).toEqual(a.resource('ai'));
 });
 it('rice with no maximum mana gains nothing',()=>{
  const s=createCardPractice(FRIED_RICE_ID,9)!;s.players.player.maxManaPool=createEmptyManaPool();s.players.player.manaPool=createEmptyManaPool();
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId});expect(cue(FRIED_RICE_ID,r.events).riceMark).toMatchObject({color:null,amount:0});
 });
 it.each([[960,540],[390,720]])('finite renderer desktop/mobile %i x %i',(w,h)=>{
  const labels:string[]=[];const c=new Proxy({}, {get:(_,k)=>{if(k==='canvas')return{width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='globalAlpha')return 1;return (...args:unknown[])=>{if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('nonfinite');if(k==='fillText')labels.push(String(args[0]));};}}) as CanvasRenderingContext2D;
  for(const id of [ARMORY_ID,LEDGER_ID,FRIED_RICE_ID]){const s=createCardPractice(id,11)!;const target=s.players.ai.board.find(Boolean);const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0].instanceId,...(id===ARMORY_ID&&target?{target:{kind:'MINION' as const,instanceId:target.instanceId}}:{})});const m=cue(id,r.events);expect(m).toBeTruthy();expect(spellMotionLifetime(m,true)).toBe(390);if(id===LEDGER_ID)expect(spellMotionLifetime(m,false)).toBe(LEDGER_DURATION_MS);
   for(const red of [false,true])for(let i=0;i<spellMotionLifetime(m,red);i+=50)drawSpellMotion(c,m,i,'high',red,w<560);
  }expect(labels.some(x=>x.includes('CREATURE RETURNED'))).toBe(true);expect(labels.some(x=>x.includes('WARD 2 HEROES'))).toBe(true);expect(labels.some(x=>x.includes('TEMP'))).toBe(true);
 });
});
