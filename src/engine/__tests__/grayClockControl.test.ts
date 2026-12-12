import { describe, expect, it } from 'vitest';
import { computeNextAiAction } from '../ai';
import { findCardDef, getCardDef } from '../cardRegistry';
import { phaseCreature, placeMinionInSlot } from '../effects';
import { withInstanceManaCost } from '../mana';
import { createMatch, dispatchAction } from '../reducer';
import type { GameAction, GameState, PlayerId } from '../types';
import { canPlayCard } from '../validation';
import { projectStateForSeat } from '../../../server/projection';

const id = (row:number) => 'dec12-gray-' + String(row).padStart(3, '0');
function game(): GameState {
  const s = createMatch({playerDeckId:'gray_deck',aiDeckId:'blue_deck',aiDifficulty:'hard',seed:3561}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:6,activePlayer:'player',firstPlayer:'player'});
  s.players.player.hand = [];
  s.players.ai.hand = [];
  s.players.player.manaPool.GRAY = 20;
  s.players.ai.manaPool.GRAY = 20;
  return s;
}
function cast(s:GameState,n:number,who:PlayerId='player') {
  s.players[who].hand.push({instanceId:'cast-'+n,cardId:id(n)});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:who,instanceId:'cast-'+n});
}
function end(s:GameState, p:PlayerId=s.activePlayer):GameState {
  if(s.turnStep==='MANA_PICK') s=dispatchAction(s,{type:'PICK_TURN_MANA',playerId:p,color:s.players[p].deckColors[0]!}).state;
  return dispatchAction(s,{type:'END_TURN',playerId:p}).state;
}

describe('Gray delayed clock and AFK',()=>{
  it('advances live queued Draw/Blue/Gray/Train deadlines for both players and does not move actual turn/phase',()=>{
    const s=game();const p=s.players.player,a=s.players.ai;
    placeMinionInSlot(s,'player',getCardDef(id(37)),'locomotive',2,{isToken:true});
    p.board[2]!.grayTrainDueTurn=8;
    placeMinionInSlot(s,'ai',getCardDef(id(48)),'warp',4);
    phaseCreature(s,'warp',[],{turns:3});
    a.phasedOut[0]!.grayTempoDueTurn=8;
    p.scheduledGrayManaTurns=[8,10];
    p.scheduledGrayCore=[{turns:2,observedOwner:'player',sourceCardId:id(11),sourceInstanceId:'station',resolve:'SUMMON_PASSENGERS'}];
    a.scheduledBlueEffects=[{turns:3,dueTurn:9,sourceInstanceId:'blue',cardId:'mana_acceleration_ritual',effects:[{type:'DRAW_CARDS',count:1}]}];
    p.scheduledDraws=[{dueTurn:8,count:1}];
    const before={...s.stats};
    const {state,events}=cast(s,45);
    expect(state).toMatchObject({turnNumber:6,turnStep:'MAIN_1',activePlayer:'player',dayNightTurnsElapsed:s.dayNightTurnsElapsed});
    expect(state.stats.turnsPlayed).toBe(before.turnsPlayed);
    expect(state.players.player.board[2]).toMatchObject({cardId:id(41)});
    expect(state.players.ai.phasedOut).toHaveLength(0);
    expect(state.players.player.scheduledGrayManaTurns).toEqual([8]);
    expect(state.players.player.grayCoinManaThisTurn).toBe(1);
    expect(state.players.player.scheduledGrayCore?.[0]?.turns).toBe(1);
    expect(state.players.ai.scheduledBlueEffects?.[0]?.dueTurn).toBe(7);
    expect(state.players.player.scheduledDraws).toHaveLength(0);
    expect(events.some(event=>event.type==='TURN_STARTED')).toBe(false);
    expect(s.players.player.board[2]?.grayTrainDueTurn).toBe(8);
  });
  it('immediately fires a due Meteor exactly once; preserves owners/HP and due future deadlines',()=>{
    const s=game(),src='dec11-red-meteor-cataclysm';
    const printed=['red-rework-meteor-cataclysm','meteor_cataclysm',src].find(k=>findCardDef(k));
    expect(printed).toBeDefined();
    s.players.ai.pendingMeteors=[{dueTurn:8,amount:10,sourceInstanceId:'meteor',cardId:printed!},{dueTurn:13,amount:10,sourceInstanceId:'later',cardId:printed!}];
    const realDeck=s.players.player.deck.length;
    const {state,events}=cast(s,45);
    expect(events.filter(event=>event.type==='METEOR_IMPACT')).toHaveLength(1);
    expect(state.players.ai.pendingMeteors).toMatchObject([{dueTurn:11}]);
    expect(state.players.player.deck).toHaveLength(realDeck);
    expect(state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
    expect(state.players.player.hero.hp).toBe(s.players.player.hero.hp);
  });
  it('blocks every voluntary action, counts caster only including cast turn, then adds private discounted creatures',()=>{
    const s=game(); const {state:afk}=cast(s,57);
    expect(afk.players.player.grayAfkOwnerTurnsRemaining).toBe(3);
    for(const typ of ['ENTER_COMBAT','PICK_TURN_MANA','PLAY_CARD','ACTIVATE_ABILITY','USE_GRAVEYARD_RESOURCE','CONFIRM_BLOCKERS','PASS_COMBAT_TRICKS']){
      expect(()=>dispatchAction(afk,{type:typ,playerId:'player'} as GameAction)).toThrow('AFK');
    }
    expect(canPlayCard(afk,'player','not-a-card').valid).toBe(false);
    let a=end(afk);
    expect(a.players.player.grayAfkOwnerTurnsRemaining).toBe(2);
    a=end(a);
    expect(a).toMatchObject({activePlayer:'player',turnNumber:8,turnStep:'MAIN_1'});
    expect(a.players.player.grayAfkOwnerTurnsRemaining).toBe(2);
    a=end(a);expect(a.players.player.grayAfkOwnerTurnsRemaining).toBe(1);
    a=end(a);expect(a.players.player.grayAfkOwnerTurnsRemaining).toBe(1);
    const prevHand=a.players.player.hand.length;
    const out=dispatchAction(a,{type:'END_TURN',playerId:'player'});
    expect(out.state.players.player.grayAfkOwnerTurnsRemaining).toBeUndefined();
    const generated=out.state.players.player.hand.slice(prevHand);
    expect(generated).toHaveLength(2);
    expect(generated.map(entry=>getCardDef(entry.cardId).rarity)).toEqual(['EPIC','RARE']);
    for(const entry of generated){
      const def=getCardDef(entry.cardId),cost=withInstanceManaCost(def,entry,out.state,'player').manaCost;
      expect(def).toMatchObject({type:'CREATURE',collectible:true});
      expect(def.retired).not.toBe(true);
      expect((cost.generic??0)+Object.values(cost.colored).reduce((a,b)=>a+b,0)).toBe(1);
    }
    const own=projectStateForSeat(out.state,'player'), their=projectStateForSeat(out.state,'ai');
    expect(own.players.player.hand.slice(prevHand)).toEqual(generated);
    for(const entry of generated){
      expect(their.players.ai.hand.map(card=>card.cardId)).not.toContain(entry.cardId);
      expect(JSON.stringify(out.events)).not.toContain(entry.cardId);
    }
    expect(end(out.state).turnStep).toBe('MANA_PICK');
  });
  it('automatically skips blocks without accepting a locked PvP player action',()=>{
    const {state}=cast(game(),57);
    const a=end(state);
    const enemy=placeMinionInSlot(a,'ai',getCardDef(id(2)),'enemy',0);
    enemy.summoningSickness=false;
    const blocker=placeMinionInSlot(a,'player',getCardDef(id(2)),'blocker',0);
    blocker.summoningSickness=false;
    a.turnStep='MAIN_1';
    let result=dispatchAction(a,{type:'ENTER_COMBAT',playerId:'ai'});
    result=dispatchAction(result.state,{type:'CONFIRM_ATTACKERS',playerId:'ai',attackerInstanceIds:['enemy']});
    expect(result.state.turnStep).toBe('MAIN_2');
    expect(result.state.combat).toBeNull();
    expect(result.state.players.player.hero.hp).toBeLessThan(a.players.player.hero.hp);
    expect(result.state.players.player.grayAfkOwnerTurnsRemaining).toBe(2);
  });
  it('automatically completes a due return-slot choice without removing the locked seat End Turn button',()=>{
    const {state}=cast(game(),57);
    placeMinionInSlot(state,'player',getCardDef(id(2)),'phase',3);
    phaseCreature(state,'phase',[],{turns:1,chooseGraySlot:true,retryIfBoardFull:true});
    const result=end(end(state));
    expect(result.pendingBoardKeepChoice).toBeUndefined();
    expect(result.players.player.board.some(m=>m?.instanceId==='phase')).toBe(true);
    expect(result).toMatchObject({turnStep:'MAIN_1',activePlayer:'player'});
    expect(end(result).activePlayer).toBe('ai');
  });
  it('allows a locked AI to end, and advances neither its remaining turns nor day/night when resolving #45',()=>{
    const s=game();s.activePlayer='ai';
    const {state}=cast(s,57,'ai');
    expect(computeNextAiAction(state)).toEqual({type:'END_TURN',playerId:'ai'});
    const p=end(state);
    p.turnStep='MAIN_1';p.players.player.manaPool.GRAY=8;
    expect(cast(p,45).state.players.ai.grayAfkOwnerTurnsRemaining).toBe(2);
  });
});
