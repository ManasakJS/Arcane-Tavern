import { describe, expect, it } from 'vitest';
import { canActivateAbility, createMatch, dispatchAction, getCardDef, withInstanceManaCost, type GameState } from '..';
import { placeMinionInSlot, startTurn } from '../effects';
import { remapActionFromClient } from '../../../server/projection';

function setup() {
  const s = createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:29}).state;
  s.phase='PLAYING'; s.turnStep='MAIN_1'; s.activePlayer='player'; s.turnNumber=4; s.timeOfDay='DAY';
  s.players.player.hand=[];
  s.players.player.manaPool.BLUE=6;
  s.players.player.maxManaPool.BLUE=8;
  return s;
}
const defender = 'dec11-blue-002';
const spell='dec11-blue-027';
function readyDancer(s:GameState) {
  const dancer=placeMinionInSlot(s,'player',getCardDef('dec11-blue-047'),'dancer',1);
  dancer.summoningSickness=false;
  return dancer;
}
const act = {type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'dancer',
  abilityId:'dec11-blue-047-tap'} as const;

describe('Reverse Rain', () => {
  it('discounts only blue cards in hand during each tick and stops after the third start', () => {
    let s=setup();
    const caster=s.players.player;
    const ally=placeMinionInSlot(s,'player',getCardDef(defender),'ally',1);
    const ally2=placeMinionInSlot(s,'player',getCardDef(defender),'ally2',2);
    const foe=placeMinionInSlot(s,'ai',getCardDef(defender),'foe',1);
    ally.statuses.wetTurns=[5,5,5]; ally.statuses.wet=3;
    ally2.statuses.wetTurns=[5,5,5]; ally2.statuses.wet=3;
    foe.statuses.wetTurns=[5,5,5]; foe.statuses.wet=3;
    caster.hand=[{cardId:spell,instanceId:'rain'},{cardId:defender,instanceId:'crab'}, {cardId:'ex-multi-009',instanceId:'multicolor'}];
    caster.deck=[{cardId:defender,instanceId:'future-crab'}];
    s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'rain'}).state;
    const getCost=(instanceId:string)=>withInstanceManaCost(getCardDef(defender),s.players.player.hand.find(c=>c.instanceId===instanceId)).cost;
    expect(getCost('crab')).toBe(1);
    expect(s.players.player.board[1]?.statuses.wet).toBe(3);
    for(let i=0;i<3;i++) {
      s.turnNumber++;
      startTurn(s,i%2?'player':'ai',[]);
      expect(s.players.player.board[1]?.statuses.wet).toBe(2-i);
      expect(getCost('crab')).toBe(0);
      expect(s.players.player.hand.find(c=>c.instanceId==='multicolor')?.temporaryBlueManaDiscount).toBeUndefined();
      expect(s.players.ai.board[1]?.statuses.wet).toBe(3);
      if(i===1) expect(getCost('future-crab')).toBe(1); // drawn after this tick
      if(i===2) expect(getCost('future-crab')).toBe(0);
    }
    s.turnNumber++;
    startTurn(s,'player',[]);
    expect(getCost('crab')).toBe(1);
    expect(getCost('future-crab')).toBe(1);
    expect(s.players.player.scheduledBlueEffects).toHaveLength(0);
  });
});

describe('Skywater Dancer', () => {
  it('charges precisely the selected pool and cannot trigger both branches', () => {
    const s=setup(); readyDancer(s);
    expect(()=>dispatchAction(s,act)).toThrow('exactly one');
    const current=dispatchAction(s,{...act,paymentMode:'CURRENT_MANA'}).state;
    expect(current.players.player.manaPool.BLUE).toBe(3);
    expect(current.players.player.maxManaPool.BLUE).toBe(8);
    expect(current.players.player.hand.map(c=>c.cardId)).toEqual(Array(2).fill('dec11-blue-046'));
    expect(()=>dispatchAction(current,{...act,paymentMode:'MAX_MANA'})).toThrow();
    const max=dispatchAction(s,{...act,paymentMode:'MAX_MANA'}).state;
    expect(max.players.player.maxManaPool.BLUE).toBe(5);
    expect(max.players.player.manaPool.BLUE).toBe(3);
    expect(max.players.player.hand.map(c=>c.cardId)).toEqual(Array(6).fill('dec11-blue-046'));
  });
  it('allows the alternate mode only when its own cost is available, with seat mirroring', () => {
    const s=setup(); readyDancer(s);
    s.players.player.manaPool.BLUE=0;
    expect(canActivateAbility(s,'player','MINION','dancer',act.abilityId).valid).toBe(true);
    expect(()=>dispatchAction(s,{...act,paymentMode:'CURRENT_MANA'})).toThrow('Not enough mana');
    expect(dispatchAction(s,{...act,paymentMode:'MAX_MANA'}).state.players.player.maxManaPool.BLUE).toBe(5);
    expect(remapActionFromClient({...act,paymentMode:'MAX_MANA'},'ai')).toMatchObject({playerId:'ai',paymentMode:'MAX_MANA'});
  });
});
