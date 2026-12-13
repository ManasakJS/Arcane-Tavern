import {describe,expect,it} from 'vitest';
import {computeNextAiAction} from '../ai';
import {resolveCombatDamage} from '../combat';
import {getCardDef} from '../cardRegistry';
import {allocInstanceId, applyDamage, drawCards, phaseCreature, placeMinionInSlot, resolveDeaths, startTurn} from '../effects';
import {createMatch, dispatchAction, resolveMandatoryChoiceOnTimeout} from '../reducer';
import {resolveCombatWear, resolveStartOfTurnStatuses} from '../status';
import type {GameState, PlayerId} from '../types';
import type {GameEvent} from '../events';
import {canBlockAttacker,hasKeyword} from '../validation';
import {projectStateForSeat} from '../../../server/projection';

const queen='dec13-midas-036', excalibur='dec13-midas-037';
function field(owner: PlayerId='player') {
  const state=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:19}).state;
  Object.assign(state,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:3,activePlayer:owner,firstPlayer:owner,timeOfDay:'NIGHT'});
  for (const p of Object.values(state.players)) {p.hand=[];p.manaPool.YELLOW=40;p.maxManaPool.YELLOW=40;}
  return state;
}
function cast(s:GameState,owner:PlayerId,id:string,slotIndex?:number) {
  const instanceId=allocInstanceId(s);
  s.players[owner].hand.push({cardId:id,instanceId});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:owner,instanceId,slotIndex});
}

describe('Queen Aetheria and Excalibur',()=>{
  it('grants the owner permanent +5/+5 for mono-yellow creatures before and after her death, including phased creatures',()=>{
    const initial=field(), yellow=getCardDef('glo-yel-010');
    const ally=placeMinionInSlot(initial,'player',yellow,'ally',0);
    const other=placeMinionInSlot(initial,'ai',yellow,'other',0);
    const phased=placeMinionInSlot(initial,'player',yellow,'phased',2);
    phaseCreature(initial,phased.instanceId,[],{turns:3});
    let {state}=cast(initial,'player',queen,3);
    const q=state.players.player.board[3]!;
    expect(state.players.player.board[0]).toMatchObject({attack:ally.attack+5,maxHealth:ally.maxHealth+5});
    expect(state.players.player.phasedOut[0].minion.attack).toBe(phased.attack+5);
    expect(state.players.ai.board[0]?.attack).toBe(other.attack);
    expect(q).toMatchObject({attack:17,maxHealth:17});
    expect(hasKeyword(q,'VIGILANCE',state)).toBe(true);
    for(const keyword of ['REACH','FIRST_STRIKE','UNTIRING','HEALING'] as const) expect(hasKeyword(q,keyword,state)).toBe(true);
    resolveDeaths(state,[],new Set([q.instanceId]));
    expect(state.players.player.hand.some(c=>c.cardId===excalibur)).toBe(true);
    expect(placeMinionInSlot(state,'player',yellow,'late',4)).toMatchObject({attack:ally.attack+5,maxHealth:ally.maxHealth+5});
    state.players.player.deck.unshift({instanceId:'drawn',cardId:yellow.id});
    drawCards(state,'player',1,[]);
    state.players.player.manaPool.YELLOW=40;
    state=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'drawn',slotIndex:5}).state;
    expect(state.players.player.board[5]).toMatchObject({attack:ally.attack+5,maxHealth:ally.maxHealth+5});
    const different=getCardDef('dec12-gray-002');
    expect(placeMinionInSlot(state,'player',different,'different',6).attack).toBe(different.attack);
    expect(placeMinionInSlot(state,'ai',yellow,'late-other',4).attack).toBe(ally.attack);
  });
  it('halves actual card and status damage before armor, removes Wear only while the aura is active',()=>{
    const initial=field();
    const {state}=cast(initial,'player',queen,3);
    const q=state.players.player.board[3]!;
    const ally=placeMinionInSlot(state,'player',getCardDef('glo-pdf-yel-crew'),'ally',0);
    const enemy=placeMinionInSlot(state,'ai',getCardDef('glo-pdf-yel-crew'),'enemy',0);
    q.armor=2;
    expect(applyDamage(state,'ai',undefined,'firebolt',{kind:'MINION',instanceId:q.instanceId},7,[])).toBe(1);
    expect(q.armor).toBe(0);
    q.statuses.laceration=5;
    const events:GameEvent[]=[];
    resolveStartOfTurnStatuses(state,'player',events);
    expect(q.health).toBe(14);
    const before=ally.attack;
    resolveCombatWear(state,ally,'ATTACK',events);
    expect(ally.attack).toBe(before);
    resolveCombatWear(state,enemy,'ATTACK',events);
    expect(enemy.attack).toBeLessThan(enemy.baseAttack);
    resolveDeaths(state,events,new Set([q.instanceId]));
    resolveCombatWear(state,ally,'ATTACK',events);
    expect(ally.attack).toBeLessThan(before);
  });
  it('offers the two effects, kills only matching enemy creatures and suppresses their Final Triggers',()=>{
    const s=field();
    const fragile=placeMinionInSlot(s,'ai',getCardDef('glo-yel-010'),'army',0);
    const legendary=placeMinionInSlot(s,'ai',getCardDef(queen),'royalty',2);
    const friendly=placeMinionInSlot(s,'player',getCardDef(queen),'friendly',2);
    const {state}=cast(s,'player',excalibur);
    expect(state.pendingBoardKeepChoice).toMatchObject({outcome:'EXCALIBUR_CHOICE',playerId:'player',limit:1});
    expect(()=>dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[friendly.instanceId]})).toThrow();
    const resolve=(id:string)=>dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[id]});
    const wave=resolve('excalibur-wave');
    expect(wave.state.players.ai.board[0]).toBe(null);
    expect(wave.state.players.ai.board[2]?.instanceId).toBe(legendary.instanceId);
    expect(wave.events.some(e=>e.type==='MINION_DIED'&&e.instanceId===fragile.instanceId)).toBe(true);
    const duelled=resolve(legendary.instanceId);
    expect(duelled.state.players.ai.board[2]).toBe(null);
    expect(duelled.state.players.ai.graveyard.some(c=>c.instanceId===legendary.instanceId)).toBe(true);
    expect(duelled.state.players.ai.board[0]?.instanceId).toBe(fragile.instanceId);
    expect(duelled.events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
    expect(duelled.state.players.ai.hand.some(c=>c.cardId===excalibur)).toBe(false);
  });
  it('does not replace a destroyed creature with its death-trigger form',()=>{
    const s=field();
    const egg=placeMinionInSlot(s,'ai',getCardDef('red-rework-phoenix-egg'),'egg',2);
    const pending=cast(s,'player',excalibur).state;
    const choice=getCardDef(egg.cardId).rarity==='LEGENDARY'?egg.instanceId:'excalibur-wave';
    const {state,events}=dispatchAction(pending,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[choice]});
    expect(state.players.ai.board[2]).toBe(null);
    expect(state.players.ai.graveyard.some(c=>c.instanceId===egg.instanceId)).toBe(true);
    expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
  });
  it('allows a center-slot queen to attack without fatigue and remain awake during the day/night switch',()=>{
    const s=cast(field(),'player',queen,3).state;
    const q=s.players.player.board[3]!;
    q.summoningSickness=false;
    const selected=dispatchAction(s,{type:'ENTER_COMBAT',playerId:'player'}).state;
    const active=dispatchAction(selected,{type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:[q.instanceId]}).state;
    expect(active.players.player.board[3]?.tapped).toBe(false);
    s.dayNightTurnsElapsed=9;
    startTurn(s,'player',[]);
    expect(s.players.player.board[3]?.statuses.sleep).toBe(0);
  });
  it('blocks a flyer with Reach, strikes first, and self-heals from combat damage',()=>{
    const s=cast(field(),'player',queen,3).state;
    const q=s.players.player.board[3]!;
    Object.assign(q,{attack:6,health:7});
    const flyer=placeMinionInSlot(s,'ai',getCardDef('glo-yel-010'),'flyer',0);
    Object.assign(flyer,{attack:12,health:5,keywords:['FLYING']});
    expect(canBlockAttacker(q,flyer,s)).toBe(true);
    s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['flyer'],blockers:{flyer:[q.instanceId]},
      blockedSnapshot:{flyer:true},priorityPlayer:'ai',tricksPassedBy:[]};
    const events:GameEvent[]=[];
    resolveCombatDamage(s,events);
    expect(s.players.ai.board[0]).toBe(null);
    expect(s.players.player.board[3]?.health).toBe(10);
    expect(events).toContainEqual(expect.objectContaining({type:'COMBAT_STRIKE',step:'FIRST_STRIKE',attackerInstanceId:q.instanceId}));
  });
  it('gives the bot a public legitimate choice and mirrors it for PvP clients',()=>{
    const s=field('ai');
    placeMinionInSlot(s,'player',getCardDef(queen),'royalty',0);
    const {state}=cast(s,'ai',excalibur);
    const move=computeNextAiAction(state,'hard');
    expect(move).toMatchObject({type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['royalty']});
    expect(projectStateForSeat(state,'ai').pendingBoardKeepChoice).toMatchObject({playerId:'player',casterId:'player'});
    expect(dispatchAction(state,move!).state.players.player.board[0]).toBe(null);
    expect(resolveMandatoryChoiceOnTimeout(state).state.players.player.board[0]).toBe(null);
  });
});
