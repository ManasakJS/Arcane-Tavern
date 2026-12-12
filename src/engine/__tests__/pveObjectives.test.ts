import { describe, expect, it } from 'vitest';
import { getAllCards, getCardDef } from '../cardRegistry';
import { allocInstanceId, bounceCreature, phaseCreature, placeMinionInSlot } from '../effects';
import { getPveObjectiveSpec } from '../pveObjectives';
import { createMatch, dispatchAction, endTurnOnTimeout } from '../reducer';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../pveNpcMatches';
import { createEmptyManaPool } from '../mana';
import type { GameState } from '../types';

const cfg = { playerDeckId:'white_deck', seed:24 };
const campaign = (id:string) => createPveNpcMatch(id,cfg)!.state;
const play = (s:GameState) => {
  for (const playerId of ['player','ai'] as const) {
    s = dispatchAction(s,{type:'CONFIRM_MULLIGAN',playerId,replaceInstanceIds:[]}).state;
  }
  return s;
};
function main(s:GameState):GameState {
  if (s.turnStep !== 'MANA_PICK') return s;
  const playerId = s.activePlayer;
  return dispatchAction(s,{type:'PICK_TURN_MANA',playerId,color:s.players[playerId].hero.color}).state;
}
const end = (s:GameState) => dispatchAction(main(s),{type:'END_TURN',playerId:s.activePlayer});
function lethal(s:GameState) {
  const manaPool={...createEmptyManaPool(),RED:5};
  const target=s.players.ai;
  const player=s.players.player;
  const ready:GameState={
    ...s,activePlayer:'player',turnStep:'MAIN_1',
    players:{
      player:{...player,manaPickedThisTurn:true,manaPool,maxManaPool:{...manaPool},hand:[{instanceId:'npc-finale',cardId:'searing_ignition'}]},
      ai:{...target,hero:{...target.hero,hp:1,armor:0}},
    },
  };
  return dispatchAction(ready,{type:'PLAY_CARD',playerId:'player',instanceId:'npc-finale',target:{kind:'HERO',playerId:'ai'}});
}


describe('PvE objectives via real match transitions', () => {
  it('curates a validated objective for each of the 70 stage IDs, without entering normal games or the collection', () => {
    expect(PVE_NPC_MATCHES.every((n)=>getPveObjectiveSpec(n.id)?.description.length)).toBe(true);
    expect(getPveObjectiveSpec('not-a-stage')).toBeUndefined();
    expect(createMatch({...cfg,aiDeckId:'red_deck',aiDifficulty:'normal'}).state.pveObjective).toBeUndefined();
    const s = campaign('white-01');
    const protectedUnit = s.players.player.board.find(m=>m?.instanceId===s.pveObjective?.protectedId);
    expect(protectedUnit).toBeTruthy();
    expect(getCardDef(protectedUnit!.cardId).collectible).toBe(false);
    expect(getAllCards().some(c=>c.id === protectedUnit!.cardId)).toBe(false);
  });

  it('requires a real victory after reaching the escort target, including timeout end-turn paths', () => {
    let s=play(campaign('white-01'));
    const initial=s;
    expect(initial.pveObjective?.progress).toBe(0);
    let events;
    for (let i=0;i<9 && s.phase!=='GAME_OVER';i++) {
      const out=i===1?endTurnOnTimeout(main(s),s.activePlayer):end(s);
      s=out.state;
      events=out.events;
    }
    expect(initial.pveObjective?.progress).toBe(0);
    expect(s.phase).toBe('PLAYING');
    expect(s.winner).toBeNull();
    expect(s.pveObjective?.progress).toBe(s.pveObjective?.goal);
    expect(events?.some(e=>e.type==='GAME_OVER')).toBe(false);
    const out=lethal(s);
    expect(out.state.winner).toBe('PLAYER_WIN');
    expect(out.state.pveObjective?.status).toBe('WON');
    expect(out.events).toContainEqual(expect.objectContaining({type:'GAME_OVER',reason:'HP_ZERO',winner:'PLAYER_WIN'}));
  });

  it('does not clear the Episode after a duel victory without the required quest', () => {
    const out=lethal(main(play(campaign('white-01'))));
    expect(out.state.winner).toBe('PLAYER_WIN');
    expect(out.state.pveObjective).toMatchObject({status:'LOST',progress:0});
    expect(out.state.pveObjective?.resultDetail).toContain('ภารกิจยังไม่ครบ');
  });

  it('does not reward an escort failure or a player loss', () => {
    let s=main(play(campaign('white-01')));
    const marked=s.players.player.board.find(m=>m?.instanceId===s.pveObjective?.protectedId)!;
    marked.health=0;
    const out=end(s);
    expect(out.state.winner).toBe('AI_WIN');
    expect(out.state.pveObjective?.status).toBe('LOST');
    expect(out.events).toContainEqual(expect.objectContaining({type:'GAME_OVER',winner:'AI_WIN'}));
    s=play(campaign('purple-01'));
    expect(dispatchAction(s,{type:'CONCEDE',playerId:'player'}).state.pveObjective?.status).toBe('LOST');
  });

  it('does not count a temporary phase or a bounce to hand as clearing the marked target', () => {
    for(const removal of ['phase','bounce']){
      const s=main(play(campaign('gray-08')));
      const id=s.pveObjective!.targetId!;
      if(removal==='phase'){
        phaseCreature(s,id,[]);
        s.players.ai.phasedOut.find(e=>e.minion.instanceId===id)!.turnsRemaining=10;
      }else bounceCreature(s,id,[]);
      const out=end(s);
      expect(out.state.pveObjective?.progress).toBe(0);
      expect(out.state.winner).toBeNull();
    }
  });

  it('counts permanent removal but only ends the duel early for a missed deadline', () => {
    let s=main(play(campaign('blue-03')));
    const id=s.pveObjective!.targetId;
    s.players.ai.board.find(m=>m?.instanceId===id)!.health=0;
    const out=end(s);
    expect(out.state.pveObjective).toMatchObject({status:'ACTIVE',progress:1});
    expect(out.events).toContainEqual(expect.objectContaining({type:'MINION_DIED',instanceId:id}));
    expect(out.events.some(e=>e.type==='GAME_OVER')).toBe(false);

    s=play(campaign('white-02'));
    for(let i=0;i<12&&s.phase!=='GAME_OVER';i++)s=end(s).state;
    expect(s.pveObjective).toMatchObject({deadline:4,elapsedAiTurns:4,progress:0,status:'LOST'});
    expect(s.winner).toBe('AI_WIN');
  });

  it('marks formation progress only after actual player turns with the requested lanes occupied', () => {
    let s=play(campaign('blue-02'));
    if(s.activePlayer==='ai')s=end(s).state;
    s=end(s).state;
    expect(s.pveObjective?.progress).toBe(0);
    for(const slot of [0,6])placeMinionInSlot(s,'player',getCardDef('glo-yel-016'),allocInstanceId(s),slot);
    s=end(s).state; // AI turn
    expect(s.pveObjective?.progress).toBe(0);
    s=end(s).state;
    expect(s.pveObjective?.progress).toBe(1);
    s=end(s).state;
    const out=end(s);
    expect(out.state.pveObjective).toMatchObject({status:'ACTIVE',progress:2});
    expect(out.state.winner).toBeNull();
  });

  it('uses the real transforming Phoenix egg, not an inert lookalike', () => {
    const s=main(play(campaign('red-07')));
    const egg=s.players.ai.board.find(m=>m?.cardId==='red-rework-phoenix-egg')!;
    expect(egg).toBeTruthy();
    egg.health=0;
    const out=end(s);
    expect(out.state.players.ai.board.some(m=>m?.cardId==='red-rework-phoenix')).toBe(true);
    expect(out.state.pveObjective?.status).toBe('ACTIVE');
  });

  it('resolves actual opening meteor effects and does not award a survival-only victory', () => {
    let s=play(campaign('red-06'));
    expect(s.players.ai.pendingMeteors).toHaveLength(1);
    const unit=placeMinionInSlot(s,'player',getCardDef('glo-yel-016'),allocInstanceId(s),0);
    const events=[];
    for(let i=0;i<22&&s.phase!=='GAME_OVER'&&s.pveObjective!.progress<s.pveObjective!.goal;i++){
      const out=end(s);s=out.state;events.push(...out.events);
    }
    expect(events).toContainEqual(expect.objectContaining({type:'METEOR_IMPACT',cardId:'meteor_cataclysm'}));
    expect(events).toContainEqual(expect.objectContaining({type:'MINION_DIED',instanceId:unit.instanceId}));
    expect(s.winner).toBeNull();
    expect(s.pveObjective).toMatchObject({status:'ACTIVE',progress:5});
  });
});
