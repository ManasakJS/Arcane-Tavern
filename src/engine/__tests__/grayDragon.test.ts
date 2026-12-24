import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,startTurn} from '../effects';
import {createMatch,dispatchAction} from '../reducer';
import {nextInt} from '../rng';
import type {GameState,GameAction,PlayerId} from '../types';
const id=(n:number)=>'dec12-gray-'+String(n).padStart(3,'0');
function fixture():GameState {
 const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:19}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:6,activePlayer:'player'});
 s.players.player.hand=[];s.players.player.manaPool.GRAY=40;
 s.clock.remainingMs.player=600_000;return s;
}
function put(s:GameState,n:number,slot:number,owner:PlayerId='player') {
 return placeMinionInSlot(s,owner,getCardDef(id(n)),owner+'-m-'+slot,slot);
}
function cast(s:GameState,n:number,options:Partial<Extract<GameAction,{type:'PLAY_CARD'}>>={}) {
 s.players.player.hand.push({instanceId:'play-'+n,cardId:id(n)});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'play-'+n,...options});
}
function next(s:GameState,turn:number) {
 const events:Parameters<typeof startTurn>[2]=[];
 s.turnNumber=turn;s.activePlayer=turn%2===0?'player':'ai';
 startTurn(s,s.activePlayer,events);s.turnStep='MAIN_1';return events;
}
describe('Gray temporal dragon',()=>{
 it('can pay one gray and 30 seconds once per turn for its own permanent +3/+3 without Tap',()=>{
   const {state}=cast(fixture(),31,{slotIndex:4});
   const base={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'play-31',abilityId:id(31)+'-ability'} as const;
   const {state:active}=dispatchAction(state,base);
   expect(active.players.player.board[4]).toMatchObject({attack:15,health:15,tapped:false});
   expect(active.clock.remainingMs.player).toBe(570_000);
   expect(active.players.player.manaPool.GRAY).toBe(21);
   expect(()=>dispatchAction(active,base)).toThrow();
 });
 it('claw chooses one of the next ten global turns, hits only creatures once, and emits the actual-impact event',()=>{
   const s=fixture(),expected=7+nextInt(s.rngState,10).value;
   put(s,26,2); put(s,17,0,'ai');put(s,28,5,'ai');
   const {state,events}=cast(s,51);
   const clock=state.clock.remainingMs.player;
   expect(state.players.player.scheduledGrayDragonClaws?.map(x=>x.dueTurn)).toEqual([expected]);
   expect(events.some(e=>e.type==='SCHEDULED_SPELL_IMPACT')).toBe(false);
   for(let t=7;t<expected;t++)expect(next(state,t).some(e=>e.type==='SCHEDULED_SPELL_IMPACT')).toBe(false);
   const impact=next(state,expected);
   expect(impact.filter(e=>e.type==='SCHEDULED_SPELL_IMPACT')).toMatchObject([{type:'SCHEDULED_SPELL_IMPACT',cardId:id(51),playerId:'player'}]);
   expect(state.players.player.board[2]).toBeNull();
   expect(state.players.ai.board[0]).toBeNull();expect(state.players.ai.board[5]?.health).toBe(4);
   expect(state.players.player.hero.hp).toBe(40);expect(state.players.ai.hero.hp).toBe(40);
   expect(state.clock.remainingMs.player).toBe(clock);
   expect(next(state,expected+1).some(e=>e.type==='SCHEDULED_SPELL_IMPACT')).toBe(false);
 });
 it('lets Advance Turns rebase hidden Claw and public Breath deadlines without a real turn start or extra draw',()=>{
   const s=fixture();put(s,28,0);const attacker=put(s,17,3,'ai');
   const first=cast(s,52).state;
   // One breath and one claw happen under the same shortcut without drawing.
   first.players.ai.phasedOut[0].grayDragonReturnTurn=8;
   first.players.player.scheduledGrayDragonClaws=[{dueTurn:8,sourceId:'other-claw'}];
   const before=first.players.player.deck.length;
   const {state,events}=cast(first,45);
   expect(state.turnNumber).toBe(6);
   expect(state.players.player.deck).toHaveLength(before);
   expect(events.some(e=>e.type==='TURN_STARTED')).toBe(false);
   expect(events.some(e=>e.type==='CREATURE_PHASED_IN'&&e.instanceId===attacker.instanceId)).toBe(true);
   expect(events.filter(e=>e.type==='SCHEDULED_SPELL_IMPACT')).toHaveLength(1);
   expect(state.players.ai.board[3]).toBeNull();
   expect(state.players.player.phasedOut[0]?.turnsRemaining).toBe(7);
 });
 it('phases both armies for eight owner turns and returns exact instances without another ETB',()=>{
   const s=fixture();const player=put(s,8,3),enemy=put(s,21,1,'ai');
   player.health=2;player.armor=2;
   const {state}=cast(s,52);
   expect(state.players.player.board.filter(Boolean)).toHaveLength(0);expect(state.players.ai.board.filter(Boolean)).toHaveLength(0);
   for(let t=7;t<21;t++)expect(next(state,t).some(e=>e.type==='CREATURE_PHASED_IN')).toBe(false);
   const enemyEvents=next(state,21);expect(state.players.ai.board[1]?.instanceId).toBe(enemy.instanceId);
   const events=next(state,22);
   expect(state.players.player.board[3]).toMatchObject({instanceId:player.instanceId,armor:2,health:2});
   expect(state.players.ai.board[1]?.instanceId).toBe(enemy.instanceId);
   expect([...enemyEvents,...events].filter(e=>e.type==='CREATURE_PHASED_IN')).toHaveLength(2);
   expect(events.some(e=>e.type==='MINION_SUMMONED')).toBe(false);
 });
});
