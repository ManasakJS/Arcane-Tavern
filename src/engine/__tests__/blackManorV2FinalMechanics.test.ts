import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,startTurn,bounceCreature} from '../effects';
import {dispatchAction} from '../reducer';
import {castSalvage,recoverChest,chestOptions,settleDiveOwnersTurn} from '../salvage';
import {canActivateAbility,canPlayCard,getValidTargetsForCard} from '../validation';
const id=(n:number)=>'manor-v2-'+String(n).padStart(3,'0');
const f=(cid:string)=>{
 const s=createCardPractice('ccr-black-042',42)!;const p=s.players.player;
 p.board.fill(null);s.players.ai.board.fill(null);p.hand=[{cardId:cid,instanceId:'cast'}];p.deck=[];p.graveyard=[];p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;
 return {s,p,play:(opts:object={})=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',...opts}).state};
};
describe('Manor V2 last card mechanics',()=>{
 it.each([[7,2,0],[8,0,2],[15,1,1]])('prepare royals spends exactly %i Black and shuffles correct cards',(x,dress,armor)=>{
  const {s,play}=f(id(22));expect(canPlayCard(s,'player','cast',6).valid).toBe(false);expect(canPlayCard(s,'player','cast',9).valid).toBe(false);
  const q=play({xValue:x});expect(q.players.player.manaPool.BLACK).toBe(40-x);
  expect(q.players.player.deck.filter(c=>c.cardId==='dec13-purple-008')).toHaveLength(dress);expect(q.players.player.deck.filter(c=>c.cardId==='dec12-black-079')).toHaveLength(armor);
 });
 it.each([[4,'dec12-black-084','dec12-black-083'],[5,'dec12-black-085','dec12-black-082']] as const)('dinner pays exact cost %i once and grants exact menu',(x,a,b)=>{
  const {s,play}=f('dec12-black-081');expect(canPlayCard(s,'player','cast',0).valid).toBe(false);
  const q=play({xValue:x});expect(q.players.player.manaPool.BLACK).toBe(40-x);expect(q.players.player.hand.map(c=>c.cardId)).toEqual([a,b]);
 });
 it('chef queues one order, soup only on next own turn, cancels when leaving field',()=>{
  const {s}=f(id(32));placeMinionInSlot(s,'player',getCardDef('dec12-black-047'),'chef',0).summoningSickness=false;
  const act={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'chef',abilityId:'manor-chef-order'} as const;
  const q=dispatchAction(s,act).state;
  let r=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['manor-chef-soup']}).state;
  expect(canActivateAbility(r,'player','MINION','chef','manor-chef-order').valid).toBe(false);
  r.turnNumber++;r.activePlayer='ai';startTurn(r,'ai',[]);expect(r.players.player.hand.some(c=>c.cardId==='dec12-black-048')).toBe(false);
  r.turnNumber++;r.activePlayer='player';startTurn(r,'player',[]);expect(r.players.player.hand.some(c=>c.cardId==='dec12-black-048')).toBe(true);
  let cancel=dispatchAction(s,act).state;cancel=dispatchAction(cancel,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['manor-chef-special']}).state;
  bounceCreature(cancel,'chef',[]);expect(cancel.players.player.scheduledBlueEffects?.some(e=>e.cardId==='dec12-black-047')).toBe(false);
 });
 it('sunken heirloom normal route gives two temporary Black next turn, not salvage reward',()=>{
  const {s,p,play}=f(id(31));p.maxManaPool.BLACK=7;p.manaPool.BLACK=5;
  const q=play({castMode:'salvage-now'});expect(q.players.player.hand.some(c=>c.cardId===id(68))).toBe(false);
  q.turnNumber++;q.activePlayer='ai';startTurn(q,'ai',[]);
  q.turnNumber++;q.activePlayer='player';startTurn(q,'player',[]);
  expect(q.players.player.edenTemporaryMana?.BLACK).toBe(2);expect(q.players.player.maxManaPool.BLACK).toBe(7);
 });
 it('Salvage 5 grants the claimant, not necessarily the cast owner, max mana and the old clothes',()=>{
  const {s,p}=f(id(31));p.manaPool.BLACK=8;p.maxManaPool.BLACK=8;
  const slot=chestOptions(s,'player',id(31))[0]!.slot;
  castSalvage(s,'player','cast',slot,5,[]);
  expect(s.salvageChests?.[0]?.remaining).toBe(5);
  const enemy=s.players.ai;enemy.maxManaPool.BLACK=5;enemy.hand=[];
  const m=placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'diver',slot);
  s.activePlayer='ai';s.turnStep='MAIN_1';
  for(let i=0;i<5;i++){s.turnNumber+=2;m.tapped=false;m.summoningSickness=false;recoverChest(s,'ai',s.salvageChests![0]!.id,[m.instanceId],[]);s.turnNumber+=2;settleDiveOwnersTurn(s,'ai',[]);}
  expect(s.salvageChests).toHaveLength(0);expect(enemy.maxManaPool.BLACK).toBe(7);expect(enemy.hand.some(c=>c.cardId===id(68))).toBe(true);expect(p.maxManaPool.BLACK).toBe(8);
 });
 it('call servants picks exactly one real named manor card from deck',()=>{
  const {s,p,play}=f(id(32));p.deck=[{cardId:'dec12-black-051',instanceId:'manor'},{cardId:'ccr-black-042',instanceId:'no'}];
  const q=play();expect(q.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['manor']);
  const r=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['manor']}).state;
  expect(r.players.player.hand.map(c=>c.instanceId)).toEqual(['manor']);
 });
 it('summons one new meal-service maid and two wardrobe maids in correct order',()=>{
  const q=f(id(35)).play();expect(q.players.player.board.filter(Boolean).slice(0,3).map(m=>m?.cardId)).toEqual(['manor-v2-meal-maid',id(65),id(65)]);
 });
 it('close gates restricts to highest attacking ATK including ties, cancels and untaps exactly one',()=>{
  const {s,p,play}=f(id(55));s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
  p.field={instanceId:'manor',cardId:'dec12-black-051',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
  for(let i=0;i<4;i++){const m=placeMinionInSlot(s,'ai',getCardDef('ccr-black-018'),'att'+i,i);m.attack=i===0||i===1?6:2;m.tapped=true;}
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['att0','att1','att2','att3'],blockers:{att0:[],att1:[],att2:[],att3:[]},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  expect(getValidTargetsForCard(s,'player','cast').map(t=>t.kind==='MINION'&&t.instanceId)).toEqual(['att0','att1']);
  const q=play({target:{kind:'MINION',instanceId:'att0'}});expect(q.players.ai.board[0]?.tapped).toBe(false);expect(q.players.ai.board[1]?.tapped).toBe(true);
 });
});
