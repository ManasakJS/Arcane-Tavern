import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,resolveEffects,resolveDeaths} from '../effects';
import {withInstanceManaCost} from '../mana';
import {dispatchAction} from '../reducer';
import {getValidTargetsForCard} from '../validation';
const setup=()=>{const s=createCardPractice('ccr-black-042',24)!;s.players.player.board.fill(null);s.players.ai.board.fill(null);s.players.player.hand=[];s.players.player.deck=[];s.players.player.graveyard=[];return s;};
describe('Manor V2 maid/wardrobe progression',()=>{
 it('head maid retrieves deck first and then grave copy with bonus, not retired maid ID',()=>{
  const s=setup(),p=s.players.player;p.deck=[{cardId:'manor-v2-025',instanceId:'deck'},{cardId:'dec13-purple-003',instanceId:'old'}];p.graveyard=[{cardId:'manor-v2-025',instanceId:'grave',handHealthBonus:1}];
  const d=getCardDef('dec13-purple-004');resolveEffects(s,'player',d,'head',undefined,[]);
  expect(p.hand).toMatchObject([{instanceId:'deck'},{instanceId:'grave',handHealthBonus:3}]);expect(p.deck.map(c=>c.instanceId)).toEqual(['old']);
 });
 it('mobilization fills slots with new maids and one bodyguard if head maid exists; actual ETBs apply',()=>{
  const s=setup(),p=s.players.player;placeMinionInSlot(s,'player',getCardDef('dec13-purple-004'),'head',0);
  resolveEffects(s,'player',getCardDef('manor-v2-019'),'rally',undefined,[]);
  expect(p.board.filter(m=>m?.cardId==='manor-v2-025')).toHaveLength(4);expect(p.board.filter(m=>m?.cardId==='manor-v2-014')).toHaveLength(1);expect(p.manorEvangelineCostDelta).toBe(-8);
 });
 it('both maid types apply printed royal costs in all zones, death does not refund the old discount',()=>{
  const s=setup(),p=s.players.player;
  const maid=placeMinionInSlot(s,'player',getCardDef('dec12-black-044'),'maid',0);
  resolveEffects(s,'player',getCardDef(maid.cardId),maid.instanceId,undefined,[]);
  const evaMaid=placeMinionInSlot(s,'player',getCardDef('manor-v2-025'),'eva-maid',1);
  resolveEffects(s,'player',getCardDef(evaMaid.cardId),evaMaid.instanceId,undefined,[]);
  expect(p.manorValerianCostDelta).toBe(-2);expect(p.manorEvangelineCostDelta).toBe(-2);
  maid.health=0;evaMaid.health=0;resolveDeaths(s,[]);
  expect(p.manorValerianCostDelta).toBe(0);expect(p.manorEvangelineCostDelta).toBe(0);
 });
 it('wardrobe discounts and improved dress apply even to future generated copies; dress restricted to either Evangeline form',()=>{
  const s=setup(),p=s.players.player;
  resolveEffects(s,'player',getCardDef('dec12-black-056'),'clothes',undefined,[]);
  const a=placeMinionInSlot(s,'player',getCardDef('dec12-black-046'),'cleaner',0);
  const b=placeMinionInSlot(s,'player',getCardDef('manor-v2-065'),'wardrobe',1);a.health=0;b.health=0;resolveDeaths(s,[]);
  for(const [id,c] of [['dec12-black-079',6],['dec13-purple-008',6]] as const)expect(withInstanceManaCost(getCardDef(id),{},s,'player').cost).toBe(c);
  s.timeOfDay='DAY';const eva=placeMinionInSlot(s,'player',getCardDef('dec13-purple-002'),'eva',0);placeMinionInSlot(s,'player',getCardDef('dec12-black-002'),'skeleton',1);
  p.hand=[{cardId:'dec13-purple-008',instanceId:'dress'}];expect(getValidTargetsForCard(s,'player','dress')).toEqual([{kind:'MINION',instanceId:'eva'}]);
  const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'dress',target:{kind:'MINION',instanceId:'eva'}}).state;
  expect(q.players.player.board[0]?.attack).toBe(eva.attack+4);expect(q.players.player.board[0]?.keywords).toContain('INFLICT_BLEED');
 });
 it('old peasant clothes permanently upgrades the present and future royal forms and reduces cost',()=>{
  const s=setup();const eva=placeMinionInSlot(s,'player',getCardDef('dec13-purple-002'),'eva',0);
  resolveEffects(s,'player',getCardDef('manor-v2-068'),'old-clothes',undefined,[]);
  const another=placeMinionInSlot(s,'player',getCardDef('dec13-purple-002'),'eva2',1);
  expect(eva.attack).toBe(13);expect(another.attack).toBe(13);expect(withInstanceManaCost(getCardDef('dec13-purple-001'),{},s,'player').cost).toBe(35);
 });
});
