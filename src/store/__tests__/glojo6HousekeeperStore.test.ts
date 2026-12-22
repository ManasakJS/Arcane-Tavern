import { describe, expect, it } from 'vitest';
import { dispatchAction } from '@/engine';
import { resolveEffects } from '@/engine/effects';
import { getCardDef } from '@/engine/cardRegistry';
import { createCardPractice } from '@/engine/cardPractice';
import { useGameStore } from '@/store/useGameStore';

describe('Housekeeper top-three choice in the client store', () => {
  it('takes a valid deck instance, rejects an unrelated hand card, and closes the real choice', () => {
    const state=createCardPractice('dec12-black-046',121)!;
    const player=state.players.player;
    const card=player.hand[0];
    player.deck=[
      {cardId:'dec12-black-051',instanceId:'keep-expensive'},
      {cardId:'dec12-black-044',instanceId:'keep-cheaper'},
      {cardId:'dec12-black-002',instanceId:'put-below'},
      {cardId:'dec12-black-003',instanceId:'leave-rest'},
    ];
    player.hand.push({cardId:'dec12-black-003',instanceId:'not-in-deck'});
    const after=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,slotIndex:3}).state;
    expect(after.pendingDrawHandChoice).toBeUndefined();
    // Historical choice reducer is still supported for replay compatibility, but no active V2 Housekeeper creates it.
    resolveEffects(after,'player',getCardDef(card.cardId),card.instanceId,undefined,[],0,[{type:'MANOR_HOUSEKEEPER'}]);
    useGameStore.setState({gameState:after,displayState:after,isAnimating:false});
    useGameStore.getState().resolveDrawHandChoice('not-in-deck');
    expect(useGameStore.getState().gameState?.pendingDrawHandChoice).toBeDefined();
    useGameStore.getState().resolveDrawHandChoice('put-below');
    const result=useGameStore.getState().gameState!;
    expect(result.pendingDrawHandChoice).toBeUndefined();
    expect(result.players.player.deck.map(c=>c.instanceId)).toEqual(['keep-cheaper','keep-expensive','leave-rest','put-below']);
  });
});
