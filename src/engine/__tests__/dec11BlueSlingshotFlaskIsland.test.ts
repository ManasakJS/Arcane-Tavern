import { describe, expect, it } from 'vitest';
import { canPlayCard, canUseGraveyardResource, createMatch, dispatchAction,
  getCardDef, getValidGraveyardResourceTargets, withInstanceManaCost, type GameState } from '..';
import { placeMinionInSlot, startTurn } from '../effects';

function setup(cardId:string) {
  const s=createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',seed:62,aiDifficulty:'normal'}).state;
  s.phase='PLAYING'; s.activePlayer='player'; s.turnStep='MAIN_1'; s.turnNumber=6;
  s.players.player.hand=[{cardId,instanceId:'test'}];
  s.players.player.maxManaPool.BLUE=8;
  s.players.player.manaPool.BLUE=6;
  return s;
}
const play = {type:'PLAY_CARD',playerId:'player',instanceId:'test'} as const;
const target={kind:'MINION',instanceId:'foe'} as const;
const big='dec11-blue-035';
function advance(state:GameState, playerId:'player'|'ai') {
  state.turnNumber++;
  state.activePlayer=playerId;
  startTurn(state,playerId,[]);
  state.turnStep='MAIN_1';
}

describe('Mana Slingshot', () => {
  it('only spends maximum Blue, caps X at 7, and deals deterministic individual hits to enemy creatures', () => {
    const s=setup('dec11-blue-023');
    s.players.player.manaPool.BLUE=0;
    placeMinionInSlot(s,'ai',getCardDef(big),'foe',2);
    placeMinionInSlot(s,'ai',getCardDef(big),'foe2',3);
    placeMinionInSlot(s,'player',getCardDef(big),'ally',2);
    expect(canPlayCard(s,'player','test',8).valid).toBe(false);
    expect(canPlayCard(s,'player','test',0).valid).toBe(false);
    const a=dispatchAction(s,{...play,xValue:7}), b=dispatchAction(s,{...play,xValue:7});
    expect(a.events).toEqual(b.events);
    expect(a.state.players.player.manaPool.BLUE).toBe(0);
    expect(a.state.players.player.maxManaPool.BLUE).toBe(1);
    const damage=a.events.filter(e=>e.type==='DAMAGE_DEALT');
    expect(damage).toHaveLength(7);
    expect(damage.every(e=>e.amount===1 && e.target.kind==='MINION' && ['foe','foe2'].includes(e.target.instanceId))).toBe(true);
  });
  it('clamps current mana to the lower cap without paying any current mana separately', () => {
    const s=setup('dec11-blue-023');
    const a=dispatchAction(s,{...play,xValue:3});
    expect(a.state.players.player.maxManaPool.BLUE).toBe(5);
    expect(a.state.players.player.manaPool.BLUE).toBe(5);
    expect(a.state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
  });
});

describe('Water Flask', () => {
  it('expires only the unused refill at the other player’s turn start', () => {
    const s=setup('dec11-blue-044');
    s.players.player.tappedLands.BLUE=2;
    const one=dispatchAction(s,play).state;
    const two=dispatchAction(one,play).state;
    expect(two.players.player.manaPool.BLUE).toBe(6);
    expect(two.players.player.tappedLands.BLUE).toBe(4);
    two.players.player.hand.push({cardId:'dec11-blue-002',instanceId:'crab'});
    const three=dispatchAction(two,{type:'PLAY_CARD',playerId:'player',instanceId:'crab',slotIndex:0}).state;
    expect(three.players.player.manaPool.BLUE).toBe(5);
    expect(three.players.player.tappedLands.BLUE).toBe(4);
    advance(three,'ai');
    expect(three.players.player.manaPool.BLUE).toBe(4);
    expect(three.players.player.flaskBlueThisTurn).toBeUndefined();
  });

  it('keeps the original instance on the first cast and consumes it after a free capped refresh', () => {
    const s=setup('dec11-blue-044');
    const one=dispatchAction(s,play).state;
    expect(one.players.player.hand).toEqual([{cardId:'dec11-blue-044',instanceId:'test',storedBlueMana:true}]);
    expect(one.players.player.manaPool.BLUE).toBe(4);
    expect(one.players.player.graveyard).toHaveLength(0);
    expect(withInstanceManaCost(getCardDef('dec11-blue-044'),one.players.player.hand[0]).manaCost).toEqual({colored:{},generic:0});
    one.players.player.manaPool.BLUE=7;
    const two=dispatchAction(one,play).state;
    expect(two.players.player.manaPool.BLUE).toBe(8);
    expect(two.players.player.maxManaPool.BLUE).toBe(8);
    expect(two.players.player.hand).toHaveLength(0);
    expect(two.players.player.graveyard).toContainEqual({cardId:'dec11-blue-044',instanceId:'test'});
  });
  it('requires the actual owner’s Main Phase for both casts', () => {
    const fresh=setup('dec11-blue-044');
    const stored=dispatchAction(fresh,play).state;
    for (const s of [fresh,stored]) {
      s.activePlayer='ai';
      expect(canPlayCard(s,'player','test').valid).toBe(false);
      s.turnStep='COMBAT_TRICKS';
      s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
      expect(canPlayCard(s,'player','test').valid).toBe(false);
    }
  });
});

describe('Great Ice Island', () => {
  it('replaces the Water Drop target, uses exactly one per Wet and limits the replacement to twice per turn', () => {
    let s=dispatchAction(setup('dec11-blue-053'),play).state;
    placeMinionInSlot(s,'ai',getCardDef(big),'foe',2);
    placeMinionInSlot(s,'player',getCardDef(big),'ally',2);
    s.players.player.resources.BLUE=7;
    expect(getValidGraveyardResourceTargets(s,'player','BLUE')).toEqual([target]);
    expect(canUseGraveyardResource(s,'player','BLUE')).toMatchObject({valid:true,effectiveCost:1,effectiveMaxUses:2});
    const use={type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'BLUE',target} as const;
    for(let i=0;i<2;i++) s=dispatchAction(s,use).state;
    expect(s.players.player.resources.BLUE).toBe(5);
    expect(s.players.ai.board[2]?.statuses.wet).toBe(2);
    expect(canUseGraveyardResource(s,'player','BLUE').valid).toBe(false);
    expect(s.players.player.board[2]?.maxHealth).toBe(getCardDef(big).health);
    s.players.player.field=null;
    expect(getValidGraveyardResourceTargets(s,'player','BLUE')).toEqual([{kind:'MINION',instanceId:'ally'}]);
  });
  it('has a separate three-drop ability and only decrements its cooldown at owner turn starts', () => {
    let s=dispatchAction(setup('dec11-blue-053'),play).state;
    placeMinionInSlot(s,'ai',getCardDef(big),'foe',2);
    s.players.player.resources.BLUE=8;
    const act={type:'ACTIVATE_ABILITY',sourceKind:'FIELD',playerId:'player',instanceId:'test',abilityId:'dec11-blue-053-tap',target} as const;
    s=dispatchAction(s,act).state;
    expect(s.players.player.resources.BLUE).toBe(5);
    expect(s.players.player.resourceUsesThisTurn.BLUE).toBe(0);
    expect(s.players.ai.board[2]?.statuses.freeze).toBe(1);
    advance(s,'ai');
    expect(s.players.player.field?.ownerTurnAbilityCooldown).toBe(2);
    advance(s,'player');
    expect(s.players.player.field?.ownerTurnAbilityCooldown).toBe(1);
    expect(()=>dispatchAction(s,act)).toThrow('cooling down');
    advance(s,'ai'); advance(s,'player');
    expect(s.players.player.field?.ownerTurnAbilityCooldown).toBe(0);
    expect(()=>dispatchAction(s,act)).not.toThrow();
  });
});
