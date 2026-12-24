import {describe,it,expect} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef} from '@/engine/cardRegistry';
import {placeMinionInSlot,resolveDeaths} from '@/engine/effects';
import {dispatchAction} from '@/engine/reducer';
import type {GameEvent} from '@/engine/events';
import type {PlayerId} from '@/engine/types';
import {projectEventsForSeat} from '../../../server/projection';
import {NECROPOLIS_ID,planNecropolisEntry,planNecropolisTransfer,necropolisDuration,drawNecropolis} from '../forgottenNecropolis';
import {spellMotionLifetime} from '../spellMotion';
const marks=(e:GameEvent[])=>e.filter(x=>x.type==='NECROPOLIS_ZONE_TRANSFER');
const opp=(s:PlayerId):PlayerId=>s==='player'?'ai':'player';
const anchors={board:(s:PlayerId)=>({x:480,y:s==='player'?460:180,width:720}),hero:(s:PlayerId)=>({x:480,y:s==='player'?620:75}),field:()=>({x:850,y:450}),graveyard:(s:PlayerId)=>({x:100,y:s==='player'?550:90}),deck:(s:PlayerId)=>({x:850,y:s==='player'?550:90}),draw:(s:PlayerId)=>({x:480,y:s==='player'?650:50})};
function fixture(side:PlayerId){
 const s=buildCardScenario(getCardDef(NECROPOLIS_ID),42);s.activePlayer=side;s.clock.activeClockPlayer=side;s.turnStep='MAIN_1';
 for(const pid of ['player','ai'] as const){const p=s.players[pid];p.hand=[];p.field=null;p.board.fill(null);p.graveyard=[];p.hero.hp=40;p.manaPool.BLACK=p.maxManaPool.BLACK=40;p.resources.BLACK=8;p.deck=[{cardId:'dawn_squire',instanceId:pid+'top'},{cardId:'dec12-black-036',instanceId:pid+'legend'},{cardId:'dawn_squire',instanceId:pid+'last'}];}
 s.players[side].field={cardId:NECROPOLIS_ID,instanceId:'field',ownerId:side,biome:'STONE',tapped:false,activatedUsedThisTurn:false};
 return s;
}
describe('Forgotten Necropolis public zone transfers',()=>{
 it.each(['player','ai'] as const)('reports true milled/drawn count and does not expose hidden card IDs (%s)',side=>{
  const s=fixture(side);placeMinionInSlot(s,side,getCardDef('dawn_squire'),'own1',0);placeMinionInSlot(s,side,getCardDef('dawn_squire'),'own2',1);
  placeMinionInSlot(s,opp(side),getCardDef('dawn_squire'),'enemy',0);
  const events:GameEvent[]=[];resolveDeaths(s,events,new Set(['own1','own2','enemy']));
  const m=marks(events);expect(m.map(x=>[x.mode,x.count])).toEqual([['mill',1],['draw',1]]);
  expect(s.players[side].deck).toHaveLength(1);
  const mirrored=marks(projectEventsForSeat(events,'ai'));expect(mirrored).toEqual(m.map(x=>({...x,playerId:opp(x.playerId)})));
  for(const e of mirrored){const cue=planNecropolisTransfer(e,anchors)!;expect(cue.necropolisMark?.count).toBe(1);expect(spellMotionLifetime(cue,false)).toBe(necropolisDuration(e.mode,false));expect(JSON.stringify(e)).not.toContain('legend');}
 });
 it('recycle marker reports exactly two eligible cards and preserves hidden shuffle',()=>{
  const s=fixture('player'),p=s.players.player;
  p.graveyard=[{cardId:'ccr-black-042',instanceId:'a'},{cardId:'ccr-black-042',instanceId:'b'},{cardId:'dec12-black-036',instanceId:'legend'},{cardId:'dec12-black-002',instanceId:'enemy',graveyardOriginalOwnerId:'ai'},{cardId:'dec12-black-002',instanceId:'token',createdToken:true}];
  const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:'forgotten-recycle'});
  expect(marks(r.events)).toHaveLength(1);expect(marks(r.events)[0]).toMatchObject({mode:'recycle',count:2,instanceId:'field'});
  expect(r.state.players.player.resources.BLACK).toBe(0);
  expect(r.state.players.player.graveyard.map(c=>c.instanceId)).toEqual(['legend','enemy','token']);
  expect(r.state.players.player.deck).toHaveLength(5);
  expect(JSON.stringify(marks(r.events)[0])).not.toContain('legend');
 });
 it('no eligible second card means no fake recycle',()=>{
  const s=fixture('player');s.players.player.graveyard=[{cardId:'ccr-black-042',instanceId:'a'}];
  expect(()=>dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field',abilityId:'forgotten-recycle'})).toThrow();
  expect(s.players.player.resources.BLACK).toBe(8);
 });
 it('field entry is separate from transfer and has no invented summons',()=>{
  const s=fixture('player');s.players.player.field=null;s.players.player.hand=[{cardId:NECROPOLIS_ID,instanceId:'field'}];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'field'}),e=r.events.find(e=>e.type==='FIELD_PLAYED');
  if(e?.type!=='FIELD_PLAYED')throw Error('missing real field entry');
  expect(planNecropolisEntry(e,anchors)?.necropolisMark).toMatchObject({mode:'enter',count:0});
  expect(marks(r.events)).toEqual([]);
 });
 it.each([[1280,720],[390,720],[720,390]])('renders all modes finite at %sx%s',(w,h)=>{
  const labels:string[]=[];const ctx=new Proxy({}, {get:(_o,k)=>{if(k==='canvas')return {width:w,height:h};if(k==='createRadialGradient'||k==='createLinearGradient')return ()=>({addColorStop(){}});return (...a:unknown[])=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite geometry');if(k==='fillText')labels.push(String(a[0]));}}}) as CanvasRenderingContext2D;
  for(const mode of ['enter','mill','draw','recycle'] as const)for(const reduced of [true,false])for(const ms of [0,80,220,650,1200,2100,3100])drawNecropolis(ctx,{x:w/2,y:h/2},w*.8,{mode,count:mode==='recycle'?2:1,field:{x:w*.8,y:h*.67},grave:{x:w*.13,y:h*.85},deck:{x:w*.88,y:h*.85},hand:{x:w/2,y:h*.95}},ms,w<560,reduced);
  expect(labels).toContain('FIELD AWAKENED');expect(labels).toContain('MILL 1');expect(labels).toContain('DRAW 1');expect(labels).toContain('2 CARDS RETURNED TO DECK');
 });
});
