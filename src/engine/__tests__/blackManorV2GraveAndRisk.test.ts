import { describe,it,expect } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';
import { cleanupEndOfTurn, placeMinionInSlot, resolveEffects, resolveDeaths, startTurn } from '../effects';
import { getEffectiveCreatureStats } from '../positioning';
import { canActivateAbility, canPlayCard } from '../validation';
import { nextInt } from '../rng';
import type { GameState,PlayerId } from '../types';
const id=(n:number)=>'black-v2-'+n;
const sk='dec12-black-002';
const fixture=(n:number)=>{
 const d=getCardDef(id(n)),s=createCardPractice(d.id,61)!;const p=s.players.player;
 p.board.fill(null);s.players.ai.board.fill(null);p.hand=[{cardId:d.id,instanceId:'cast'}];p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;p.graveyard=[];
 const play=()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
 return {s,p,d,play};
};
const place=(s:GameState,side:PlayerId,cardId:string,slot:number,instanceId:string)=>placeMinionInSlot(s,side,getCardDef(cardId),instanceId,slot);
function seedFor(value:number){
 let seed=1;while(nextInt(seed,5).value!==value)seed++;return seed;
}
describe('Black V2 graveyard and HP risk',()=>{
 it('121 snapshots slots, pays 2 per missing patient and never refills a slot after ETB death',()=>{
   const {s,p,play}=fixture(121);
   for(let i=0;i<4;i++)place(s,'player',sk,i,'old'+i);
   p.hero.hp=8;expect(canPlayCard(s,'player','cast').valid).toBe(false);
   p.hero.hp=9;s.rngState=seedFor(0);
   const q=play();expect(q.players.player.hero.hp).toBe(1);
   expect(q.players.player.board.filter(m=>m?.cardId===id(130)).length).toBeLessThan(3);
   expect(q.players.player.board.filter(m=>m?.cardId===sk)).toHaveLength(4);
 });
 it.each([0,1,2,3,4])('130 patient resolves deterministic outcome %i once, never attacks itself',(outcome)=>{
   const {s,p}=fixture(121);p.hero.hp=10;
   const m=place(s,'player',id(130),3,'patient');
   const ally=place(s,'player',id(130),2,'ally');
   const enemy=place(s,'ai','glo-grn-013',3,'enemy');enemy.health=enemy.maxHealth=10;enemy.armor=0;
   s.rngState=seedFor(outcome);
   const marked=resolveEffects(s,'player',getCardDef(id(130)),m.instanceId,undefined,[]);
   resolveDeaths(s,[],marked);
   if(outcome===0)expect(p.board[3]).toBeNull();
   if(outcome===1)expect(enemy.health).toBe(8);
   if(outcome===2||outcome===3){expect(ally.health).toBe(1);expect(m.health).toBe(3);}
   if(outcome===4)expect(p.hero.hp).toBe(8);
 });
 it('155 requires >14 HP and at least one slot; refunds exactly 2 HP per unfilled slot without healing bonus',()=>{
   const {s,p,play}=fixture(155);
   for(let i=0;i<4;i++)place(s,'player',sk,i,'old'+i);
   p.hero.hp=14;expect(canPlayCard(s,'player','cast').valid).toBe(false);
   p.hero.hp=15;const q=play();expect(q.players.player.hero.hp).toBe(9);
   expect(q.players.player.board.filter(m=>m?.cardId===id(158))).toHaveLength(3);
   for(const m of q.players.player.board.filter(m=>m?.cardId===id(158)))expect(m).toMatchObject({attack:2,health:2});
   for(let i=4;i<7;i++)place(s,'player',sk,i,'old'+i);
   expect(canPlayCard(s,'player','cast').valid).toBe(false);
 });
 it('151 triggers on cast and next two owner turns; costs 2/4/6; temporarily buffs 1/2/3 different creatures',()=>{
   const {s,p,play}=fixture(151);p.hero.hp=20;
   for(let i=0;i<3;i++)place(s,'player',sk,i,'old'+i);
   const q=play();expect(q.players.player.hero.hp).toBe(18);
   const buff=()=>q.players.player.board.reduce((sum,m)=>sum+(m?.tempAttackBonus??0),0);
   expect(buff()).toBe(2);cleanupEndOfTurn(q,[],'player');
   q.activePlayer='ai';startTurn(q,'ai',[]);expect(q.players.player.hero.hp).toBe(18);
   q.activePlayer='player';startTurn(q,'player',[]);expect(q.players.player.hero.hp).toBe(14);expect(buff()).toBe(8);
   cleanupEndOfTurn(q,[],'player');q.activePlayer='player';startTurn(q,'player',[]);
   expect(q.players.player.hero.hp).toBe(8);expect(buff()).toBe(18);
 });
 it('157 picks non-Legendary non-token real own creatures without replacement; excess remains in grave and buffs resurrected creatures',()=>{
   const {s,p,play}=fixture(157);
   for(let i=0;i<5;i++)place(s,'player',sk,i,'old'+i);
   p.graveyard=[{cardId:'ex-black-004',instanceId:'a'},{cardId:'ex-black-004',instanceId:'b'},{cardId:'ex-black-004',instanceId:'c'},{cardId:'dec12-black-033',instanceId:'legend'},{cardId:id(131),instanceId:'token',createdToken:true}];
   const q=play();const risen=q.players.player.board.filter(m=>m?.cardId==='ex-black-004');
   expect(risen).toHaveLength(2);
   expect(q.players.player.graveyard.some(c=>c.instanceId==='legend')).toBe(true);expect(q.players.player.graveyard.some(c=>c.instanceId==='token')).toBe(true);
   expect(q.players.player.graveyard.filter(c=>c.cardId==='ex-black-004')).toHaveLength(1);
   const total=risen.reduce((sum,m)=>sum+getEffectiveCreatureStats(q,m!).attack,0);
   expect(total).toBe(s.timeOfDay==='NIGHT'?11:9);
 });
 it('125 buffs Skeletons on both sides and its per-instance Resource cost rises 2/4/8/10/10',()=>{
    const {s,p,play}=fixture(125);p.resources.BLACK=40;s.timeOfDay='DAY';
    place(s,'player',sk,0,'ally');place(s,'ai',sk,0,'enemy');
    let q=play();expect(q.players.player.board[0]?.attack).toBe(2);expect(q.players.ai.board[0]?.attack).toBe(2);
    const f=q.players.player.field!;
    let spent=0;
    for(const cost of [2,4,8,10,10]){
      q.players.player.field!.tapped=false;q.players.player.field!.activatedUsedThisTurn=false;
      const action={type:'ACTIVATE_ABILITY' as const,playerId:'player' as const,sourceKind:'FIELD' as const,instanceId:f.instanceId,abilityId:'necropolis-skeleton'};
      q=dispatchAction(q,action).state;spent+=cost;
      expect(q.players.player.resources.BLACK).toBe(40-spent);
    }
    expect(q.players.player.board.filter(Boolean)).toHaveLength(6);
 });
 it('156 mills one per true friendly grave death, draws legendary instead, and does not loop on milling',()=>{
    const {s,p,play}=fixture(156);
    p.deck=[{cardId:sk,instanceId:'mill'},{cardId:'dec12-black-033',instanceId:'legend'},{cardId:sk,instanceId:'remain'}];
    place(s,'player',sk,0,'a');place(s,'player',sk,1,'b');
    const q=play();resolveDeaths(q,[],new Set(['a','b']));
    expect(q.players.player.graveyard.some(c=>c.instanceId==='mill')).toBe(true);
    expect(q.players.player.hand.some(c=>c.instanceId==='legend')).toBe(true);
    expect(q.players.player.deck.map(c=>c.instanceId)).toEqual(['remain']);
 });
 it('156 Tap returns exactly two non-Legendary real cards to deck with seeded RNG and costs 8 Corpses',()=>{
    const {p,play}=fixture(156);p.resources.BLACK=8;
    p.graveyard=[{cardId:'ex-black-004',instanceId:'a'},{cardId:sk,instanceId:'b'},{cardId:'dec12-black-033',instanceId:'legend'},{cardId:id(131),instanceId:'token',createdToken:true}];
    const q=play();const field=q.players.player.field!;
    const a={type:'ACTIVATE_ABILITY' as const,playerId:'player' as const,sourceKind:'FIELD' as const,instanceId:field.instanceId,abilityId:'forgotten-recycle'};
    const r=dispatchAction(q,a).state;
    expect(r.players.player.resources.BLACK).toBe(0);expect(r.players.player.graveyard.map(c=>c.instanceId)).toEqual(['legend','token']);
    expect(r.players.player.deck.some(c=>c.instanceId==='a')).toBe(true);expect(r.players.player.deck.some(c=>c.instanceId==='b')).toBe(true);
    expect(canActivateAbility(r,'player','FIELD',field.instanceId,'forgotten-recycle').valid).toBe(false);
 });

 it('129 discards two distinct creatures; its new doll keeps the independently sampled printed ATK/HP through deck and play',()=>{
   const {s,p}=fixture(129);
   p.hand.push({cardId:'ex-black-004',instanceId:'a'},{cardId:'dec12-black-043',instanceId:'b'},{cardId:id(121),instanceId:'spell'});
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
   expect(()=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','spell']})).toThrow();
   const r=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','b']}).state;
   expect(r.players.player.graveyard.map(c=>c.instanceId)).toEqual(expect.arrayContaining(['a','b']));
   const doll=r.players.player.deck.find(c=>c.cardId===id(135))!;
   const stats=[doll.handAttackBonus!,1+(doll.handHealthBonus??0)];
   expect([3,4]).toContain(stats[0]);expect([3,6]).toContain(stats[1]);
   r.players.player.deck=r.players.player.deck.filter(c=>c.instanceId!==doll.instanceId);r.players.player.hand.push(doll);
   const cast=dispatchAction(r,{type:'PLAY_CARD',playerId:'player',instanceId:doll.instanceId,slotIndex:3}).state;
   expect(cast.players.player.board[3]).toMatchObject({attack:stats[0],maxHealth:stats[1]});
 });
 it('152 requires one or more Skeleton creature cards, not spells; exiles exactly selected cards for X damage',()=>{
   const {s,p}=fixture(152);
   p.graveyard=[{cardId:sk,instanceId:'a'},{cardId:'ccr-black-018',instanceId:'b'},{cardId:'dec12-black-036',instanceId:'named-spell'}];
   const victim=place(s,'ai','glo-grn-013',1,'target');victim.armor=0;victim.health=10;
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',target:{kind:'MINION',instanceId:'target'}}).state;
   expect(()=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[]})).toThrow();
   expect(()=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['named-spell']})).toThrow();
   const r=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','b']}).state;
   expect(r.players.ai.board[1]?.health).toBe(8);expect(r.players.player.graveyard.some(c=>c.instanceId==='named-spell')).toBe(true);
   expect(r.players.player.graveyard.some(c=>c.instanceId==='a'||c.instanceId==='b')).toBe(false);
 });

 it('118 searches up to two Vampire cards totaling at most eight printed mana and shuffles the rest',()=>{
   const {s,p}=fixture(118);
   p.deck=[{cardId:'dec13-purple-035',instanceId:'a'},{cardId:'dec13-purple-035',instanceId:'b'},{cardId:'dec12-black-056',instanceId:'c'},{cardId:id(105),instanceId:'costly'},{cardId:'ex-black-004',instanceId:'hound'}];
   const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
   expect(()=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['costly']})).toThrow();
   expect(()=>dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['hound']})).toThrow();
   const r=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','b']}).state;
   expect(r.players.player.hand.map(c=>c.instanceId)).toEqual(['a','b']);
   expect(r.players.player.deck.map(c=>c.instanceId).sort()).toEqual(['c','costly','hound']);
 });

});
