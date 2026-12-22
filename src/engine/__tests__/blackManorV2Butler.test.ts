import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,resolveEffects} from '../effects';
import {dispatchAction} from '../reducer';
import {canPlayCard} from '../validation';
import {withInstanceManaCost} from '../mana';
const f=()=>{const s=createCardPractice('ccr-black-042',11)!;const p=s.players.player;p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.manaPool.BLACK=40;return s;};
describe('Manor V2 butler and offers',()=>{
 it('ETB selects real deck cards only, gives each health bonus and shuffles the rest',()=>{
  const s=f(),p=s.players.player;
  p.deck=[{cardId:'dec12-black-044',instanceId:'maid'},{cardId:'manor-v2-025',instanceId:'emaid'},{cardId:'ccr-black-042',instanceId:'spell'}];
  resolveEffects(s,'player',getCardDef('manor-v2-011'),'butler',undefined,[]);
  const q=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['maid','emaid']}).state;
  expect(q.players.player.hand).toMatchObject([{instanceId:'maid',handHealthBonus:2},{instanceId:'emaid',handHealthBonus:2}]);
  expect(q.players.player.deck.map(c=>c.instanceId)).toEqual(['spell']);
 });
 it('clumsy spell shuffles an actual non-maid named Manor creature, draws three without random discard',()=>{
  const s=f(),p=s.players.player;
  p.hand=[{cardId:'dec12-black-075',instanceId:'cast'},{cardId:'manor-v2-011',instanceId:'butler'}];p.deck=['a','b','c','d','e'].map(instanceId=>({cardId:'ccr-black-042',instanceId}));
  let q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
  q=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['butler']}).state;
  expect(q.players.player.hand).toHaveLength(3);expect(q.players.player.deck).toHaveLength(3);
  expect([...q.players.player.deck,...q.players.player.hand].filter(c=>c.instanceId==='butler')).toHaveLength(1);
 });
 it('trainer discount counts grave creatures by name and denies both cast and direct duplicate',()=>{
  const s=f(),p=s.players.player;const d=getCardDef('manor-v2-015');p.graveyard=[{cardId:'dec12-black-044',instanceId:'maid'}];
  p.hand=[{cardId:d.id,instanceId:'second'}];
  expect(withInstanceManaCost(d,p.hand[0],s,'player').cost).toBe(40);
  placeMinionInSlot(s,'player',d,'first',0);
  expect(canPlayCard(s,'player','second').valid).toBe(false);
  expect(()=>placeMinionInSlot(s,'player',d,'direct',1)).toThrow();
 });
 it('restless dead treats a selected duplicate unique trainer as overflow without aborting the spell',()=>{
  const s=f(),p=s.players.player,d=getCardDef('manor-v2-015');
  placeMinionInSlot(s,'player',d,'existing',0);
  p.graveyard=[{cardId:d.id,instanceId:'duplicate'},{cardId:'ccr-black-018',instanceId:'skeleton'}];
  resolveEffects(s,'player',getCardDef('black-v2-157'),'resurrect',undefined,[]);
  expect(p.board.filter(m=>m?.cardId===d.id)).toHaveLength(1);
  expect(p.graveyard.some(c=>c.instanceId==='duplicate')).toBe(true);
  const restored=p.board.find(m=>m?.instanceId==='skeleton')!;
  expect(restored.attack).toBe(getCardDef(restored.cardId).attack!+12);
  expect(restored.maxHealth).toBe(getCardDef(restored.cardId).health!+12);
 });
 it('butler in center buffs only four new henchmen/hounds',()=>{
  const s=f(),p=s.players.player;
  placeMinionInSlot(s,'player',getCardDef('manor-v2-011'),'butler',3);placeMinionInSlot(s,'player',getCardDef('dec12-black-002'),'unrelated',0);
  resolveEffects(s,'player',getCardDef('manor-v2-018'),'action',undefined,[]);
  expect(p.board.filter(m=>m?.cardId==='manor-v2-060').every(m=>m?.attack===4&&m.health===6)).toBe(true);
  expect(p.board.filter(m=>m?.cardId==='manor-v2-061').every(m=>m?.attack===4&&m.health===3)).toBe(true);
  expect(p.board[0]?.attack).toBe(1);expect(p.board.filter(m=>m?.cardId==='manor-v2-060'||m?.cardId==='manor-v2-061')).toHaveLength(4);
 });
 it.each([[20,'odd'],[21,'even']] as const)('royal offer %i excludes zero and 40 and uses exact cost parity',(n,kind)=>{
  const s=f(),p=s.players.player;
  p.graveyard=[{cardId:'ccr-black-042',instanceId:'even'},{cardId:'ccr-black-018',instanceId:'odd'},{cardId:'dec12-black-086',instanceId:'forty'},{cardId:'dec12-black-002',instanceId:'zero'}];
  resolveEffects(s,'player',getCardDef('manor-v2-'+n.toString().padStart(3,'0')),'offer',undefined,[]);
  expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual([kind]);
  const q=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[kind]}).state;
  expect(q.players.player.graveyard).toHaveLength(3);
  expect(n===20?q.players.player.manorValerianCostDelta:q.players.player.manorEvangelineCostDelta).toBe(-2);
 });
});
