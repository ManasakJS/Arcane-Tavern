import { describe, expect, it } from 'vitest';
import cards from '@/data/dec13-green-cards.json';
import { canPlayCard, dispatchAction, getCardDef, getValidTargetsForCard } from '..';
import { createCardPractice } from '../cardPractice';

describe('Green catalog starts and plays from the Card Practice entry point',()=>{
  const playable=cards.filter(c=>c.collectible && !getCardDef(c.id).retired).map(c=>c.id);
  const retired=cards.filter(c=>getCardDef(c.id).retired).map(c=>c.id);
  it.each(retired)('blocks the retired %s in Collection practice', id=>{
    expect(createCardPractice(id,435)).toBeNull();
  });
  it.each(playable)('plays %s through its normal reducer action',(id)=>{
    const s=createCardPractice(id,435)!;
    expect(s).toBeTruthy();
    const instance=s.players.player.hand[0]!;
    const check=canPlayCard(s,'player',instance.instanceId);
    expect(check.valid,check.reason).toBe(true);
    const targets=getValidTargetsForCard(s,'player',instance.instanceId);
    const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:instance.instanceId,
      ...(check.requiresTarget && {target:targets[0]})});
    expect(events).toContainEqual(expect.objectContaining({type:'CARD_PLAYED',cardId:id}));
    expect(state.players.player.hand.some(c=>c.instanceId===instance.instanceId)).toBe(false);
  });
  it('shows the Meat replacement draw chain in practice',()=>{
    const s=createCardPractice('dec13-green-007',435)!;
    expect(s.players.player.deck.slice(0,3).map(c=>c.cardId)).toEqual(
      ['dec13-green-007','dec13-green-007','dec13-green-002']);
    const {events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId});
    expect(events.filter(e=>e.type==='SPELL_CAST'&&e.cardId==='dec13-green-007')).toHaveLength(2);
  });
});
