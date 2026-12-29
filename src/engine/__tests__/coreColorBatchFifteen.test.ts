import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {canPlayCard,canCastSoulHarvest} from '../validation';
import {placeMinionInSlot,resolveDeaths,startTurn,resolveEffects} from '../effects';
import {isBoardSlotOpen} from '../positioning';
import {isFrozen} from '../types';
import {combineFrostHand,FROST_WATER_KNIFE as W,FROST_ICE_KNIFE as I} from '../frostWave';
import type {GameState,PlayerId} from '../types';
const make=(ids:string[])=>ids.map((cardId,i)=>({cardId,instanceId:'cortex-'+i}));
const take=(s:GameState,instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds});
const place=(s:GameState,side:PlayerId,slot:number,id='glo-yel-001')=>placeMinionInSlot(s,side,getCardDef(id),side+'q'+slot,slot);
const setup=(id:string)=>{
 const s=createCardPractice(id,221)!;const p=s.players.player,e=s.players.ai;p.board.fill(null);e.board.fill(null);
 const card=p.hand.find(c=>c.cardId===id)!;
 return {s,p,e,card,cast:(target?:string)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,...(target?{target:{kind:'MINION',instanceId:target}}:{})})};
};
describe('Water, Frost and Bone round 15',()=>{
 it('fills the hand with knives using the four actual cards successfully drawn',()=>{
  const {p,cast}=setup('ccr-blue-131');p.deck=make(['glo-yel-001','glo-yel-002','glo-grn-001','glo-grn-002',W,I,'ccr-blue-132','ccr-blue-133','glo-yel-001']);
  const out=cast().state.players.player;
  expect(out.hand).toHaveLength(12);
  expect(out.hand.filter(c=>c.cardId===W)).toHaveLength(8);
  expect(out.deck.filter(c=>c.cardId===W)).toHaveLength(1);
  expect(out.deck.filter(c=>c.cardId===I)).toHaveLength(1);
 });
 it('Water exiles only chosen water knives and can hit the same creature more than once',()=>{
  const {s,p,cast}=setup('ccr-blue-132');const m=place(s,'ai',3);
  p.graveyard=make([W,I,W,W]);
  const q=cast().state;expect(()=>take(q,['cortex-1'])).toThrow();
  const r=take(q,['cortex-0','cortex-2']);
  expect(r.state.players.ai.board[3]?.statuses.wet).toBe(4);
  expect(r.events.filter(e=>e.type==='STATUS_APPLIED'&&e.target.kind==='MINION'&&e.target.instanceId===m.instanceId)).toHaveLength(2);
  expect(r.state.players.player.graveyard.some(c=>c.instanceId==='cortex-3')).toBe(true);
 });
 it('Frost does not repeat any target and never hits heroes or friendlies',()=>{
  const {s,p,cast}=setup('ccr-blue-133');p.graveyard=make([I,I,I,W]);
  for(const seat of ['player','ai'] as const){place(s,seat,1);place(s,seat,2);}
  const r=take(cast().state,['cortex-0','cortex-1','cortex-2']);
  const events=r.events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='freeze');
  expect(events).toHaveLength(2);
  expect(r.state.players.ai.board.filter(m=>m&&isFrozen(m.statuses))).toHaveLength(2);
  expect(r.state.players.player.board.every(m=>!m||!isFrozen(m.statuses))).toBe(true);
 });
 it('Ice Prison affects both occupied centers through the following two turns and preserves ordinary freeze',()=>{
  const {s,cast}=setup('dec11-blue-054');
  place(s,'player',3);place(s,'ai',3);place(s,'ai',2);
  const q=cast().state,until=q.turnNumber+2;
  expect(q.players.player.board[3]?.statuses.prisonFreezeThroughTurn).toBe(until);
  expect(q.players.ai.board[3]?.statuses.prisonFreezeThroughTurn).toBe(until);
  expect(q.players.ai.board[2]?.statuses.prisonFreezeThroughTurn).toBeUndefined();
  expect(isBoardSlotOpen(q.players.ai,3)).toBe(false);
  q.turnNumber=until;startTurn(q,'player',[]);
  expect(isFrozen(q.players.ai.board[3]!.statuses)).toBe(true);
  q.turnNumber=until+1;startTurn(q,'player',[]);
  expect(isBoardSlotOpen(q.players.ai,3)).toBe(true);
  expect(isFrozen(q.players.ai.board[3]!.statuses)).toBe(false);
 });
 it('Arcane College unlocks +3 Blue capacity, then pays four to draw or unlock one more',()=>{
  const {p,cast}=setup('ccr-blue-138');p.manaPool.BLUE=20;p.maxManaPool.BLUE=40;
  const q=cast().state;
  expect(q.players.player.blueManaCapBonus).toBe(3);
  const activate=dispatchAction(q,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:q.players.player.field!.instanceId,abilityId:'arcane-college'}).state;
  expect(activate.players.player.manaPool.BLUE).toBe(11);
  expect(take(activate,['college-draw']).state.players.player.hand).toHaveLength(1);
  const out=take(activate,['college-limit']).state;
  expect(out.players.player.blueManaCapBonus).toBe(4);
  resolveEffects(out,'player',getCardDef('ccr-blue-138'),'mana',undefined,[],0,[{type:'MODIFY_COLOR_MAX_MANA',color:'BLUE',amount:30}]);
  expect(out.players.player.maxManaPool.BLUE).toBe(44);
 });
 it('only the sheet’s two explicit cross-pairs combine into the correct generated spell',()=>{
  const {s,p}=setup('ccr-blue-131');
  p.hand=make(['ccr-blue-124','ccr-blue-133','ccr-blue-132','ccr-blue-125','ccr-blue-132','ccr-blue-133']);
  combineFrostHand(s,'player');
  expect(p.hand.map(c=>c.cardId)).toEqual(['ccr-blue-139','ccr-blue-140','ccr-blue-132','ccr-blue-133']);
 });
 it('Tide casts 18 generated knives and existing knives with no extra mana',()=>{
  const {s,p,cast}=setup('ccr-blue-139');p.hand.push(...make([W,I]));
  const m=place(s,'ai',3);m.health=m.maxHealth=99;s.players.ai.hero.hp=99;
  const r=cast();
  expect(r.state.players.player.manaPool.BLUE).toBe(2);
  expect(r.events.filter(e=>e.type==='SPELL_CAST'&&(e.cardId===W||e.cardId===I))).toHaveLength(20);
 });
 it('Twin Deluge requires exactly 14 eligible mixed knives and never hurts a hero',()=>{
  const {s,p,card,cast}=setup('ccr-blue-140');const foe=place(s,'ai',2);foe.health=foe.maxHealth=99;
  p.graveyard=make([...Array(7).fill(W),...Array(6).fill(I),'glo-yel-001']);
  expect(canPlayCard(s,'player',card.instanceId).valid).toBe(false);
  p.graveyard.push({instanceId:'one-more',cardId:I});
  const q=cast().state;
  expect(()=>take(q,p.graveyard.slice(0,13).map(c=>c.instanceId))).toThrow();
  const r=take(q,[...p.graveyard.slice(0,13).map(c=>c.instanceId),'one-more']);
  expect(r.state.players.ai.board[2]?.health).toBe(99);
  expect(r.events.filter(e=>e.type==='STATUS_APPLIED').length).toBeGreaterThan(0);
  expect(r.state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
  expect(r.state.players.player.hand.filter(c=>c.cardId===W)).toHaveLength(3);
  expect(r.state.players.player.hand.filter(c=>c.cardId===I)).toHaveLength(3);
 });
 it('Eight-Armed Skeleton is generated, and its normal death makes four Grave Skeletons',()=>{
  const {cast}=setup('ccr-black-083');
  const q=cast().state;const m=q.players.player.board.find(m=>m?.cardId==='ccr-black-092')!;
  expect(m).toMatchObject({attack:4,health:4,createdToken:true});
  m.health=0;resolveDeaths(q,[]);
  expect(q.players.player.board.filter(m=>m?.cardId==='dec12-black-002')).toHaveLength(4);
 });
 it('Corpsecraft recast excludes itself, pays eight printed from grave and five Purple again',()=>{
  const {p,cast}=setup('ccr-black-083');
  p.graveyard=make(['ccr-blue-132','ccr-yellow-037']);
  const q=cast().state;const spell=q.players.player.graveyard.find(c=>c.cardId==='ccr-black-083')!;
  expect(canCastSoulHarvest(q,'player',spell.instanceId)).toBe(true);
  const offer=dispatchAction(q,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:spell.instanceId}).state;
  expect(()=>take(offer,['cortex-0',spell.instanceId])).toThrow();
  expect(()=>take(offer,['cortex-0'])).toThrow();
  const r=take(offer,['cortex-0','cortex-1']).state.players.player;
  expect(r.manaPool.BLACK).toBe(10);
  expect(r.board.filter(m=>m?.cardId==='ccr-black-092')).toHaveLength(2);
  expect(r.graveyard.some(c=>c.instanceId===spell.instanceId)).toBe(true);
 });
 it('Haunted Passage can kill with normal Final Trigger or swap without clearing statuses/Tap',()=>{
  const {s,p,card,cast}=setup('ccr-black-091');
  const m=place(s,'player',0,'glo-grn-004'); const other=place(s,'player',1);m.tapped=true;m.statuses.wet=2;
  let death=false,move=false;
  for(let seed=1;seed<=32;seed++){
    s.rngState=seed*8191;
    const r=cast(m.instanceId);
    if(r.events.some(e=>e.type==='MINION_DIED'&&e.instanceId===m.instanceId)){
      death=true;expect(r.events.some(e=>e.type==='FINAL_TRIGGER_FIRED'&&e.sourceInstanceId===m.instanceId)).toBe(true);
    }else{
      move=true;
      expect(r.state.players.player.board[1]).toMatchObject({instanceId:m.instanceId,tapped:true,statuses:{wet:2}});
      expect(r.state.players.player.board[0]?.instanceId).toBe(other.instanceId);
    }
    if(death&&move)break;
  }
  expect(death&&move).toBe(true);expect(p.board[0]?.instanceId).toBe(m.instanceId);
  s.turnStep='MAIN_2';expect(canPlayCard(s,'player',card.instanceId).valid).toBe(false);
 });
});
