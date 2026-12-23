import {describe,expect,it} from 'vitest';
import {computeNextAiAction,createMatch,dispatchAction,getCardDef,getCollectibleCards,getDeckPreset} from '..';
import {placeMinionInSlot} from '../effects';

const valerian='dec12-black-086';
const manor='dec12-black-051';
function activate(seed:number, armor=0) {
  const s=createMatch({aiDeckId:'green_deck',playerDeckId:'black_deck',aiDifficulty:'normal',seed}).state;
  s.phase='PLAYING'; s.turnStep='MAIN_1'; s.activePlayer='player'; s.timeOfDay='NIGHT';
  const own=s.players.player;
  own.hero.armor=armor;
  own.manaPool.BLACK=40; own.maxManaPool.BLACK=40;
  own.deck=own.deck.filter(c=>c.cardId!==valerian);
  own.hand=[{instanceId:'manor-field',cardId:manor}];
  placeMinionInSlot(s,'player',getCardDef(valerian),'original-valerian',0);
  const field=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'manor-field'}).state;
  return dispatchAction(field,{
    type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'manor-field',abilityId:'manor-valerian',
  });
}
describe('Vampire Manor and Valerian',()=>{
  it('never generates a second Valerian with the exact seed that used to duplicate him',()=>{
    const r=activate(5), own=r.state.players.player;
    expect(own.hand).toHaveLength(1);
    expect(own.hand[0].cardId).not.toBe(valerian);
    expect(own.board.filter(m=>m?.cardId===valerian).map(m=>m?.instanceId)).toEqual(['original-valerian']);
    expect(own.board.filter(m=>m?.cardId==='manor-v2-058')).toHaveLength(2);
    expect(own.hero.hp).toBe(36);
    expect(own.field?.tapped).toBe(false);
    expect(getDeckPreset('variant_black_manor').cardIds.filter(id=>id===valerian)).toHaveLength(1);
    expect(getCardDef(valerian)).toMatchObject({rarity:'LEGENDARY',attack:15,health:15});
  });
  it('pays four HP through armor without consuming armor or damaging the enemy',()=>{
    const {state,events}=activate(13,9);
    expect(state.players.player.hero).toMatchObject({hp:36,armor:9});
    expect(state.players.ai.hero.hp).toBe(40);
    expect(events).toContainEqual(expect.objectContaining({
      type:'HERO_HP_RESET',playerId:'player',hp:36,
    }));
  });
  it.each(['normal','hard'] as const)('does not spend lethal HP in %s even behind armor',aiDifficulty=>{
    const s=createMatch({playerDeckId:'green_deck',aiDeckId:'variant_black_manor',aiDifficulty,seed:13}).state;
    s.phase='PLAYING';s.activePlayer='ai';s.turnStep='MAIN_2';s.timeOfDay='NIGHT';
    s.players.ai.hero.hp=4;s.players.ai.hero.armor=12;
    s.players.ai.hand=[];
    s.players.ai.field={instanceId:'manor-ai',cardId:manor,ownerId:'ai',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
    expect(computeNextAiAction(s,aiDifficulty)).not.toMatchObject({type:'ACTIVATE_ABILITY',abilityId:'manor-valerian'});
  });
  it('still generates exactly one other eligible Manor card across seeded activations',()=>{
    const eligible=new Set(getCollectibleCards().filter(c=>c.rarity!=='LEGENDARY'&&c.id!==manor&&c.cost>0&&c.cost<=40&&c.cost%2===0&&c.type!=='FIELD'&&c.name.includes('คฤหาสน์แวมไพร์')).map(c=>c.id));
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
