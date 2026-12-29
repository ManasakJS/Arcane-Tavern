import {describe,expect,it} from 'vitest';
import {buildCardScenario} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,placeAltar,resolveEffects,settleAltars,cloneGameState,resolveDeaths} from '../effects';
import {gbrRedId,gbrRedStartTurn,gbrRedPlayed,gbrRedPlayRequirement,applyGbrRedModeChoice} from '../redGbr';
import {dispatchAction,getBoardKeepChoiceBounds} from '../reducer';
const P='player' as const,Q='ai' as const;
const put=(s:ReturnType<typeof blank>,p:typeof P|typeof Q,id:string,k:string,i:number,hp=40)=>{
 const m=placeMinionInSlot(s,p,getCardDef(id),k,i);m.health=m.maxHealth=hp;return m;
};
const blank=()=>{const s=buildCardScenario(getCardDef(gbrRedId(124)),43);
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.altars=[null,null,null];p.field=null;p.hero.armor=0;p.hero.hp=40;p.maxManaPool.RED=p.manaPool.RED=30;}
 s.activePlayer=P;s.turnStep='MAIN_1';return s;};
const activate=(s:ReturnType<typeof blank>,n:number,id:string,target?:{kind:'MINION';instanceId:string})=>{
 const cardId=gbrRedId(n);placeAltar(s.players.player,{cardId,instanceId:id});resolveEffects(s,P,getCardDef(cardId),id,target,[]);
 return s.players.player.altars!.find(a=>a?.instanceId===id)!;
};
const start=(s:ReturnType<typeof blank>,side:typeof P|typeof Q)=>{s.turnNumber++;s.activePlayer=side;gbrRedStartTurn(s,side,[]);settleAltars(s,[]);};
const hand=(count:number,prefix:string)=>Array.from({length:count},(_,i)=>({cardId:gbrRedId(17),instanceId:prefix+i}));
describe('Patch 0.10003 Red rituals',()=>{
 it.each([[103,6],[104,6],[106,10],[107,10],[108,7],[110,6],[114,10],[116,6],[117,10]])('card %i is an Altar at cost %i',(n,cost)=>{
  expect(getCardDef(gbrRedId(n))).toMatchObject({type:'ALTAR',cost,manaCost:{colored:{RED:cost},generic:0}});
 });
 it('Horizon holds its own altar through pending choice then waits chosen owner turns',()=>{
  const s=blank(),m=put(s,Q,'ex-white-015','q',0),a=activate(s,108,'a');
  settleAltars(s,[]);expect(s.players.player.altars![0]).toBe(a);
  delete s.pendingBoardKeepChoice;applyGbrRedModeChoice(s,P,a.cardId,'gbr-turn-2',[],'a');
  start(s,Q);start(s,P);expect(m.health).toBe(40);expect(a.remaining).toBe(1);
  start(s,Q);start(s,P);expect(m.health).toBe(34);expect(s.players.player.altars![0]).toBeNull();
 });
 it('meteor waits three owner starts, preserves independent altar lifetimes',()=>{
  const s=blank(),m=put(s,Q,'ex-white-015','q',0);activate(s,106,'a');start(s,Q);start(s,P);
  const b=activate(s,106,'b');start(s,Q);start(s,P);start(s,Q);start(s,P);
  expect(m.health).toBe(25);expect(s.players.player.altars![0]).toBeNull();expect(b.remaining).toBe(1);
  start(s,Q);start(s,P);expect(m.health).toBe(10);expect(s.players.player.altars!.every(a=>a===null)).toBe(true);
 });
 it('closing flames affects both boards on the next four starts total',()=>{
  const s=blank(),a=put(s,P,'ex-white-015','p',0),b=put(s,Q,'ex-white-015','q',0);
  const x=put(s,P,'ex-white-015','x',3),y=put(s,Q,'ex-white-015','y',3);activate(s,114,'flame');
  start(s,Q);expect([a.health,b.health]).toEqual([37,37]);start(s,P);start(s,Q);start(s,P);
  expect([x.health,y.health]).toEqual([34,34]);expect(s.players.player.altars![0]).toBeNull();
 });
 it('ray stops when its selected slot empties even if immediately refilled',()=>{
  const s=blank(),m=put(s,Q,'ex-white-015','q',1);activate(s,103,'ray',{kind:'MINION',instanceId:m.instanceId});
  start(s,Q);expect(m.health).toBe(37);start(s,P);expect(m.health).toBe(37);
  m.health=0;resolveDeaths(s,[]);const replacement=put(s,Q,'ex-white-015','q2',1);
  settleAltars(s,[]);start(s,Q);expect(replacement.health).toBe(40);expect(s.players.player.altars![0]).toBeNull();
 });
 it('enemy-only field does not satisfy Archives or Furnace',()=>{
  const s=blank();s.players.ai.field={instanceId:'f',cardId:'volcanic_caldera_field',ownerId:Q,biome:'VOLCANO',tapped:false,activatedUsedThisTurn:false};
  expect(gbrRedPlayRequirement(s,P,getCardDef(gbrRedId(104)))).toBeTruthy();expect(gbrRedPlayRequirement(s,P,getCardDef(gbrRedId(110)))).toBeTruthy();
  s.players.player.field={...s.players.ai.field!,ownerId:P};expect(gbrRedPlayRequirement(s,P,getCardDef(gbrRedId(104)))).toBeUndefined();
 });
 it('Furnace modes resolve six or twelve and retire immediately; full altar rejects cast',()=>{
  for(const [mode,damage] of [['red-basic',6],['red-destroy-field',12]] as const){
   const s=blank();put(s,Q,'ex-white-015','q',0);
   s.players.player.field={instanceId:'f',cardId:'volcanic_caldera_field',ownerId:P,biome:'STONE',tapped:false,activatedUsedThisTurn:false};
   s.players.player.hand=[{cardId:gbrRedId(104),instanceId:'card'}];
   const action={type:'PLAY_CARD',playerId:P,instanceId:'card',target:{kind:'MINION',instanceId:'q'},castMode:mode} as const;
   s.players.player.altars=[{cardId:gbrRedId(106),instanceId:'a',remaining:3},{cardId:gbrRedId(106),instanceId:'b',remaining:3},{cardId:gbrRedId(106),instanceId:'c',remaining:3}];
   expect(()=>dispatchAction(s,action)).toThrow();
   s.players.player.altars=[null,null,null];
   const out=dispatchAction(s,action).state;
   expect(out.players.ai.board[0]?.health).toBe(40-damage);expect(out.players.player.altars!.every(a=>a===null)).toBe(true);
   expect(!!out.players.player.field).toBe(mode==='red-basic');
  }
 });
 it('Archives tracks only actual cards drawn by that source and removes played cards from its queue',()=>{
  const s=blank();s.players.player.field={instanceId:'f',cardId:'volcanic_caldera_field',ownerId:P,biome:'STONE',tapped:false,activatedUsedThisTurn:false};
  s.players.player.deck=hand(6,'d');s.players.player.hand=hand(1,'old');const a=activate(s,110,'archive');
  expect(a.gbrRedDrawIds).toHaveLength(6);const played=s.players.player.hand[1];gbrRedPlayed(s,P,played);s.players.player.hand.splice(1,1);s.players.player.hand.push(played);
  expect(a.gbrRedDrawIds).toHaveLength(5);for(let i=0;i<3;i++){start(s,Q);start(s,P);}
  expect(s.players.player.hand.map(k=>k.instanceId)).toEqual(['old0',played.instanceId]);
  expect(s.players.player.hero.hp).toBe(25);expect(s.players.player.altars![0]).toBeNull();
 });
 it('Oppression marks a maximum of two slots for exactly three enemy turns',()=>{
  const s=blank();const a=activate(s,116,'mark'),slot=a.gbrRedSlots![0];
  expect(a.gbrRedSlots).toHaveLength(2);const first=put(s,Q,'ex-white-015','first',slot);expect(first.statuses.burn).toBe(1);
  for(let i=0;i<3;i++){start(s,Q);start(s,P);}
  expect(s.players.player.altars![0]).toBeNull();s.players.ai.board[slot]=null;
  expect(put(s,Q,'ex-white-015','later',slot).statuses.burn).toBe(0);
 });
 it('Center Judgment deals eight at each center and leaves flanks unchanged',()=>{
  const s=blank(),a=put(s,P,'ex-white-015','p',3),b=put(s,Q,'ex-white-015','q',3),c=put(s,Q,'ex-white-015','f',0);
  resolveEffects(s,P,getCardDef(gbrRedId(70)),'judgment',undefined,[]);
  expect([a.health,b.health,c.health]).toEqual([32,32,40]);
 });
 it('command source IDs and counters remain distinct and cloned',()=>{
  const s=blank();s.players.player.hand=hand(4,'p');s.players.ai.hand=hand(4,'q');
  const a=activate(s,117,'cmd-a'),b=activate(s,117,'cmd-b');
  const clone=cloneGameState(s);gbrRedPlayed(clone,P,clone.players.player.hand[0]);
  expect(a.gbrRedCommand?.player?.played).toBe(0);expect(b.gbrRedCommand?.player?.played).toBe(0);
  for(const c of s.players.player.hand.slice(0,3))gbrRedPlayed(s,P,c);
  s.players.player.hand=s.players.player.hand.slice(3);expect(a.gbrRedCommand?.player?.remaining).toBe(0);
  expect(a.gbrRedCommand?.ai?.remaining).toBe(3);expect(s.players.player.hand[0].gbrRedCommandMark).toBeUndefined();
  for(let i=0;i<3;i++){start(s,Q);start(s,P);}
  expect(s.players.ai.hand).toHaveLength(0);expect(s.players.player.hand).toHaveLength(1);expect(s.players.player.altars!.every(a=>a===null)).toBe(true);
 });
 it('Valkarian can distribute at most four discards over separate turns and remains blocked thereafter',()=>{
  const s=blank(),v=put(s,P,gbrRedId(124),'v',3,12);v.summoningSickness=false;
  s.players.player.hand=hand(7,'h');const action={type:'ACTIVATE_ABILITY',playerId:P,sourceKind:'MINION',instanceId:'v',abilityId:gbrRedId(124)+'-ability'} as const;
  const a=dispatchAction(s,action).state;const b=dispatchAction(a,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:P,instanceIds:['h0','h1']}).state;
  expect(b.players.player.board[3]?.gbrRedValkarianDiscarded).toBe(2);b.turnNumber+=2;b.players.player.board[3]!.activatedUsedThisTurn=false;
  const c=dispatchAction(b,action).state;expect(getBoardKeepChoiceBounds(c,P)).toEqual({min:1,max:2});
  expect(()=>dispatchAction(c,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:P,instanceIds:['h2','h3','h4']})).toThrow();
  const d=dispatchAction(c,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:P,instanceIds:['h2','h3']}).state;
  d.turnNumber+=2;d.players.player.board[3]!.activatedUsedThisTurn=false;expect(()=>dispatchAction(d,action)).toThrow();
 });
});
