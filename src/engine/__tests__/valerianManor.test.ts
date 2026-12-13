import {describe,expect,it} from 'vitest';
import {computeNextAiAction,createMatch,dispatchAction,getCardDef,getCollectibleCards,getDeckPreset} from '..';
import {placeMinionInSlot} from '../effects';

const valerian='dec12-black-086';
const manor='dec12-black-051';
function activate(seed:number, armor=0) {
  const s=createMatch({aiDeckId:'green_deck',playerDeckId:'variant_black_manor',aiDifficulty:'normal',seed}).state;
  s.phase='PLAYING'; s.turnStep='MAIN_1'; s.activePlayer='player'; s.timeOfDay='NIGHT';
  const own=s.players.player;
  own.hero.armor=armor;
  own.manaPool.BLACK=40; own.maxManaPool.BLACK=40;
  own.deck=own.deck.filter(c=>c.cardId!==valerian);
  own.hand=[{instanceId:'manor-field',cardId:manor}];
  placeMinionInSlot(s,'player',getCardDef(valerian),'original-valerian',0);
  const field=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'manor-field'}).state;
  return dispatchAction(field,{
    type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'manor-field',abilityId:'vampire-manor',
  });
}
describe('Vampire Manor and Valerian',()=>{
  it('never generates a second Valerian with the exact seed that used to duplicate him',()=>{
    const r=activate(5), own=r.state.players.player;
    expect(own.hand).toHaveLength(1);
    expect(own.hand[0].cardId).not.toBe(valerian);
    expect(own.board.filter(m=>m?.cardId===valerian).map(m=>m?.instanceId)).toEqual(['original-valerian']);
    expect(own.board.filter(m=>m?.cardId==='dec12-black-053')).toHaveLength(3);
    expect(own.hero.hp).toBe(37);
    expect(own.field?.tapped).toBe(true);
    expect(getDeckPreset('variant_black_manor').cardIds.filter(id=>id===valerian)).toHaveLength(1);
    expect(getCardDef(valerian)).toMatchObject({rarity:'LEGENDARY',attack:15,health:15});
  });
  it('deals three to the owner through armor without consuming armor or damaging the enemy',()=>{
    const {state,events}=activate(13,9);
    expect(state.players.player.hero).toMatchObject({hp:37,armor:9});
    expect(state.players.ai.hero.hp).toBe(40);
    expect(events).toContainEqual(expect.objectContaining({
      type:'DAMAGE_DEALT',target:{kind:'HERO',playerId:'player'},amount:3,
    }));
  });
  it.each(['normal','hard'] as const)('does not spend lethal HP in %s even behind armor',aiDifficulty=>{
    const s=createMatch({playerDeckId:'green_deck',aiDeckId:'variant_black_manor',aiDifficulty,seed:13}).state;
    s.phase='PLAYING';s.activePlayer='ai';s.turnStep='MAIN_2';s.timeOfDay='NIGHT';
    s.players.ai.hero.hp=3;s.players.ai.hero.armor=12;
    s.players.ai.hand=[];
    s.players.ai.field={instanceId:'manor-ai',cardId:manor,ownerId:'ai',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
    expect(computeNextAiAction(s,aiDifficulty)).not.toMatchObject({type:'ACTIVATE_ABILITY',abilityId:'vampire-manor'});
  });
  it('still generates exactly one other eligible Manor card across seeded activations',()=>{
    const eligible=new Set(getCollectibleCards().filter(c=>c.id!==valerian&&c.id!==manor&&c.name.includes('คฤหาสน์แวมไพร์')).map(c=>c.id));
    const outcomes=new Set<string>();
    for(let i=1;i<=96;i++){
      const hand=activate(i).state.players.player.hand;
      expect(hand, `seed ${i}`).toHaveLength(1);
      expect(eligible.has(hand[0].cardId), `seed ${i} rolled ${hand[0].cardId}`).toBe(true);
      outcomes.add(hand[0].cardId);
    }
    expect(outcomes.size).toBeGreaterThan(2);
  });
});
