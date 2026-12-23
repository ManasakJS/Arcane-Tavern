import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {placeMinionInSlot,settleCoreWhiteOaths,declareCoreWhiteAttack,resolveEffects,resolveDeaths,applyDamage} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
const setup=()=>{const s=createCardPractice('dec11-white-025',17)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.hero.hp=20;}return s;};
describe('White main set Oath independent of retired W7',()=>{
 it.each([['dec11-white-036','FLYING'],['core-white-v2-070','UNTIRING']] as const)('%s begins automatic oath and requires three full future owner turns', (id,kw)=>{
  const s=setup(),t=s.turnNumber,m=placeMinionInSlot(s,'player',getCardDef(id),'oath',0);
  expect(m.coreWhiteOath?.remaining).toBe(3);
  settleCoreWhiteOaths(s,'player',[]);expect(m.coreWhiteOath?.remaining).toBe(3);
  s.turnNumber=t+1;settleCoreWhiteOaths(s,'ai',[]);expect(m.coreWhiteOath?.remaining).toBe(3);
  for(let i=1;i<=3;i++){s.turnNumber=t+i*2;settleCoreWhiteOaths(s,'player',[]);if(i<3)expect(m.coreWhiteOath?.remaining).toBe(3-i);}
  expect(m.coreWhiteOath).toBeUndefined();expect(m.keywords).toContain(kw);expect(s.players.player.w7).toBeUndefined();
 });
 it('valid attack declaration breaks oath immediately without combat damage and cannot repeat',()=>{
  const s=setup(),m=placeMinionInSlot(s,'player',getCardDef('dec11-white-036'),'oath',0);m.summoningSickness=false;
  s.turnStep='DECLARE_ATTACKERS';s.combat={attackingPlayer:'player',defendingPlayer:'ai',priorityPlayer:'player',attackers:[],blockers:{},blockedSnapshot:{},tricksPassedBy:[]};
  const o=dispatchAction(s,{type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:[m.instanceId]}).state;
  const a=o.players.player.board[0]!;expect(a.coreWhiteOath).toBeUndefined();expect([a.attack,a.maxHealth]).toEqual([2,3]);
  expect(m.coreWhiteOath?.remaining).toBe(3);
  declareCoreWhiteAttack(o,'player',[a.instanceId],[]);expect([a.attack,a.maxHealth]).toEqual([2,3]);
 });
 it('W114 Endure restores Flying at night permanently and successful oath debuffs only enemies',()=>{
  const s=setup(),m=placeMinionInSlot(s,'player',getCardDef('dec11-white-045'),'judge',0);
  const foe=placeMinionInSlot(s,'ai',getCardDef('dec11-white-055'),'foe',0);
  s.timeOfDay='NIGHT';expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
  applyDamage(s,'ai','foe',foe.cardId,{kind:'MINION',instanceId:'judge'},1,[]);
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  for(let i=0;i<3;i++){s.turnNumber+=2;settleCoreWhiteOaths(s,'player',[]);}
  expect(foe.attack).toBe(4);expect(m.attack).toBe(3);
 });
 it('W126 only three completed oath members obtain Vigilance and cleanse, plus +3/+3 each',()=>{
  const s=setup(),def=getCardDef('core-white-v2-126'),all=[0,1,2].map(i=>placeMinionInSlot(s,'player',getCardDef('dec11-white-025'),'a'+i,i));
  for(const m of all){
   m.statuses.spore=1;resolveEffects(s,'player',def,'army',{kind:'MINION',instanceId:m.instanceId},[],0,def.multiCreatureTargets!.effects);
  }
  for(let i=0;i<3;i++){s.turnNumber+=2;settleCoreWhiteOaths(s,'player',[]);}
  for(const m of all){expect([m.attack,m.maxHealth]).toEqual([5,8]);expect(m.keywords).toContain('VIGILANCE');expect(m.statuses.spore).toBe(0);}
 });
 it('W146 aura reacts to own success, Arel stores healing and death uses last attack plus saved charge',()=>{
  const s=setup(),p=s.players.player,def=getCardDef('core-white-v2-146'),a=placeMinionInSlot(s,'player',def,'a',0),arel=placeMinionInSlot(s,'player',getCardDef('dec11-white-055'),'arel',1);
  resolveEffects(s,'player',def,'a',undefined,[]);
  expect(p.hero.maxHp).toBe(46);expect(p.hero.hp).toBe(20);
  for(let i=0;i<3;i++){s.turnNumber+=2;settleCoreWhiteOaths(s,'player',[]);}
  expect([a.attack,a.maxHealth]).toEqual([10,10]);expect(p.hero.maxHp).toBe(52);expect(arel.coreWhiteOathHealing).toBe(1);
  p.deck=Array.from({length:4},(_,i)=>({cardId:'dec11-white-025',instanceId:'d'+i}));p.hero.hp=20;
  arel.health=0;resolveDeaths(s,[]);
  expect(p.hero.hp).toBe(28);expect(p.hand).toHaveLength(4);
 });
});
