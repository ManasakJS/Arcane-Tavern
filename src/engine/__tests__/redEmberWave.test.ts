import {describe,expect,it} from 'vitest';
import {getAllCards,getCardDef} from '../cardRegistry';
import {buildCardScenario,createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {applyDamage,applyStatus,cleanupEndOfTurn,phaseCreature,placeMinionInSlot,resolveDeaths,resolveEffects} from '../effects';
import type {GameEvent} from '../events';
import {canPlayCard,getMultiCreatureSelections,getValidTargetsForCard} from '../validation';
import {emberStartTurn,getEmberSpiritFuel} from '../redEmber';
import {getEffectiveCreatureStats} from '../positioning';
import {withInstanceManaCost} from '../mana';
import {isFrozen} from '../types';
import {createEmptyStatuses} from '../status';
const id=(n:number)=>'dec13-ember-'+String(n).padStart(3,'0');
const P='player' as const,Q='ai' as const;
const gh=(p:typeof P|typeof Q)=>({kind:'HERO',playerId:p} as const);
const gm=(instanceId:string)=>({kind:'MINION',instanceId} as const);
const archive=(cardId:string,seed:number)=>buildCardScenario(getCardDef(cardId),seed);
const blank=()=>{const s=archive(id(18),384);for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.graveyard=[];p.hero.statuses=createEmptyStatuses();}return s;};
const board=(s:ReturnType<typeof blank>,side:typeof P|typeof Q,n:number,slot:number,key:string)=>placeMinionInSlot(s,side,getCardDef(id(n)),key,slot,{isToken:false});
const run=(s:ReturnType<typeof blank>,n:number,target?:ReturnType<typeof gm>|ReturnType<typeof gh>,stamp='face',events:GameEvent[]=[])=>
 resolveEffects(s,P,getCardDef(id(n)),stamp,target,events);
const field=(n:number)=>({cardId:id(n),instanceId:'field',ownerId:P,biome:'VOLCANO',tapped:false,activatedUsedThisTurn:false} as const);
const play=(s:ReturnType<typeof blank>,n:number,target?:ReturnType<typeof gm>|ReturnType<typeof gh>)=>{
 const p=s.players.player;p.hand.unshift({cardId:id(n),instanceId:'cast'});p.maxManaPool.RED=p.manaPool.RED=40;
 return dispatchAction(s,{type:'PLAY_CARD',playerId:P,instanceId:'cast',target,...(getCardDef(id(n)).type==='CREATURE'?{slotIndex:3}:{})});
};
describe('Empire of the Last Ember',()=>{
 it('preserves exactly 25 archived collectible definitions without exposing retired practice',()=>{
  const cards=getAllCards().filter(c=>c.id.startsWith('dec13-ember-'));
  expect(cards).toHaveLength(25);
  expect(cards.every(c=>c.retired&&createCardPractice(c.id,42)===null)).toBe(true);
  expect(cards.filter(c=>c.rarity==='LEGENDARY')).toHaveLength(5);
  expect(cards.every(c=>c.collectible&&c.color==='RED'&&Object.keys(c.manaCost.colored).every(k=>k==='RED')&&c.manaCost.generic===0)).toBe(true);
 });
 it('never treats the Overheat HP payment as armor damage or allows it to kill',()=>{
  const s=archive(id(15),42);const p=s.players.player;const instanceId=p.hand[0]!.instanceId;
  p.hero.hp=3;p.hero.armor=7;
  const action={type:'PLAY_CARD',playerId:P,instanceId,overheat:true} as const;
  expect(()=>dispatchAction(s,action)).toThrow();
  p.hero.hp=4;
  const r=dispatchAction(s,action);
  expect(r.state.players.player.hero).toMatchObject({hp:1,armor:7});
  expect(r.events.some(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='HERO')).toBe(false);
 });
 it('pays all Overheat in Flame without spending HP, or rejects it if short',()=>{
  const s=archive(id(15),42);const p=s.players.player;const instanceId=p.hand[0]!.instanceId;
  p.hero.hp=3;p.hero.armor=7;p.resources.RED=2;
  board(s,Q,4,0,'overheat-target');
  const action={type:'PLAY_CARD',playerId:P,instanceId,overheat:'FLAME'} as const;
  expect(()=>dispatchAction(s,action)).toThrow();
  p.resources.RED=3;
  const r=dispatchAction(s,action);
  expect(r.state.players.player.hero).toMatchObject({hp:3,armor:7});
  expect(r.state.players.player.resources.RED).toBe(1); // The resolved red spell then grants one Flame.
  expect(r.events).toContainEqual(expect.objectContaining({type:"RESOURCE_USED",color:"RED",costPaid:3}));
  expect(r.state.players.ai.board[0]?.health).toBe(2);
  expect(r.state.players.ai.board[0]?.statuses.burn).toBe(1);
 });
 it('detonates hero stacks up to four raw damage and removes Burn before armor',()=>{
  const s=blank(),p=s.players.ai;p.hero.armor=3;const before=p.hero.hp;p.hero.statuses.burn=3;
  run(s,18);
  expect(p.hero.statuses.burn).toBe(0);expect(p.hero.hp).toBe(before-1);
 });
});
describe('Ember triggers, ownership and battle timing',()=>{
 it('uses a deterministic 1-recipient Ignissa bonus after a distinct multi-target Burn',()=>{
  const s=blank();board(s,P,12,0,'queen');board(s,Q,4,0,'enemy-a');board(s,Q,4,1,'enemy-b');
  run(s,15);expect(s.players.ai.board.slice(0,2).map(m=>m?.statuses.burn).sort()).toEqual([1,2]);
  run(s,15);expect(s.players.ai.board.slice(0,2).map(m=>m?.statuses.burn).sort()).toEqual([2,3]);
  expect(s.players.player.emberQueenBonusTurn).toBe(s.turnNumber);
 });
 it('prompts for Ignissa own-turn upkeep only with enough Flame, then accepts pay or Burn',()=>{
  for(const mode of ['ember-queen-pay','ember-queen-burn']){
    const s=blank();board(s,P,12,0,'queen');s.players.player.resources.RED=2;
    emberStartTurn(s,P,[]);
    expect(s.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual(['ember-queen-pay','ember-queen-burn']);
    const out=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:P,instanceIds:[mode]}).state;
    expect(out.players.player.resources.RED).toBe(mode.endsWith('pay')?0:2);
    expect(out.players.player.hero.statuses.burn).toBe(mode.endsWith('pay')?0:1);
  }
  const s=blank();board(s,P,12,0,'queen');s.players.player.resources.RED=1;emberStartTurn(s,P,[]);
  expect(s.pendingBoardKeepChoice).toBeUndefined();expect(s.players.player.hero.statuses.burn).toBe(1);
 });
 it('preserves old combustion while Sunforge holds five owner-hero Burn and explodes once at EOT',()=>{
  const s=blank();const p=s.players.player,q=s.players.ai;p.field=field(25);p.resources.RED=0;
  const before=p.hero.hp;
  applyStatus(s,P,gh(Q),'burn',4,[]);expect(q.hero.statuses.burn).toBe(0);expect(q.hero.hp).toBeLessThan(q.hero.maxHp);
  applyStatus(s,Q,gh(P),'burn',5,[]);expect(p.hero.statuses.burn).toBe(5);expect(p.hero.hp).toBe(before);
  const victim=board(s,Q,4,0,'victim');cleanupEndOfTurn(s,[],P);
  expect(p.hero.statuses.burn).toBe(0);expect(p.hero.hp).toBe(before-5);expect(victim.health).toBe(2);expect(p.resources.RED).toBe(2);
  applyStatus(s,Q,gh(P),'burn',5,[]);cleanupEndOfTurn(s,[],P);
  expect(p.hero.statuses.burn).toBe(5);expect(p.hero.hp).toBe(before-5);
 });
 it('Molten Armor retaliates only for combat HP damage, no more than once per defender per turn',()=>{
  const s=blank(),target=board(s,P,1,0,'plate'),source=board(s,Q,4,0,'source');
  applyDamage(s,Q,'source',source.cardId,gm('plate'),1,[],{combatAttack:true});
  expect(target.health).toBe(5);expect(source.statuses.burn).toBe(0);
  applyDamage(s,Q,'source',source.cardId,gm('plate'),2,[]);expect(source.statuses.burn).toBe(0);
  applyDamage(s,Q,'source',source.cardId,gm('plate'),1,[],{combatAttack:true});
  applyDamage(s,Q,'source',source.cardId,gm('plate'),1,[],{combatAttack:true});
  expect(source.statuses.burn).toBe(1);
 });
 it('uses the Detonate cap after vulnerability and does not burn again',()=>{
  const s=blank(),m=board(s,Q,8,0,'victim');m.armor=1;m.statuses.laceration=3;m.statuses.vulnerable=1;m.statuses.burn=2;
  run(s,18);expect(m.statuses.burn).toBe(0);expect(m.armor).toBe(0);expect(m.health).toBe(5);
 });
 it('cancels Azragon Afterburn on leaving the board, and only triggers once on a later own turn',()=>{
  for(const away of [false,true]){
    const s=blank();const m=board(s,P,13,0,'dragon');run(s,13,undefined,'dragon');
    if(away)phaseCreature(s,'dragon',[]);
    s.turnNumber++;emberStartTurn(s,P,[]);expect(s.players.ai.hero.statuses.burn).toBe(away?0:2);
    emberStartTurn(s,P,[]);expect(s.players.ai.hero.statuses.burn).toBe(away?0:2);expect(m.emberAfterburnAt).toBeUndefined();
  }
 });
 it('Ritual sacrifices exactly one live real ally and applies snapshot ATK damage',()=>{
  const s=blank(),p=s.players.player,m=board(s,P,11,0,'sacrifice'),e=board(s,Q,8,0,'enemy');m.attack=20;
  p.resources.RED=0;p.hand=[{cardId:id(17),instanceId:'ritual'}];p.maxManaPool.RED=p.manaPool.RED=8;
  const choose={type:'PLAY_CARD',playerId:P,instanceId:'ritual'} as const;
  expect(()=>dispatchAction(s,{...choose,targets:[gm('sacrifice')]})).toThrow();
  const o=dispatchAction(s,{...choose,targets:[gm('sacrifice'),gm('enemy')]}).state;
  expect(o.players.player.board[0]).toBeNull();expect(o.players.ai.board[0]?.health).toBe(2);
  expect(o.players.player.resources.RED).toBeGreaterThanOrEqual(4);expect(e.health).toBe(10);
 });
 it('Spirit accepts only selected actual grave instances and keeps Flame separate',()=>{
  const s=blank(),p=s.players.player;
  p.hand=[{cardId:id(11),instanceId:'spirit'}];p.graveyard=[{cardId:id(1),instanceId:'fuel',graveyardOriginalOwnerId:Q},{cardId:id(2),instanceId:'back'}];
  p.manaPool.RED=p.maxManaPool.RED=11;p.resources.RED=0;
  expect(getEmberSpiritFuel(s,P).map(x=>x.instanceId)).toEqual(['fuel','back']);
  expect(canPlayCard(s,P,'spirit').valid).toBe(true);expect(canPlayCard(s,P,'spirit',0,3,[]).valid).toBe(false);
  const action={type:'PLAY_CARD',playerId:P,instanceId:'spirit',slotIndex:3} as const;
  expect(()=>dispatchAction(s,{...action,emberGraveIds:['fake']})).toThrow();
  const out=dispatchAction(s,{...action,emberGraveIds:['fuel']}).state.players.player;
  expect(out.manaPool.RED).toBe(0);expect(out.resources.RED).toBe(0);expect(out.hand.map(c=>c.instanceId)).toEqual(['back']);
 });
 it('requires Valkareth sacrifices by choice and prevents command on the entry turn; costs 5 Flame at 8 HP',()=>{
  const s=blank(),p=s.players.player;
  board(s,P,4,0,'a');board(s,P,5,1,'b');p.hand=[{cardId:id(14),instanceId:'boss'}];p.manaPool.RED=p.maxManaPool.RED=40;
  const act={type:'PLAY_CARD',playerId:P,instanceId:'boss',slotIndex:3} as const;
  expect(getMultiCreatureSelections(s,P,'boss')).toHaveLength(1);expect(()=>dispatchAction(s,{...act,targets:[gm('a')]})).toThrow();
  const t=dispatchAction(s,{...act,targets:[gm('a'),gm('b')]}).state;
  const ready={type:'ACTIVATE_ABILITY',playerId:P,sourceKind:'MINION',instanceId:'boss',abilityId:id(14)+'-ability',xValue:2} as const;
  t.players.player.resources.RED=5;t.players.player.hero.hp=8;expect(()=>dispatchAction(t,ready)).toThrow();
  t.turnNumber+=2;
  const out=dispatchAction(t,ready).state;
  expect(out.players.player.resources.RED).toBe(0);expect(t.players.ai.hero.hp-out.players.ai.hero.hp).toBe(4);
  expect(()=>dispatchAction(out,ready)).toThrow();
 });
 it('Pact clears Wet and Freeze, prevents damage once, but not sacrifice or direct destruction',()=>{
  const s=blank(),m=board(s,P,4,0,'saved');m.statuses.wet=2;m.statuses.freeze=1;m.statuses.innateFreeze=true;
  const before=s.players.player.hero.hp;run(s,23,gm('saved'));expect(isFrozen(m.statuses)).toBe(false);expect(m.statuses.wet).toBe(0);
  const events:GameEvent[]=[];applyDamage(s,Q,undefined,undefined,gm('saved'),10,events);resolveDeaths(s,events);
  expect(events.find(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='MINION')).toMatchObject({amount:3,remainingHp:1});
  expect(m.health).toBe(1);expect(s.players.player.hero.hp).toBe(before-4);
  run(s,23,gm('saved'));resolveDeaths(s,[],new Set(['saved']));
  expect(s.players.player.board[0]).toBeNull();expect(s.players.player.hero.hp).toBe(before-4);
 });
 it('respects first-spell discount and the floor-22 Emperor price',()=>{
  const s=blank(),p=s.players.player;board(s,P,6,0,'mage');p.field=field(25);
  const get=(n:number)=>withInstanceManaCost(getCardDef(id(n)),p.hand[0],s,P);
  p.hand=[{cardId:id(15),instanceId:'test',coloredManaDiscount:{RED:20}}];expect(get(14).cost).toBe(22);
  p.hand=[{cardId:id(15),instanceId:'test'}];expect(get(15).cost).toBe(5);
  const out=dispatchAction(s,{type:'PLAY_CARD',playerId:P,instanceId:'test'}).state;
  expect(out.players.player.hero.hp).toBe(p.hero.hp-1);expect(out.players.player.emberFirstSpellTurn).toBe(s.turnNumber);
 });
 it('applies Capital aura to qualifying red creatures and reevaluates Desperation immediately',()=>{
  const s=blank(),p=s.players.player;p.field=field(24);const m=board(s,P,4,0,'ally');
  p.hero.hp=16;expect(getEffectiveCreatureStats(s,m).attack).toBe(7);
  p.hero.hp=15;expect(getEffectiveCreatureStats(s,m).attack).toBe(8);
  const {state}=play(s,25);expect(state.players.player.hero.hp).toBe(12);
 });
});
it.each(getAllCards().filter(c=>c.id.startsWith('dec13-ember-')).map(c=>[c.id,c] as const))('%s retains historical reducer behavior in explicit archive fixture',(_,c)=>{
 const s=archive(c.id,440);const p=s.players.player,cast=p.hand[0]!.instanceId;
 const targets=c.multiCreatureTargets?getMultiCreatureSelections(s,P,cast)[0]:undefined;
 const target=!targets&&c.targetRequirement!=='NONE'?getValidTargetsForCard(s,P,cast)[0]:undefined;
 const effective=withInstanceManaCost(c,p.hand[0],s,P).cost;p.manaPool.RED=p.maxManaPool.RED=effective-1;
 expect(canPlayCard(s,P,cast,0,undefined,[]).valid).toBe(false);p.manaPool.RED=p.maxManaPool.RED=c.cost;
 const out=dispatchAction(s,{type:'PLAY_CARD',playerId:P,instanceId:cast,...(targets?{targets}:target?{target}:{}),...(c.type==='CREATURE'?{slotIndex:3}:{})});
 expect(out.events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===c.id)).toBe(true);
});
it('Rupture publishes armor stripping before ordinary damage and Spirit ignores created Knight tokens',()=>{
  const s=blank(),enemy=board(s,Q,1,0,'armor');enemy.armor=7;
  const events:GameEvent[]=[];run(s,21,gm('armor'),'cast-rupture',events);
  expect(events[0]).toMatchObject({type:'ARMOR_REMOVED',amount:4,newArmor:3});
  expect(events[1]).toMatchObject({type:'DAMAGE_DEALT',amount:1,armorAbsorbed:3});
  const generated=placeMinionInSlot(s,P,getCardDef(id(1)),'created-knight',0,{isToken:true});
  resolveDeaths(s,[],new Set([generated.instanceId]));
  expect(s.players.player.graveyard[0]).toMatchObject({cardId:id(1),createdToken:true});
  expect(getEmberSpiritFuel(s,P)).toEqual([]);
});
