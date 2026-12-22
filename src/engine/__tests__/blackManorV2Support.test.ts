import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,startTurn} from '../effects';
import {dispatchAction} from '../reducer';
import {canPlayCard,getValidTargetsForCard} from '../validation';
const fixture=(id:string)=>{const s=createCardPractice('ccr-black-042',13)!;s.players.player.board.fill(null);s.players.ai.board.fill(null);const p=s.players.player;p.hand=[{cardId:id,instanceId:'cast'}];p.deck=[];p.graveyard=[];p.manaPool.BLACK=40;return {s,p,play:(target?:{kind:'MINION';instanceId:string})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',target}).state};};
const id=(n:number)=>'manor-v2-'+String(n).padStart(3,'0');
describe('Manor V2 support cards',()=>{
 it('anniversary requires royal, center maid replaces buff with penalty; both day/night forms count',()=>{
  const {s,play}=fixture(id(28));expect(canPlayCard(s,'player','cast').valid).toBe(false);
  s.timeOfDay='DAY';placeMinionInSlot(s,'player',getCardDef(id(5)),'val',0);placeMinionInSlot(s,'player',getCardDef('dec13-purple-002'),'eva',1);
  let q=play();expect(q.players.player.board[0]?.attack).toBe(12);expect(q.players.player.board[1]?.health).toBe(12);
  placeMinionInSlot(s,'player',getCardDef('dec12-black-044'),'maid',3);q=play();expect(q.players.player.board[0]?.attack).toBe(8);expect(q.players.player.board[1]?.health).toBe(8);
 });
 it('even guest removal excludes Legendary and Epic until owner has Evangeline',()=>{
  const {s,play}=fixture(id(29));placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'even',0);placeMinionInSlot(s,'ai',getCardDef(id(13)),'epic',1);placeMinionInSlot(s,'ai',getCardDef('dec12-black-086'),'legend',2);placeMinionInSlot(s,'ai',getCardDef('ccr-black-018'),'odd',3);
  expect(getValidTargetsForCard(s,'player','cast').map(t=>t.kind==='MINION'&&t.instanceId)).toEqual(['even']);
  placeMinionInSlot(s,'player',getCardDef('dec13-purple-002'),'eva',0);
  expect(getValidTargetsForCard(s,'player','cast').map(t=>t.kind==='MINION'&&t.instanceId)).toEqual(['even','epic']);
  expect(play({kind:'MINION',instanceId:'epic'}).players.ai.board[1]).toBeNull();
 });
 it('entrance summons exactly two new hosts at 2/2, custodian spell makes two walls',()=>{
  const {s,play}=fixture('dec12-black-052');placeMinionInSlot(s,'player',getCardDef('dec12-black-080'),'old',0);
  const q=play();expect(q.players.player.board[0]?.health).toBe(1);expect(q.players.player.board.filter(m=>m?.cardId==='dec12-black-080'&&m.instanceId!=='old').map(m=>m?.health)).toEqual([2,2]);
  const r=fixture(id(36)).play();expect(r.players.player.board.filter(m=>m?.cardId===id(66))).toHaveLength(2);
 });
 it('proud maid only buffs own real maid temporarily and permanently weakens other named Manor creatures',()=>{
  const {s,play}=fixture('dec12-black-073');placeMinionInSlot(s,'player',getCardDef('dec12-black-044'),'maid',0);placeMinionInSlot(s,'player',getCardDef(id(25)),'other',1);placeMinionInSlot(s,'player',getCardDef('dec12-black-002'),'ske',2);
  const q=play();expect(q.players.player.board[0]?.tempAttackBonus).toBe(3);expect(q.players.player.board[1]).toBeNull();expect(q.players.player.board[2]?.health).toBe(1);
 });
 it('no guests counts only friendly Manor named creatures, excludes enemy and un-named token',()=>{
  const {s,play}=fixture(id(46));placeMinionInSlot(s,'player',getCardDef('dec12-black-044'),'maid',0);placeMinionInSlot(s,'player',getCardDef(id(42)),'cleaner',1);
  placeMinionInSlot(s,'player',getCardDef(id(58)),'servant',2);placeMinionInSlot(s,'ai',getCardDef(id(25)),'enemymaid',0);
  const victim=placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'target',1);victim.armor=0;victim.health=6;
  expect(play({kind:'MINION',instanceId:'target'}).players.ai.board[1]?.health).toBe(4);
 });
 it('guard wait requires own Manor, suppresses opponent untap and releases at caster next start',()=>{
  const {s,p,play}=fixture(id(39));placeMinionInSlot(s,'ai',getCardDef('dec12-black-043'),'guest',0);
  expect(canPlayCard(s,'player','cast').valid).toBe(false);
  p.field={ownerId:'player',cardId:'dec12-black-051',instanceId:'manor',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
  const q=play({kind:'MINION',instanceId:'guest'});expect(q.players.ai.board[0]?.tapped).toBe(true);
  q.turnNumber++;q.activePlayer='ai';startTurn(q,'ai',[]);expect(q.players.ai.board[0]?.tapped).toBe(true);
  q.turnNumber++;q.activePlayer='player';startTurn(q,'player',[]);expect(q.players.ai.board[0]?.tapped).toBe(false);
 });
 it('maid fetch returns one actual board maid before hand maid, and retrieves two bottle copies from deck',()=>{
  const {s,p,play}=fixture(id(50));p.deck=[{cardId:'dec12-black-067',instanceId:'b1'},{cardId:'dec12-black-067',instanceId:'b2'}];p.hand.push({cardId:'dec12-black-044',instanceId:'handmaid'});placeMinionInSlot(s,'player',getCardDef('dec12-black-044'),'boardmaid',0);
  const q=play();expect(q.players.player.board[0]).toBeNull();expect(q.players.player.deck.some(c=>c.instanceId==='boardmaid')).toBe(true);expect(q.players.player.hand.map(c=>c.instanceId).sort()).toEqual(['b1','b2','handmaid']);
 });
});
