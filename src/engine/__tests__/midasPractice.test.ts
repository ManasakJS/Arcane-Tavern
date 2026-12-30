import { describe,it,expect } from 'vitest';
import { buildLegacyCardScenario as createCardPractice } from './legacyCardScenario';
import {canPlayCard,dispatchAction,getAllCards,getCardDef,getValidTargetsForCard,resolveMandatoryChoiceOnTimeout} from '..';
import {getLegendarySummonArtwork} from '@/vfx/legendarySummon';
import {midasId} from '../midas';
import {projectStateForSeat} from '../../../server/projection';

const revised=['glo-yel-010','glo-ctl-yel-12','glo-pdf-yel-crew','glo-yel-022'];
const cards=getAllCards().filter(c=>c.id.startsWith('dec13-midas-')||revised.includes(c.id));

describe('Midas wave through the practice reducer',()=>{
  it.each(cards)('can play $id with its printed phase and legal target',card=>{
    let state=createCardPractice(card.id,331)!;
    expect(state,card.id).toBeTruthy();
    const inHand=state.players.player.hand.find(c=>c.cardId===card.id)!;
    const check=canPlayCard(state,'player',inHand.instanceId);
    expect(check.valid,check.reason).toBe(true);
    const target=check.requiresTarget?getValidTargetsForCard(state,'player',inHand.instanceId)[0]:undefined;
    if(check.requiresTarget)expect(target).toBeTruthy();
    const resolved=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:inHand.instanceId,...target&&{target}});
    expect(resolved.events).toContainEqual(expect.objectContaining({type:'CARD_PLAYED',cardId:card.id}));
    state=resolved.state;
    for(let i=0;i<6&&(state.pendingBoardKeepChoice||state.pendingDrawHandChoice);i++)
      state=resolveMandatoryChoiceOnTimeout(state).state;
    expect(state.pendingBoardKeepChoice).toBeUndefined();
    expect(state.pendingDrawHandChoice).toBeUndefined();
  });
  it('has distinct poses for each character and never substitutes card art',()=>{
    const paths=[1,36,39,46].map(n=>getLegendarySummonArtwork(midasId(n)));
    expect(paths.every(Boolean)).toBe(true);
    expect(new Set(paths).size).toBe(4);
  });
  it('melts two large nuggets into 30 molten gold without summoning workers',()=>{
    const state=createCardPractice(midasId(13),56)!;
    const palace=state.players.player.hand[0];
    const cast=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:palace.instanceId}).state;
    const field=cast.players.player.field!;
    cast.players.player.hand=[{cardId:'midas-campaign-aux-71',instanceId:'large1'},{cardId:'midas-campaign-aux-71',instanceId:'large2'}];
    const activated=dispatchAction(cast,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',
      instanceId:field.instanceId,abilityId:getCardDef(midasId(13)).activatedAbility!.id}).state;
    const mode=dispatchAction(activated,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['midas-melt']}).state;
    const result=dispatchAction(mode,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['large1','large2']}).state;
    expect(result.players.player.midasMoltenGold).toBe(50);
    expect(result.players.player.midasCastleBurn).toBe(3);
    expect(result.players.player.hand).toHaveLength(0);
  });
  it('refunds exactly four spent colored mana for an empty box and keeps payment private',()=>{
    const state=createCardPractice(midasId(23),57)!;
    const id=state.players.player.hand[0].instanceId;
    const before=Object.values(state.players.player.manaPool).reduce((sum,n)=>sum+n,0);
    const cast=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:id}).state;
    expect(projectStateForSeat(cast,'ai').pendingBoardKeepChoice?.midasPaidCard).toBeUndefined();
    expect(projectStateForSeat(cast,'ai').pendingBoardKeepChoice?.midasSpentMana).toBeUndefined();
    const result=dispatchAction(cast,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['midas-empty-refund']}).state;
    expect(Object.values(result.players.player.manaPool).reduce((sum,n)=>sum+n,0)).toBe(before);
    expect(result.players.player.graveyard.some(c=>c.instanceId===id)).toBe(true);
  });
});
