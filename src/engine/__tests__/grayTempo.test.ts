import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {phaseCreature,placeMinionInSlot,spendPlayerMana,startTurn} from '../effects';
import {withInstanceManaCost} from '../mana';
import {getEffectiveCreatureStats} from '../positioning';
import {createMatch,dispatchAction} from '../reducer';
import {END_TURN_HAND_LIMIT, type GameAction,type GameState} from '../types';
import {nextInt} from '../rng';

const id=(n:number)=>'dec12-gray-'+String(n).padStart(3,'0');
const get=(n:number)=>getCardDef(id(n));
function fixture():GameState {
 const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'blue_deck',aiDifficulty:'hard',seed:72}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:6,activePlayer:'player'});
 s.players.player.hand=[];s.players.player.manaPool.GRAY=30;s.players.player.maxManaPool.GRAY=30;
 s.clock.remainingMs.player=600_000;
 return s;
}
function cast(s:GameState,n:number,options:Partial<Extract<GameAction,{type:'PLAY_CARD'}>>={}) {
 s.players.player.hand.push({instanceId:'play-'+n,cardId:id(n)});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'play-'+n,...options});
}
function advance(s:GameState,t:number){
 const events:Parameters<typeof startTurn>[2]=[];
 s.turnNumber=t;s.activePlayer=t%2===0?'player':'ai';
 startTurn(s,s.activePlayer,events);s.turnStep='MAIN_1';return events;
}

describe('Gray tempo additions',()=>{
 it('charges a full five minutes, and exiles the surviving speedrunner at cast-turn end even if phased',()=>{
   const s=fixture();placeMinionInSlot(s,'player',get(35),'recorder',0);
   const {state}=cast(s,46,{slotIndex:1});
   expect(state.clock.remainingMs.player).toBe(300_000);
   expect(state.players.player.board[0]?.attack).toBe(2);
   expect(state.players.player.board[1]).toMatchObject({attack:5,health:1,summoningSickness:false});
   phaseCreature(state,'play-46',[]);
   const result=dispatchAction(state,{type:'END_TURN',playerId:'player'});
   expect(result.state.players.player.phasedOut).toHaveLength(0);
   expect(result.state.players.player.graveyard.some(c=>c.cardId===id(46))).toBe(false);
   expect(result.events.some(e=>e.type==='CREATURE_LEFT_BOARD'&&e.cardId===id(46)&&e.destination==='EXILE')).toBe(true);
 });
 it('does not cast the speedrunner with less than the clock payment',()=>{
   const s=fixture();s.clock.remainingMs.player=299_999;
   expect(()=>cast(s,46,{slotIndex:1})).toThrow();
 });
 it('schedules 47 using replay RNG and permanently removes it if the board is full at the exact global turn',()=>{
   const s=fixture(), expected=7+nextInt(s.rngState,24).value;
   const {state,events}=cast(s,47,{slotIndex:4});
   expect(state.players.player.phasedOut[0]).toMatchObject({grayTempoDueTurn:expected,turnsRemaining:0,grayTempoSecret:true});
   expect(events.find(e=>e.type==='CREATURE_PHASED_OUT')).toMatchObject({turns:0});
   for(let i=0;i<7;i++)placeMinionInSlot(state,'player',getCardDef('squire_token'),'s'+i,i);
   for(let t=7;t<=expected;t++)advance(state,t);
   expect(state.players.player.phasedOut).toHaveLength(0);
   state.players.player.board[4]=null;
   advance(state,expected+1);
   expect(state.players.player.board[4]).toBeNull();
 });
 it('returns Timewarp at three global turns into an actually free random slot with +3/+3',()=>{
   const {state}=cast(fixture(),48,{slotIndex:4});
   for(let i=0;i<7;i++)if(i!==1)placeMinionInSlot(state,'player',getCardDef('squire_token'),'s'+i,i);
   advance(state,7);advance(state,8);
   expect(state.players.player.board[1]).toBeNull();
   advance(state,9);
   expect(state.players.player.board[1]).toMatchObject({cardId:id(48),instanceId:'play-48',attack:9,health:9});
   expect(state.players.player.phasedOut).toHaveLength(0);
 });
 it('resolves a scheduled Gray pip once on its owner’s turn and spends it before regular mana',()=>{
   const s=fixture(),due=6+2*(1+nextInt(s.rngState,10).value);
   const {state}=cast(s,49);
   for(let t=7;t<=due;t++)advance(state,t);
   const p=state.players.player;
   expect(p.grayCoinManaThisTurn).toBe(1);
   expect(p.maxManaPool.GRAY).toBe(30);
   const before=p.manaPool.GRAY;
   spendPlayerMana(state,'player',{colored:{GRAY:1},generic:0},0,[]);
   expect(p.manaPool.GRAY).toBe(before-1);
   expect(p.grayCoinManaThisTurn).toBeUndefined();
   advance(state,due+1);
   expect(state.players.player.scheduledGrayManaTurns??[]).toHaveLength(0);
   expect(state.players.player.grayCoinManaThisTurn).toBeUndefined();
 });
 it('Old Pocket Watch costs 2 Gray + 30s and grants 2 Gray only on next owner turn; Accelerate is unchanged',()=>{
   const s=fixture();s.players.player.hand.push({instanceId:'watch',cardId:'gray-v2-033'});
   const {state}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'watch'});
   const p=state.players.player;
   expect(state.clock.remainingMs.player).toBe(570_000);expect(p.manaPool.GRAY).toBe(28);
   expect(p.maxManaPool.GRAY).toBe(30);expect(p.scheduledGrayManaTurns).toEqual([8,8]);
   advance(state,7);expect(state.players.player.grayCoinManaThisTurn).toBeUndefined();advance(state,8);
   expect(state.players.player.grayCoinManaThisTurn).toBe(2);expect(state.players.player.manaPool.GRAY).toBe(32);expect(state.players.player.maxManaPool.GRAY).toBe(30);
   advance(state,9);expect(state.players.player.grayCoinManaThisTurn).toBeUndefined();
   const original=cast(fixture(),1).state;expect(original.players.player.maxManaPool.GRAY).toBe(32);expect(original.clock.remainingMs.player).toBe(570_000);
 });
 it('never raises current mana beyond its cap nor defers a coin whose appointed turn was missed',()=>{
   const s=fixture();
   s.players.player.maxManaPool.GRAY=s.players.player.manaPool.GRAY=40;
   s.players.player.scheduledGrayManaTurns=[6,8,12];
   advance(s,8);
   expect(s.players.player.manaPool.GRAY).toBe(40);
   expect(s.players.player.grayCoinManaThisTurn).toBeUndefined();
   expect(s.players.player.scheduledGrayManaTurns).toEqual([12]);
 });
 it('charges the instance-specific pip for a printed zero-cost fish, leaving the catalog unchanged',()=>{
   const s=fixture();
   s.players.player.hand.push({instanceId:'test-fish',cardId:id(55),fixedManaPip:'GRAY'});
   s.players.player.manaPool.GRAY=0;
   const action={type:'PLAY_CARD',playerId:'player',instanceId:'test-fish',slotIndex:4} as const;
   expect(()=>dispatchAction(s,action)).toThrow();
   s.players.player.manaPool.GRAY=1;
   const result=dispatchAction(s,action).state;
   expect(result.players.player.manaPool.GRAY).toBe(0);
   expect(result.players.player.board[4]?.fixedManaPip).toBe('GRAY');
   expect(get(55).cost).toBe(0);
 });
 it('spends 15s on legal Flying targets only, removes the keyword through opponent turn and is once each turn',()=>{
   const s=fixture();
   const police=placeMinionInSlot(s,'player',get(54),'police',4);police.summoningSickness=false;
   const one=placeMinionInSlot(s,'ai',get(22),'f1',0);
   const two=placeMinionInSlot(s,'ai',get(22),'f2',1);
   const action={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:police.instanceId,abilityId:id(54)+'-ability'} as const;
   const result=dispatchAction(s,{...action,target:{kind:'MINION',instanceId:one.instanceId}});
   expect(result.state.clock.remainingMs.player).toBe(585_000);
   expect(getEffectiveCreatureStats(result.state,result.state.players.ai.board[0]!).keywords).not.toContain('FLYING');
   expect(()=>dispatchAction(result.state,{...action,target:{kind:'MINION',instanceId:two.instanceId}})).toThrow();
   advance(result.state,7);advance(result.state,8);
   expect(getEffectiveCreatureStats(result.state,result.state.players.ai.board[0]!).keywords).toContain('FLYING');
   expect(dispatchAction(result.state,{...action,target:{kind:'MINION',instanceId:one.instanceId}}).state.clock.remainingMs.player).toBe(570_000);
 });
 it('generates only non-retired non-Legendary fish to hand cap with up to three colored discount and floor one',()=>{
   const {state}=cast(fixture(),56);
   expect(state.players.player.hand).toHaveLength(END_TURN_HAND_LIMIT);
   for(const c of state.players.player.hand){
     const d=getCardDef(c.cardId),priced=withInstanceManaCost(d,c,state,'player');
     expect(d.name).toContain('ปลา');expect(d.rarity).not.toBe('LEGENDARY');expect(d.retired).not.toBe(true);
     const colored=Object.values(d.manaCost.colored).reduce((a,b)=>a+b,0);
     expect(priced.cost).toBe(d.cost===0?1:d.cost-Math.min(3,colored,Math.max(0,d.cost-1)));
     expect(Object.values(priced.manaCost.colored).reduce((a,b)=>a+b,priced.manaCost.generic)).toBe(priced.cost);
   }
   expect(get(55).cost).toBe(0);
   expect(withInstanceManaCost(get(55),{fixedManaPip:'GRAY'}).manaCost).toEqual({colored:{GRAY:1},generic:0});
 });
});
