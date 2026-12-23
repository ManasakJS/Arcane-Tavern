import {describe,expect,it} from 'vitest';
import {getCardDef,getBoardKeepChoiceBounds,getEffectiveCreatureStats} from '..';
import {resolveEffects,promoteW7Choice,settleCoreWhitePacts,applyDamage,placeMinionInSlot,healTarget} from '../effects';
import {dispatchAction} from '../reducer';
import {createCardPractice} from '../cardPractice';
import {resolveCombatDamage} from '../combat';
import {instanceManaCost} from '../mana';
import {computeProjectedPlayOptions} from '../../../server/playOptions';
import {projectStateForSeat} from '../../../server/projection';
const id=(n:number)=>'core-white-v2-'+String(n).padStart(3,'0');
const fixture=()=>{const s=createCardPractice('dec11-white-025',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.hand=[];p.graveyard=[];p.hero.hp=20;}return s;};
const play=(s:ReturnType<typeof fixture>,n:number)=>resolveEffects(s,'player',getCardDef(id(n)),'white-spell',undefined,[]);
const choose=(s:ReturnType<typeof fixture>,instanceId:string)=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[instanceId]}).state;
describe('White core private choices',()=>{
 it('W36 only reveals eligible deck items to caster, validates and moves exact instance',()=>{
  const s=fixture(),p=s.players.player;p.deck=[{instanceId:'red',cardId:'dec13-ember-005'},{instanceId:'yes',cardId:'dec11-white-025'},{instanceId:'big',cardId:'dec11-white-051'}];
  play(s,36);expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['yes']);
  expect(projectStateForSeat(s,'ai').pendingBoardKeepChoice?.privateCards).toBeUndefined();
  expect(computeProjectedPlayOptions(s,'player').boardKeepChoice?.cardCandidates.map(c=>c.instanceId)).toEqual(['yes']);
  expect(computeProjectedPlayOptions(s,'ai').boardKeepChoice).toBeUndefined();
  expect(getBoardKeepChoiceBounds(s,'player')).toEqual({min:1,max:1});expect(()=>choose(s,'red')).toThrow();
  const o=choose(s,'yes');expect(o.players.player.hand.map(c=>c.instanceId)).toEqual(['yes']);expect(o.players.player.deck).toHaveLength(2);
 });
 it('W37 returns a selected hand card then draws; old hand cannot choose from deck',()=>{
  const s=fixture(),p=s.players.player;p.deck=[{instanceId:'d',cardId:'dec11-white-025'}];p.hand=[{instanceId:'h',cardId:'dec11-white-002'},{instanceId:'other',cardId:'dec11-white-003'}];
  play(s,37);expect(()=>choose(s,'d')).toThrow();const o=choose(s,'h');expect(o.players.player.hand).toHaveLength(2);expect(o.players.player.hand.some(c=>c.instanceId==='other')).toBe(true);
 });
 it('W38 restricts to the top three and W86 only to the exact cards drawn',()=>{
  let s=fixture(),p=s.players.player;p.deck=Array.from({length:5},(_,i)=>({instanceId:'d'+i,cardId:'dec11-white-002'}));play(s,38);
  expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['d0','d1','d2']);expect(()=>choose(s,'d4')).toThrow();
  s=choose(s,'d1');expect(s.players.player.hand[0].instanceId).toBe('d1');
  s=fixture();p=s.players.player;p.hand=[{instanceId:'existing',cardId:'dec11-white-002'}];p.deck=Array.from({length:4},(_,i)=>({instanceId:'d'+i,cardId:'dec11-white-002'}));
  play(s,86);expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['d0','d1','d2']);expect(()=>choose(s,'existing')).toThrow();
  const o=choose(s,'d2');expect(o.players.player.hand.map(c=>c.instanceId)).toEqual(['existing','d0','d1']);expect(o.players.ai.hand[0].instanceId).toBe('d2');
 });
 it('W93 can only recall own Common/Rare creature from grave, not Legendary',()=>{
  const s=fixture(),p=s.players.player;p.graveyard=[{instanceId:'good',cardId:'dec11-white-025'},{instanceId:'bad',cardId:'dec11-white-051'}];
  play(s,93);expect(()=>choose(s,'bad')).toThrow();const o=choose(s,'good');expect(o.players.player.deck[0].instanceId).toBe('good');expect(o.players.player.graveyard[0].instanceId).toBe('bad');
 });
 it('W134 creates a silenced spirit with original max HP and dies after first block without original trigger',()=>{
  let s=fixture();const p=s.players.player;const original=getCardDef('dec11-white-051');p.graveyard=[{instanceId:'original',cardId:original.id}];play(s,134);s=choose(s,'original');
  const spirit=s.players.player.board.find(m=>m?.instanceId==='original')!;
  expect(spirit.coreWhiteSpiritOriginalId).toBe(original.id);expect(getEffectiveCreatureStats(s,spirit)).toMatchObject({attack:0,maxHealth:original.health,keywords:['WALL']});
  const attacker=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'attack',0);attacker.attack=1;
  s.activePlayer='ai';s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['attack'],blockers:{attack:['original']},blockedSnapshot:{attack:true},priorityPlayer:'player',tricksPassedBy:[]};
  const events:import('../events').GameEvent[]=[];resolveCombatDamage(s,events);
  expect(s.players.player.board.some(m=>m?.instanceId==='original')).toBe(false);expect(s.players.player.graveyard.some(c=>c.instanceId==='original'&&c.cardId===original.id)).toBe(true);
  expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED'&&e.sourceInstanceId==='original')).toBe(false);
 });
 it('W116 opponent chooses virtue; actual healing accumulates then permanent bonus and Vigilance',()=>{
  let s=fixture(),c=getCardDef(id(116)),m=placeMinionInSlot(s,'player',c,'listener',0);
  resolveEffects(s,'player',c,m.instanceId,undefined,[]);
  expect(s.pendingBoardKeepChoice?.playerId).toBe('ai');expect(()=>choose(s,'white-virtue-heal')).toThrow();
  s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-virtue-heal']}).state;
  s.players.ai.hero.hp=10;healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},6,[]);healTarget(s,'ai',undefined,{kind:'HERO',playerId:'ai'},3,[]);
  expect(s.players.player.board[0]?.attack).toBe(2);healTarget(s,'player',undefined,{kind:'HERO',playerId:'ai'},6,[]);
  m=s.players.player.board[0]!;expect(m.attack).toBe(6);expect(m.maxHealth).toBe(7);expect(m.keywords).toContain('VIGILANCE');
  s.timeOfDay='NIGHT';expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
 });
 it('W129 opponent replies first; rejecting defaults in caster timeout order and discounts both current hands only',()=>{
  let s=fixture();for(const p of Object.values(s.players)){p.deck=Array.from({length:5},(_,i)=>({instanceId:p.id+i,cardId:'dec11-white-025'}));p.hand=[{instanceId:p.id+'old',cardId:'dec11-white-025'}];}
  play(s,129);expect(s.pendingBoardKeepChoice?.playerId).toBe('ai');
  expect(computeProjectedPlayOptions(s,'ai').boardKeepChoice?.modeOptions.map(o=>o.id)).toEqual(['white-accept','white-reject']);
  expect(computeProjectedPlayOptions(s,'player').boardKeepChoice).toBeUndefined();
  s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-reject']}).state;
  expect(s.pendingBoardKeepChoice?.eligibleInstanceIds?.[0]).toBe('white-reject');expect(s.pendingBoardKeepChoice?.whiteOffer?.firstAccept).toBe(false);
  s=choose(s,'white-accept');expect(s.pendingBoardKeepChoice?.outcome).toBe('WHITE_OFFER_COLOR');s=choose(s,'white-color-WHITE');
  s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-color-WHITE']}).state;
  expect(s.pendingBoardKeepChoice).toBeUndefined();expect(s.players.player.hand).toHaveLength(3);expect(s.players.ai.hand).toHaveLength(2);
  expect(s.players.player.hand.every(c=>c.coloredManaDiscount?.WHITE===1)).toBe(true);expect(s.players.ai.hand.every(c=>c.coloredManaDiscount?.WHITE===2)).toBe(true);
 });
 it.each([1,2,3])('W129 both accept proposal %i with correct identity and generic transfer cost',(kind)=>{
  let s=fixture();for(const p of Object.values(s.players))p.deck=Array.from({length:6},(_,i)=>({instanceId:p.id+i,cardId:'dec11-white-025'}));
  play(s,129);s.pendingBoardKeepChoice!.whiteOffer!.kind=kind;
  s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-accept']}).state;s=choose(s,'white-accept');
  let steps=0;
  while(s.pendingBoardKeepChoice&&steps++<6){
    const p=s.pendingBoardKeepChoice;expect(p.privateCards?.length).toBeGreaterThan(0);
    s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:p.playerId,instanceIds:[p.privateCards![0].instanceId]}).state;
  }
  expect(s.pendingBoardKeepChoice).toBeUndefined();
  for(const p of Object.values(s.players)){
    expect(p.hand).toHaveLength(kind===1?1:kind===2?3:4);
    if(kind===1){expect(p.deck).toHaveLength(4);expect(p.graveyard).toHaveLength(1);}
    else {const given=p.hand.find(c=>c.instanceId.startsWith(p.id==='player'?'ai':'player'))!;expect(given.coreWhiteGenericCost).toBe(getCardDef(given.cardId).cost);expect(instanceManaCost(getCardDef(given.cardId),given,s,p.id).manaCost).toMatchObject({colored:{},generic:getCardDef(given.cardId).cost});}
  }
 });
 it('W97 gives a private three-card choice only if no damage reaches enemy hero HP',()=>{
  for(const breaks of [false,true]){
    const s=fixture(),p=s.players.player,q=s.players.ai;p.deck=Array.from({length:5},(_,i)=>({instanceId:'d'+i,cardId:'dec11-white-002'}));q.hero.armor=2;play(s,97);expect(q.hero.hp).toBe(24);
    applyDamage(s,'player',undefined,id(36),{kind:'HERO',playerId:'ai'},breaks?3:2,[]);
    s.turnNumber++;s.activePlayer='ai';settleCoreWhitePacts(s,'ai',[]);promoteW7Choice(s);
    if(breaks)expect(s.pendingBoardKeepChoice).toBeUndefined();
    else{expect(s.pendingBoardKeepChoice?.privateCards).toHaveLength(3);const chosen=s.pendingBoardKeepChoice!.privateCards![1].instanceId;expect(choose(s,chosen).players.player.hand[0].instanceId).toBe(chosen);}
  }
 });
});
