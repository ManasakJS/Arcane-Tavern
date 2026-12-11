import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction, getCardDef } from '@/engine';
import { buffCreature, healTarget, placeMinionInSlot } from '@/engine/effects';
import { getEffectiveCreatureStats } from '@/engine/positioning';

const ID = 'dec11-blue-065';
describe('Giant Ice Mountain', () => {
  it('pays forty blue mana and enters as a 0/40 Reach Wall even after a hand buff', () => {
    const {state} = createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:17});
    state.phase='PLAYING'; state.turnStep='MAIN_1'; state.activePlayer='player';
    state.players.player.manaPool.BLUE=40;
    state.players.player.hand=[{instanceId:'giant',cardId:ID,handAttackBonus:5}];
    const result = dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'giant',slotIndex:3});
    expect(result.state.players.player.manaPool.BLUE).toBe(0);
    expect(result.state.players.player.board[3]).toMatchObject({attack:0,health:40,maxHealth:40,keywords:['WALL','REACH']});
  });

  it('does not gain permanent, temporary or aura stats, but can be normally healed', () => {
    const {state} = createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:18});
    const giant = placeMinionInSlot(state,'player',getCardDef(ID),'giant',3);
    placeMinionInSlot(state,'player',getCardDef('timber_wolf_alpha'),'ally',4);
    buffCreature(state,giant,3,5,false,undefined,[]);
    buffCreature(state,giant,2,7,true,undefined,[]);
    expect(giant).toMatchObject({attack:0,health:40,maxHealth:40,tempAttackBonus:0,tempHealthBonus:0});
    expect(getEffectiveCreatureStats(state,giant)).toMatchObject({attack:0,health:40,maxHealth:40});
    buffCreature(state,giant,0,-3,false,undefined,[]);
    giant.health=30;
    healTarget(state,'player',undefined,{kind:'MINION',instanceId:'giant'},99,[]);
    expect(giant).toMatchObject({health:37,maxHealth:37});
  });
});
