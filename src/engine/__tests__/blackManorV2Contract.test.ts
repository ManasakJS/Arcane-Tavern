import {describe,it,expect} from 'vitest';
import {createMatch,dispatchAction} from '../reducer';
import {createCardPractice} from '../cardPractice';
import {applyDamage,gainResource,healTarget,placeMinionInSlot,resolveEffects,drawCards,cleanupEndOfTurn} from '../effects';
import {emberLoseHP} from '../redEmber';
import {getCardDef} from '../cardRegistry';
import {createEmptyManaPool} from '../mana';
import {canUseGraveyardResource,canPlayCard} from '../validation';
const contract='manor-v2-009';
const fixture=()=>{const s=createCardPractice('ccr-black-042',71)!;s.players.player.manorBloodContract=true;s.players.player.resources=createEmptyManaPool();return s;};
describe('Blood contract',()=>{
 it('reveals starting contract and removes it before drawing; does not occupy Field or cost mana',()=>{
  const s=createMatch({playerDeckId:'black_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:8,playerDeckCardIds:[contract,...Array(39).fill('ccr-black-042')]}).state;
  const p=s.players.player;
  expect(p.manorBloodContract).toBe(true);expect([...p.hand,...p.deck].some(c=>c.cardId===contract)).toBe(false);
  expect(p.hand.length+p.deck.length).toBe(39);expect(p.field).toBeNull();expect(p.resources.BLACK).toBe(0);
 });
 it('counts actual HP loss through armor and payment, no reversal for healing, caps and resets by global turn',()=>{
  const s=fixture(),p=s.players.player;p.hero.hp=40;p.hero.armor=3;
  applyDamage(s,'ai',undefined,undefined,{kind:'HERO',playerId:'player'},5,[]);expect(p.resources.BLACK).toBe(0);
  emberLoseHP(s,'player',2,[]);expect(p.resources.BLACK).toBe(2);
  healTarget(s,'player',undefined,{kind:'HERO',playerId:'player'},4,[]);
  emberLoseHP(s,'player',10,[]);expect(p.resources.BLACK).toBe(4);
  gainResource(s,'player','BLACK',10,'ccr-black-074',[]);expect(p.resources.BLACK).toBe(4);
  s.turnNumber++;emberLoseHP(s,'player',3,[]);expect(p.resources.BLACK).toBe(4);emberLoseHP(s,'player',1,[]);expect(p.resources.BLACK).toBe(6);
 });
 it('blood resource marks an enemy hero or creature for 2, exactly twice per own turn, no card draw',()=>{
  let s=fixture();s.players.player.resources.BLACK=6;const before=s.players.player.hand.length;
  const m=placeMinionInSlot(s,'ai',getCardDef('ccr-black-018'),'foe',0);
  s=dispatchAction(s,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'BLACK',target:{kind:'HERO',playerId:'ai'}}).state;
  s=dispatchAction(s,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'BLACK',target:{kind:'MINION',instanceId:m.instanceId}}).state;
  expect(s.players.player.resources.BLACK).toBe(2);expect(s.players.ai.hero.statuses.bloodMark).toBe(1);expect(s.players.ai.board[0]?.statuses.bloodMark).toBe(1);
  expect(s.players.player.hand).toHaveLength(before);expect(canUseGraveyardResource(s,'player','BLACK').valid).toBe(false);
 });
 it('Blood Army counts net paid HP after refund, not the initial 14',()=>{
  const s=fixture(),p=s.players.player;p.hero.hp=40;p.board.fill(null);
  for(let i=0;i<6;i++)placeMinionInSlot(s,'player',getCardDef('dec12-black-002'),'fill'+i,i);
  resolveEffects(s,'player',getCardDef('black-v2-155'),'army',undefined,[]);
  expect(p.hero.hp).toBe(38);expect(p.resources.BLACK).toBe(0);
  emberLoseHP(s,'player',2,[]);expect(p.resources.BLACK).toBe(2);
 });
 it('Blood Gold stays in hand and chains draws; its cast mana expires after the turn',()=>{
  const s=fixture(),p=s.players.player;p.hand=[];p.deck=[{cardId:'dec12-black-078',instanceId:'gold1'},{cardId:'dec12-black-078',instanceId:'gold2'},{cardId:'ccr-black-042',instanceId:'normal'}];
  drawCards(s,'player',1,[]);expect(p.hand.map(c=>c.instanceId)).toEqual(['gold1','gold2','normal']);
  p.manaPool.BLACK=2;p.maxManaPool.BLACK=2;
  resolveEffects(s,'player',getCardDef('dec12-black-078'),'gold1',undefined,[]);
  expect(p.manaPool.BLACK).toBe(3);cleanupEndOfTurn(s,[],'player');expect(p.manaPool.BLACK).toBe(2);
 });
 it('Treasury converts a Black random reward but not ordinary grave resources',()=>{
  // Across several deterministic seeds, exactly two random resources are gained under contract.
  let black=0;
  for(let rng=1;rng<=25;rng++){
   const s=fixture(),p=s.players.player;s.rngState=rng;p.hand=[{cardId:'dec12-black-077',instanceId:'treasury'}];p.manaPool.BLACK=40;
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'treasury'}).state;
   const res=q.players.player.resources;
   expect(Object.values(res).reduce((a,b)=>a+b,0)).toBe(2);
   black+=res.BLACK;
  }
  expect(black).toBeGreaterThan(0);
 });
 it('contract cannot be played from hand',()=>{
  const s=fixture();s.players.player.hand=[{cardId:contract,instanceId:'contract'}];s.players.player.manaPool.BLACK=100;
  expect(canPlayCard(s,'player','contract').valid).toBe(false);
 });
});
