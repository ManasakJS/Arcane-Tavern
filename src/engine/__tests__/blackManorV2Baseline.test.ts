import { describe, it, expect } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';
import { getCardDef, getCollectibleCards } from '../cardRegistry';
import { canActivateAbility, canPlayCard } from '../validation';
import { applyDamage, placeMinionInSlot, resolveDeaths } from '../effects';
import { getEffectiveCreatureStats } from '../positioning';
import type { GameState } from '../types';

const skeleton='dec12-black-002';
const entry=(cardId:string,instanceId:string)=>({cardId,instanceId});
const setup=(id:string)=>{
  const s=createCardPractice(id,29)!;
  const p=s.players.player;
  p.board.fill(null);s.players.ai.board.fill(null);
  p.hand=[entry(id,'spell')];
  p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;
  const play=()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',...(getCardDef(id).type==='CREATURE'?{slotIndex:3}:{})}).state;
  return {s,p,play};
};
const pick=(s:GameState,instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
describe('Black V2 existing-card corrections',()=>{
  it('Bone Armor may select zero or six but rejects seven and twelve',()=>{
    const {p,play}=setup('dec12-black-006');
    p.graveyard=Array.from({length:12},(_,i)=>entry(skeleton,'b'+i));
    const q=play();
    expect(q.pendingBoardKeepChoice?.limit).toBe(6);
    const ids=p.graveyard.map(c=>c.instanceId);
    expect(pick(q,[]).players.player.hero.armor).toBe(q.players.player.hero.armor);
    expect(pick(q,ids.slice(0,6)).players.player.hero.armor).toBe(q.players.player.hero.armor+6);
    expect(()=>pick(q,ids.slice(0,7))).toThrow();
    expect(()=>pick(q,ids)).toThrow();
  });
  it.each([0,11,12,13])('Coins for the Dead taxes at most 12 distinct creatures with deterministic RNG (%i)',count=>{
    const {p,play}=setup('ccr-black-087');
    p.graveyard=[...Array.from({length:count},(_,i)=>entry(skeleton,'b'+i)),entry('ccr-black-087','spell-in-grave')];
    const first=play(),second=play();
    const taxed=(s:GameState)=>s.players.player.graveyard.filter(c=>c.coloredManaDiscount?.BLACK===-1).map(c=>c.instanceId);
    expect(taxed(first)).toHaveLength(Math.min(count,12));
    expect(taxed(second)).toEqual(taxed(first));
    expect(taxed(first)).not.toContain('spell-in-grave');
  });
  it('Skeleton Marionettist charges four printed mana, only once during an owner turn',()=>{
    const {p,play}=setup('ccr-black-058');
    p.graveyard=[entry('ccr-black-058','a'),entry('ccr-black-058','b'),entry('ccr-green-070','small')];
    const q=play();
    const m=q.players.player.board[3]!;
    m.summoningSickness=false;
    const activate=(s:GameState)=>dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:m.instanceId,abilityId:'corpsecraft'}).state;
    const a=activate(q);
    expect(a.pendingBoardKeepChoice?.graveCost).toBe(4);
    const done=pick(a,['a']);
    expect(done.players.player.board[3]?.activatedUsedThisTurn).toBe(true);
    expect(canActivateAbility(done,'player','MINION',m.instanceId,'corpsecraft').valid).toBe(false);
    expect(done.players.player.board.filter(c=>c?.cardId===skeleton)).toHaveLength(1);
  });
  it('DOOM costs ten, destroys printed cost <=10, and shares two uses across copies',()=>{
    const id='dec12-black-033';
    const {s}=setup(id);
    const d=getCardDef(id);
    const doom=placeMinionInSlot(s,'player',d,'doom',0);doom.summoningSickness=false;
    const second=placeMinionInSlot(s,'player',d,'second',1);second.summoningSickness=false;
    const third=placeMinionInSlot(s,'player',d,'third',2);third.summoningSickness=false;
    const testCard=(cardId:string,slot:number)=>placeMinionInSlot(s,'ai',getCardDef(cardId),'enemy'+slot,slot);
    testCard('glo-grn-013',1);
    testCard('glo-grn-023',2);
    const activate=(state:GameState,instanceId:string)=>dispatchAction(state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId,abilityId:'glojo-black-tap'}).state;
    const a=activate(s,doom.instanceId);
    expect(a.players.player.manaPool.BLACK).toBe(30);
    expect(a.players.ai.board[1]).toBeNull();
    expect(a.players.ai.board[2]?.cardId).toBe('glo-grn-023');
    const b=activate(a,second.instanceId);
    expect(b.players.player.manaPool.BLACK).toBe(20);
    expect(()=>activate(b,third.instanceId)).toThrow();
    expect(canActivateAbility(b,'player','MINION',third.instanceId,'glojo-black-tap').valid).toBe(false);
  });

  it('Pain Fanatic has printed 1/1 and activates strictly below 15 HP',()=>{
    const {s,p}=setup('dec13-purple-027');
    const card=getCardDef('dec13-purple-027');
    expect(card).toMatchObject({attack:1,health:1});
    const m=placeMinionInSlot(s,'player',card,'fanatic',1);
    p.hero.hp=15;expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:1,maxHealth:1});
    p.hero.hp=14;expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:3,maxHealth:3});
  });
  it('Gloam Scenthound has 3 HP and night +1 ATK; pain gamble costs four',()=>{
    expect(getCardDef('ex-black-004')).toMatchObject({attack:3,health:3});
    expect(getCardDef('dec13-purple-031')).toMatchObject({cost:4,manaCost:{colored:{BLACK:4}}});
  });
  it.each([['DAY',2],['NIGHT',3]] as const)('Dark Passage Toll deals %s board damage without healing', (time,amount)=>{
    const {s,p,play}=setup('dec12-black-024');s.timeOfDay=time;p.hero.hp=20;
    const own=placeMinionInSlot(s,'player',getCardDef('glo-grn-013'),'own',2);
    const enemy=placeMinionInSlot(s,'ai',getCardDef('glo-grn-013'),'enemy',3);
    const killed=placeMinionInSlot(s,'ai',getCardDef(skeleton),'dead',0);
    own.health=own.maxHealth=10;enemy.health=enemy.maxHealth=10;killed.armor=0;
    const q=play();
    expect(q.players.player.hero.hp).toBe(20);
    expect(q.players.player.manaPool.BLACK).toBe(34);
    expect(q.players.player.board[2]?.health).toBe(10-amount);
    expect(q.players.ai.board[3]?.health).toBe(10-amount);
    expect(q.players.ai.board[0]).toBeNull();
  });

  it.each([['ccr-black-014',3],['ccr-black-030',4],['ccr-black-031',8],['dec12-black-043',4],['glo-dr-06',2],['dec12-purple-blood-bargain',4],['ccr-black-061',4]] as const)('strict HP sacrifice for %s must leave at least one HP and ignore armor',(id,cost)=>{
    const {s,p,play}=setup(id);
    p.hero.armor=20;p.hero.hp=cost;
    expect(canPlayCard(s,'player','spell').valid).toBe(false);
    expect(()=>play()).toThrow();
    p.hero.hp=cost+1;
    const q=play();
    expect(q.players.player.hero.hp).toBe(1);
    expect(q.players.player.hero.armor).toBe(20);
    expect(q.players.player.hero.statuses.laceration).toBe(p.hero.statuses.laceration);
  });

  it.each([['ccr-black-029',3],['ccr-black-072',6],['dec12-black-023',3]] as const)('targeted spell %s cannot resolve or destroy without full HP payment',(id,cost)=>{
    const {s,p}=setup(id);
    const m=placeMinionInSlot(s,'ai',getCardDef(skeleton),'enemy',0);m.armor=0;
    p.hero.hp=cost;p.hero.armor=12;
    const cast=()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',target:{kind:'MINION',instanceId:m.instanceId}}).state;
    expect(()=>cast()).toThrow();
    expect(s.players.ai.board[0]?.instanceId).toBe('enemy');
    p.hero.hp=cost+1;
    const q=cast();
    expect(q.players.player.hero.hp).toBe(1);expect(q.players.player.hero.armor).toBe(12);
    expect(q.players.ai.board[0]).toBeNull();
  });
  it('two legacy Black spells use three printed Purple mana after registry normalization',()=>{
    for(const id of ['murder_blade','glo-dr-06'])expect(getCardDef(id).manaCost).toEqual({colored:{BLACK:3},generic:0});
  });

  it('Bloodseeking Vampire dies by day and has Flying/Blood Drain only at night, 2/1 base',()=>{
    const id='dec13-purple-035';
    const {s,p}=setup(id);s.timeOfDay='DAY';p.hero.hp=14;
    const card=getCardDef(id);
    expect(card).toMatchObject({attack:2,health:1});
    placeMinionInSlot(s,'player',card,'day',1);
    resolveDeaths(s,[]);
    expect(p.board[1]).toBeNull();
    s.timeOfDay='NIGHT';const m=placeMinionInSlot(s,'player',card,'night',1);
    expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:4,maxHealth:3,keywords:expect.arrayContaining(['FLYING'])});
    s.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[m.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
    s.players.ai.hero.statuses.bloodMark=3;s.players.ai.hero.armor=0;
    applyDamage(s,'player',m.instanceId,id,{kind:'HERO',playerId:'ai'},1,[],{combatAttack:true});
    expect(s.players.ai.hero.statuses.bloodMark).toBe(0);expect(p.hero.hp).toBe(17);
  });
  it('Skeleton Army pays twelve, moves real Skeletons from grave, and buffs existing Skeletons too',()=>{
    const id='dec12-black-036';const {s,p,play}=setup(id);
    expect(getCardDef(id)).toMatchObject({cost:12,type:'SORCERY'});
    const old=placeMinionInSlot(s,'player',getCardDef(skeleton),'old',0);
    const other=placeMinionInSlot(s,'player',getCardDef('ex-black-004'),'other',1);
    p.graveyard=[entry(skeleton,'g1'),entry(skeleton,'g2'),entry('ex-black-004','fuel')];
    const q=play();
    expect(q.players.player.manaPool.BLACK).toBe(28);
    expect(q.players.player.board.filter(m=>m?.cardId===skeleton)).toHaveLength(3);
    for(const mid of ['old','g1','g2']){
      const m=q.players.player.board.find(m=>m?.instanceId===mid)!;
      expect(getEffectiveCreatureStats(q,m)).toMatchObject({attack:5,maxHealth:5});
    }
    expect(getEffectiveCreatureStats(q,q.players.player.board[1]!)).toMatchObject({maxHealth:other.maxHealth});
    expect(q.players.player.graveyard.some(c=>c.instanceId==='fuel')).toBe(true);
    expect(q.players.player.graveyard.some(c=>c.instanceId==='g1'||c.instanceId==='g2')).toBe(false);
    expect(old.attack).toBe(1);
  });
  it('Bone Digester is collectible again and makes grave copies only after actual friendly death',()=>{
    const id='dec12-black-038';const {s,p}=setup(id);
    expect(getCollectibleCards().some(c=>c.id===id)).toBe(true);
    const maker=placeMinionInSlot(s,'player',getCardDef(id),'maker',0);maker.summoningSickness=false;
    const victim=placeMinionInSlot(s,'player',getCardDef('glo-grn-013'),'victim',1);
    p.graveyard=[];
    const q=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:maker.instanceId,abilityId:'bone-digestion',target:{kind:'MINION',instanceId:victim.instanceId}}).state;
    expect(q.players.player.board[1]).toBeNull();
    expect(q.players.player.graveyard.filter(c=>c.cardId===skeleton)).toHaveLength(10);
    expect(q.players.player.graveyard.some(c=>c.instanceId==='victim')).toBe(true);
  });

  it('Skeleton Queen summons 2/2 Titans into open slots then exiles only real named Skeleton cards for +1/+1 each',()=>{
    const queen='dec12-black-035',titan='black-v2-skeleton-titan';
    const {p,play}=setup(queen);
    const token=getCardDef(titan);
    expect(token).toMatchObject({cost:0,attack:2,health:2,collectible:false,effects:[],keywords:[]});
    p.hand.push(entry(skeleton,'hand-skeleton'),entry('ex-black-004','other-hand'));
    p.deck=[entry('ccr-black-018','deck-skeleton'),entry('ex-black-004','other-deck')];
    p.graveyard=[entry(skeleton,'grave-skeleton'),entry('ex-black-004','other-grave')];
    const q=play();
    expect(q.players.player.board.filter(m=>m?.cardId===titan)).toHaveLength(6);
    expect(q.players.player.hand.map(c=>c.instanceId)).toContain('other-hand');
    expect(q.players.player.deck.map(c=>c.instanceId)).toContain('other-deck');
    expect(q.players.player.graveyard.map(c=>c.instanceId)).toContain('other-grave');
    const all=[...q.players.player.hand,...q.players.player.deck,...q.players.player.graveyard];
    expect(all.some(c=>['hand-skeleton','deck-skeleton','grave-skeleton'].includes(c.instanceId))).toBe(false);
    const total=q.players.player.board.filter(Boolean).reduce((sum,m)=>sum+getEffectiveCreatureStats(q,m!).attack,0);
    expect(total).toBe(12+6*2+3);
  });

});
