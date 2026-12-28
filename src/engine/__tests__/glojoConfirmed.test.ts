import {describe,it,expect} from 'vitest';
import {buildLegacyCardScenario as createCardPractice} from './legacyCardScenario';
import {dispatchAction,getCardDef,canPlayCard} from '..';
import {placeMinionInSlot} from '../effects';
import {combineLeviathanHand,changeCreatureForm,LEVIATHAN_PIECES,LEVIATHAN_COMBO} from '../glojoConfirmed';
import type {CardDefinition,CardInstance} from '../types';
describe('Confirmed GLOJO mechanics',()=>{
 const cards=(ids:readonly string[]):CardInstance[]=>ids.map((cardId,i)=>({cardId,instanceId:'id-'+i}));
 it('does not combine three pieces and a duplicate',()=>{
  const h=cards([...LEVIATHAN_PIECES.slice(0,3),LEVIATHAN_PIECES[0]]);
  expect(combineLeviathanHand(h,()=>{throw Error('No ID should be allocated');})).toBe(h);
 });
 it('combines automatically, keeps duplicate pieces and non-combo card instances',()=>{
  const h=cards(['other',...LEVIATHAN_PIECES,'other-2',LEVIATHAN_PIECES[0]]);
  Object.freeze(h);let seq=0;
  const r=combineLeviathanHand(h,()=>`combined-${++seq}`);
  expect(r).toEqual([h[0],{cardId:LEVIATHAN_COMBO,instanceId:'combined-1'},h[5],h[6]]);
  expect(combineLeviathanHand(r,()=>{throw Error('Already combined');})).toBe(r);
  expect(h).toHaveLength(7);
 });
 it('handles two independent full sets deterministically',()=>{
  const h=cards([...LEVIATHAN_PIECES,...LEVIATHAN_PIECES].reverse());let seq=0;
  expect(combineLeviathanHand(h,()=>`combined-${++seq}`)).toEqual([
   {cardId:LEVIATHAN_COMBO,instanceId:'combined-1'},{cardId:LEVIATHAN_COMBO,instanceId:'combined-2'},
  ]);
 });
 it('switches stats without replacing Eresa or resetting anything attached to her',()=>{
  const s=createCardPractice('squire_token',11)!;
  const base=getCardDef('squire_token');
  const day:CardDefinition={...base,id:'eresa-day',attack:5,health:5,keywords:[]};
  const night:CardDefinition={...base,id:'eresa-night',attack:12,health:12,keywords:['FLYING','LIFELINK','INFLICT_BLEED','UNTIRING']};
  const events:never[]=[];
  const m=placeMinionInSlot(s,'player',day,'eresa',3);
  m.attack=8;m.maxHealth=7;m.health=3;m.armor=2;m.tapped=true;m.summoningSickness=true;
  m.activatedUsedThisTurn=true;m.activatedUseCount=1;m.statuses.burn=2;m.statuses.wet=1;
  m.tempAttackBonus=3;m.tempHealthBonus=2;m.tempKeywords=['HASTE'];m.keywords=['REACH'];
  const before={...m};
  expect(changeCreatureForm(m,day,night)).toBe(true);
  expect(m).toMatchObject({...before,cardId:night.id,baseAttack:12,baseHealth:12,attack:15,maxHealth:14,health:10,keywords:['FLYING','LIFELINK','INFLICT_BLEED','UNTIRING','REACH']});
  expect(m.statuses).toBe(before.statuses);
  expect(s.players.player.board[3]).toBe(m);
  expect(events).toEqual([]);
  expect(changeCreatureForm(m,night,night)).toBe(false);
  expect(changeCreatureForm(m,night,day)).toBe(true);
  expect(m).toEqual(before);
 });
 it('automatically combines four pieces after a real draw, without touching the rival hand or graveyard',()=>{
  const s=createCardPractice('squire_token',6)!;
  const p=s.players.player,q=s.players.ai;
  p.hand=cards(LEVIATHAN_PIECES.slice(0,3));p.deck=cards(LEVIATHAN_PIECES.slice(3));
  q.hand=cards(LEVIATHAN_PIECES.slice(0,3));p.resources.BLACK=4;
  p.deck[0]!.instanceId='fourth';
  const grave=p.graveyard.length;
  const r=dispatchAction(s,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'BLACK'});
  expect(r.state.players.player.hand.map(c=>c.cardId)).toEqual([LEVIATHAN_COMBO]);
  expect(r.state.players.ai.hand).toEqual(q.hand);
  expect(r.state.players.player.graveyard).toHaveLength(grave);
  expect(s.players.player.hand).toHaveLength(3);
  expect(canPlayCard(r.state,'player',r.state.players.player.hand[0]!.instanceId).valid).toBe(true);
 });
 it('transforms on a game weather change without a summon event or instance replacement',()=>{
  const s=createCardPractice('dec11-white-053',12)!;
  const p=s.players.player;
  const night=getCardDef('dec12-purple-eresa-night'),day=getCardDef('dec12-purple-eresa-day');
  s.timeOfDay='NIGHT';
  const m=placeMinionInSlot(s,'player',night,'form-instance',3);
  m.tapped=true;m.armor=3;m.health-=2;m.statuses.burn=1;
  // Trigger the standard day toggle using a Field already supported by the reducer.
  p.hand[0]={cardId:'celestial_sanctuary_field',instanceId:'switch-day'};
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'switch-day'});
  expect(r.state.timeOfDay).toBe('DAY');
  expect(r.state.players.player.board[3]).toMatchObject({cardId:day.id,instanceId:'form-instance',health:3,armor:3,tapped:true,statuses:{burn:1}});
  expect(r.events.some(e=>'sourceInstanceId' in e&&e.sourceInstanceId==='form-instance'&&e.type==='BATTLECRY_TRIGGERED')).toBe(false);
  expect(r.events.some(e=>e.type==='MINION_SUMMONED'&&e.cardId===day.id)).toBe(false);
 });
 it('casts Blood Bargain for existing-color mana, ignores armor, and buffs allies only',()=>{
  const s=createCardPractice('dec12-purple-blood-bargain',15)!;
  const p=s.players.player, q=s.players.ai;
  p.hero.hp=20;p.hero.armor=9;
  const ally=p.board[0]!,enemy=q.board[0]!,ah=ally.maxHealth,eh=enemy.maxHealth, mana=p.manaPool.BLACK;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  expect(r.state.players.player.manaPool.BLACK).toBe(mana-4);
  expect(r.state.players.player.hero).toMatchObject({hp:16,armor:9});
  expect(r.state.players.player.board[0]!.maxHealth).toBe(ah+2);
  expect(r.state.players.ai.board[0]!.maxHealth).toBe(eh);
  expect(r.events).toContainEqual(expect.objectContaining({type:'HERO_HP_RESET',playerId:'player',hp:16}));
 });
});

describe('GLOJO rulings received after the first staging pass',()=>{
 it('casts the Leviathan combo on enemy creatures only and applies Wet/Freeze before damage',()=>{
  const cardId=LEVIATHAN_COMBO,s=createCardPractice(cardId,44)!;
  const both=Object.values(s.players),p=s.players.player,q=s.players.ai;
  const a=p.board[0]!, one=q.board[0]!, two=q.board[6]!;
  for(const m of [a,one,two]){m.health=m.maxHealth=20;m.armor=0;}
  both.forEach(x=>x.hero.hp=30);s.rngState=6274;
  for(const m of [one,two]){m.statuses.wet=1;m.statuses.wetTurns=[2];}
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  expect(r.state.players.player.manaPool.BLUE).toBe(p.manaPool.BLUE-10);
  expect(r.state.players.player.board[0]).toMatchObject({health:20,statuses:{wet:0,freeze:0}});
  for(const slot of [0,6])expect(r.state.players.ai.board[slot]).toMatchObject({health:12,statuses:{wet:0,freeze:0,frostResistance:1}});
  for(const x of Object.values(r.state.players))expect(x.hero).toMatchObject({hp:30,statuses:{wet:0,freeze:0}});
  expect(r.events.filter(e=>e.type==='DAMAGE_DEALT').map(e=>e.target)).toEqual([
    {kind:'MINION',instanceId:one.instanceId},{kind:'MINION',instanceId:two.instanceId},
  ]);
 });
 it('Scythe hits a legal enemy for six, draws one, and hits its own hero for two through armor',()=>{
  const s=createCardPractice('dec12-purple-reaperless-scythe',45)!;
  const p=s.players.player,q=s.players.ai;
  p.hero.hp=22;p.hero.armor=8;q.hero.hp=30;q.hero.armor=2;
  const cast={type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId} as const;
  expect(()=>dispatchAction(s,{...cast,target:{kind:'HERO',playerId:'player'}})).toThrow();
  const r=dispatchAction(s,{...cast,target:{kind:'HERO',playerId:'ai'}});
  expect(r.state.players.player.hero).toMatchObject({hp:20,armor:8});
  expect(r.state.players.ai.hero).toMatchObject({hp:26,armor:0});
  expect(r.state.players.player.hand).toHaveLength(1);
  expect(r.events.filter(e=>['DAMAGE_DEALT','CARD_DRAWN'].includes(e.type)).map(e=>e.type)).toEqual(['DAMAGE_DEALT','DAMAGE_DEALT','CARD_DRAWN']);
 });
 it('Eresa day aura prompts for exactly one friendly creature after piercing the enemy hero',()=>{
  const s=createCardPractice('squire_token',46)!;
  const p=s.players.player,q=s.players.ai;
  placeMinionInSlot(s,'ai',getCardDef('dec12-purple-eresa-day'),'day-form',3);
  p.hero.hp=22;p.hero.armor=7;q.hero.hp=18;s.timeOfDay='DAY';s.dayNightTurnsElapsed=0;
  const start=dispatchAction(s,{type:'END_TURN',playerId:'player'}).state;
  const target=q.board[0]!, other=q.board[6]!;
  expect(start.players.player.hero).toMatchObject({hp:18,armor:7});
  expect(start.players.ai.hero.hp).toBe(22);
  expect(start.pendingBoardKeepChoice).toMatchObject({playerId:'ai',outcome:'ERESA_HP_BUFF',limit:1});
  expect(()=>dispatchAction(start,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[p.board[0]!.instanceId]})).toThrow();
  expect(()=>dispatchAction(start,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[target.instanceId,other.instanceId]})).toThrow();
  const out=dispatchAction(start,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:[target.instanceId]}).state;
  expect(out.pendingBoardKeepChoice).toBeUndefined();
  expect(out.players.ai.board[0]).toMatchObject({attack:target.attack,maxHealth:target.maxHealth+4,health:target.health+4});
  expect(out.players.ai.board[6]?.maxHealth).toBe(other.maxHealth);
 });
 it('Eresa night form does not run the day aura at owner turn start',()=>{
  const s=createCardPractice('squire_token',47)!;
  placeMinionInSlot(s,'ai',getCardDef('dec12-purple-eresa-night'),'night-form',3);
  s.timeOfDay='NIGHT';s.dayNightTurnsElapsed=0;
  const end=dispatchAction(s,{type:'END_TURN',playerId:'player'}).state;
  expect(end.players.player.hero.hp).toBe(s.players.player.hero.hp);
  expect(end.pendingBoardKeepChoice).toBeUndefined();
 });
});

it('Leviathan normal call picks one while Abyssal call completes all four',()=>{
  const s=createCardPractice('dec11-blue-038',49)!;
  const p=s.players.player;
  const levi=getCardDef('dec11-blue-038'),def=levi.activatedAbility!;
  const m=placeMinionInSlot(s,'player',levi,'levi',3);
  m.summoningSickness=false;
  p.hand=[];
  expect(m).toMatchObject({attack:8,health:12,keywords:['REACH']});
  const action={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'levi',abilityId:def.id} as const;
  for(const xValue of [0,3,7,16])expect(()=>dispatchAction(s,{...action,xValue})).toThrow();
  const first=dispatchAction(s,{...action,xValue:1}).state;
  expect(first.players.player.manaPool.BLUE).toBe(12);
  expect(first.players.player.board[3]?.tapped).toBe(true);
  expect(first.players.player.hand.map(c=>c.cardId)).toEqual(LEVIATHAN_PIECES.slice(0,1));
  const m2=first.players.player.board[3]!;m2.tapped=false;m2.activatedUsedThisTurn=false;m2.diveState={level:'ABYSSAL'};first.turnNumber+=2;
  const second=dispatchAction(first,{...action,xValue:15}).state;
  expect(second.players.player.manaPool.BLUE).toBe(12);
  expect(second.players.player.hand.map(c=>c.cardId)).toEqual([LEVIATHAN_COMBO,LEVIATHAN_PIECES[0]]);
});

it('Leviathan Tail removes only Wet from enemy units and hero, then deals twice the stacks removed',()=>{
 const s=createCardPractice('dec11-blue-040',53)!;
 const p=s.players.player,q=s.players.ai,m=q.board[0]!,ally=p.board[0]!;
 m.health=m.maxHealth=12;m.statuses.wet=2;m.statuses.freeze=1;
 q.hero.hp=22;q.hero.statuses.wet=3;ally.statuses.wet=2;
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId}).state;
 expect(r.players.ai.board[0]).toMatchObject({health:8,statuses:{wet:0,freeze:1}});
 expect(r.players.ai.hero).toMatchObject({hp:16,statuses:{wet:0}});
 expect(r.players.player.board[0]!.statuses.wet).toBe(2);
});
it('freezes the two complementary groups of enemy slots as printed',()=>{
 for(const [id,slots] of [[LEVIATHAN_PIECES[0],[2,3,4]],[LEVIATHAN_PIECES[3],[0,1,5,6]]] as const){
  const s=createCardPractice(id,56)!,p=s.players.player,q=s.players.ai;
  q.board.fill(null);
  for(let j=0;j<7;j++)placeMinionInSlot(s,'ai',getCardDef('squire_token'),'enemy-'+j,j);
  s.rngState=6274;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId}).state;
  expect(r.players.ai.board.flatMap((m,j)=>m?.statuses.freeze?[j]:[])).toEqual(slots);
 }
});
it('a final pair can collapse the combo without leaving the hand above its size limit',()=>{
 const s=createCardPractice('dec11-blue-038',59)!,p=s.players.player;
 const c=getCardDef('dec11-blue-038'),m=placeMinionInSlot(s,'player',c,'levi',3);m.summoningSickness=false;
 m.diveState={level:'DEEP'};
 p.hand=[...Array.from({length:7},(_,i)=>({cardId:'squire_token',instanceId:'f'+i})),...LEVIATHAN_PIECES.slice(0,2).map((cardId,i)=>({cardId,instanceId:'p'+i}))];
 const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'levi',abilityId:c.activatedAbility!.id,xValue:12}).state;
 expect(r.players.player.hand).toHaveLength(8);
 expect(r.players.player.hand[7]?.cardId).toBe(LEVIATHAN_COMBO);
});
