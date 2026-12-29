import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {resolveEffects,placeMinionInSlot,applyDamage,resolveDeaths,healTarget,resolveWhiteEndTurn} from '../effects';
import {createCardPractice} from '../cardPractice';
import {getValidTargetsForCard} from '../validation';
import {getEffectiveCreatureStats} from '../positioning';
import {handleConfirmAttackers} from '../combat';
const id=(n:number)=>'core-white-v2-'+String(n).padStart(3,'0');
const fixture=()=>{const s=createCardPractice('dec11-white-025',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.hand=[];p.graveyard=[];p.hero.hp=20;}return s;};
describe('White retribution and Asrael',()=>{
 it('W127 tracks absorbed hero damage, rejects other creatures and returns only a valid enemy',()=>{
  const s=fixture(),p=s.players.player,q=s.players.ai;
  const a=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',1);
  const l=placeMinionInSlot(s,'ai',getCardDef('dec11-white-051'),'legend',2);
  a.attack=6;p.hero.armor=10;s.activePlayer='ai';s.turnNumber=4;
  for(const m of [a,l])applyDamage(s,'ai',m.instanceId,m.cardId,{kind:'HERO',playerId:'player'},2,[],{combatAttack:true});
  expect(p.hero.hp).toBe(20);
  s.turnNumber++;s.activePlayer='player';p.hand=[{cardId:id(127),instanceId:'spell'}];q.deck=[{cardId:'dec11-white-025',instanceId:'gift'}];
  expect(getValidTargetsForCard(s,'player','spell')).toEqual([{kind:'MINION',instanceId:'a'}]);
  resolveDeaths(s,[],resolveEffects(s,'player',getCardDef(id(127)),'spell',{kind:'MINION',instanceId:'a'},[]));
  expect(p.hero.hp).toBe(20);expect(q.board[0]).toBeNull();expect(q.board[1]).toBe(b);expect(q.board[2]).toBe(l);expect(q.hand[0].instanceId).toBe('gift');
 });
 it('W128 destroys declared attackers even without actual damage, not undeclared enemies',()=>{
  let s=fixture();s.activePlayer='ai';s.turnNumber=4;s.turnStep='DECLARE_ATTACKERS';
  const a=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-002'),'b',1),c=placeMinionInSlot(s,'ai',getCardDef('dec11-white-051'),'c',2);
  for(const m of [a,b,c]){m.summoningSickness=false;m.tapped=false;m.statuses.sleep=0;}
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[],blockers:{},blockedSnapshot:{},priorityPlayer:'ai',tricksPassedBy:[]};
  s=handleConfirmAttackers(s,{type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:['a','c']}).state;
  s.turnNumber++;s.activePlayer='player';s.turnStep='MAIN_1';s.combat=null;
  resolveDeaths(s,[],resolveEffects(s,'player',getCardDef(id(128)),'wrath',undefined,[]));
  expect(s.players.ai.board[0]).toBeNull();expect(s.players.ai.board[1]?.instanceId).toBe('b');expect(s.players.ai.board[2]).toBeNull();
 });
 it('W157 snapshots actual card HP damage and friendly healing; no enemy healing discount or hero targets',()=>{
  const s=fixture(),p=s.players.player,q=s.players.ai;
  const a=placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a',0),b=placeMinionInSlot(s,'ai',getCardDef('dec11-white-025'),'b',0);
  a.health=a.maxHealth=b.health=b.maxHealth=20;
  q.hero.armor=2;applyDamage(s,'player','spell','dec11-white-016',{kind:'HERO',playerId:'ai'},8,[]);
  applyDamage(s,'ai','b',b.cardId,{kind:'MINION',instanceId:'a'},7,[],{combatAttack:true});
  healTarget(s,'player',undefined,{kind:'MINION',instanceId:'a'},3,[]);
  healTarget(s,'ai',undefined,{kind:'HERO',playerId:'player'},1,[]);
  expect([p.coreWhiteCardDamage,p.coreWhiteFriendlyHeal,q.coreWhiteCardDamage,q.coreWhiteFriendlyHeal??0]).toEqual([6,3,7,0]);
  const hp=[p.hero.hp,q.hero.hp];const prior=[a.health,b.health];
  resolveEffects(s,'player',getCardDef(id(157)),'wrath',undefined,[]);
  expect([a.health,b.health]).toEqual([prior[0]-3,prior[1]-7]);expect([p.hero.hp,q.hero.hp]).toEqual(hp);
 });
 it('W132 peaceful outcome discounts only cards already held, then each draws twice',()=>{
  const s=fixture();for(const p of Object.values(s.players)){
    p.hand=[{cardId:'dec11-white-025',instanceId:p.id+'h'}];p.deck=[0,1].map(i=>({cardId:'dec11-white-025',instanceId:p.id+'d'+i}));p.hero.hp=20;
  }
  resolveEffects(s,'player',getCardDef('dec11-white-043'),'oath',undefined,[]);
  s.turnNumber+=2;resolveWhiteEndTurn(s,[]);
  for(const p of Object.values(s.players)){expect(p.hero.hp).toBe(32);expect(p.hand).toHaveLength(3);expect(p.hand.slice(1).every(c=>!c.coloredManaDiscount)).toBe(true);}
 });
 it.each(['player','ai'] as const)('W152 is a live enemy-wide rarity aura on %s, including outside combat',side=>{
  const s=fixture(),enemy=side==='player'?'ai':'player';
  const a=placeMinionInSlot(s,side,getCardDef(id(152)),'asrael',3);
  expect(a).toMatchObject({attack:10,health:10,maxHealth:10});
  const ids=['dec11-white-025','dec11-white-019','dec11-white-035','dec11-white-051'];
  const foes=ids.map((d,i)=>placeMinionInSlot(s,enemy,getCardDef(d),'b'+i,i));
  const ally=placeMinionInSlot(s,side,getCardDef(ids[0]),'ally',0);ally.attack=8;
  for(const b of foes)b.attack=8;
  const reduction={COMMON:1,RARE:2,EPIC:3,LEGENDARY:4};
  const reduced=foes.map(b=>8-reduction[getCardDef(b.cardId).rarity??'COMMON']);
  expect(foes.map(b=>getEffectiveCreatureStats(s,b).attack)).toEqual(reduced);
  expect(getEffectiveCreatureStats(s,ally).attack).toBe(8);
  expect(foes.map(b=>b.attack)).toEqual([8,8,8,8]);
  s.combat={attackingPlayer:side,defendingPlayer:enemy,attackers:[a.instanceId],blockers:{asrael:foes.map(b=>b.instanceId)},blockedSnapshot:{},priorityPlayer:side,tricksPassedBy:[]};
  expect(foes.map(b=>getEffectiveCreatureStats(s,b).attack)).toEqual(reduced);
  s.combat=null;
  a.myrSeal={hp:1,attempts:1};
  expect(foes.map(b=>getEffectiveCreatureStats(s,b).attack)).toEqual([8,8,8,8]);
  delete a.myrSeal;
  expect(foes.map(b=>getEffectiveCreatureStats(s,b).attack)).toEqual(reduced);
  a.health=0;
  expect(foes.map(b=>getEffectiveCreatureStats(s,b).attack)).toEqual([8,8,8,8]);
  a.health=10;s.players[side].board[3]=null;s.players[enemy].board[6]=a;a.ownerId=enemy;a.slotIndex=6;
  expect(foes.map(b=>getEffectiveCreatureStats(s,b).attack)).toEqual([8,8,8,8]);
  expect(getEffectiveCreatureStats(s,ally).attack).toBe(8-reduction[getCardDef(ally.cardId).rarity??'COMMON']);
 });
});
