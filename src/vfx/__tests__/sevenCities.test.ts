import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type PlayerId } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const card = getCardDef('ex-neutral-036');
const hero = (side: PlayerId) => ({ x: 40, y: side === 'player' ? 520 : 90 });
const draw = (side: PlayerId, id?: string) => ({ x: id ? 430 : 380, y: side === 'player' ? 580 : 30 });
const anchors = { hero, draw, board: () => ({ x: 400, y: 300, width: 600 }), target: () => null };

describe('Ledger of the Seven Cities presentation', () => {
  it.each([false, true])('follows both heroes and the actual caster draws (mirrored=%s)', (mirror) => {
    const before = createCardPractice(card.id, 12)!;
    const result = dispatchAction(before, { type:'PLAY_CARD', playerId:'player', instanceId:before.players.player.hand[0].instanceId });
    const events = mirror ? projectEventsForSeat(result.events, 'ai') : result.events;
    const cast = events.find(e => e.type === 'SPELL_CAST')!;
    const [cue] = planSpellShowcase(card, cast, anchors, events);
    expect(cue).toMatchObject({ cinematic:'sevenCities', at:{x:400,y:300} });
    expect(cue.ledgerArmor).toEqual([hero(mirror?'ai':'player'), hero(mirror?'player':'ai')]);
    expect(cue.ledgerDraws?.map(resolve => resolve())).toEqual(Array(2).fill(draw(mirror?'ai':'player', mirror?undefined:'local')));
    expect(result.state.players.player.hero.armor - before.players.player.hero.armor).toBe(5);
    expect(result.state.players.ai.hero.armor - before.players.ai.hero.armor).toBe(5);
    expect(result.state.players.player.hand.length).toBe(before.players.player.hand.length + 1);
    expect(result.state.players.ai.hand.length).toBe(before.players.ai.hand.length);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });

  it('does not invent armor or a draw after the action hits an empty deck', () => {
    const before=createCardPractice(card.id, 12)!;
    before.players.player.deck=[];
    const {events}=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId});
    const cast=events.find(e=>e.type==='SPELL_CAST')!;
    const [cue]=planSpellShowcase(card,cast,anchors,events.filter(e=>e.type!=='ARMOR_GAINED'));
    expect(cue.ledgerArmor).toEqual([]);
    expect(cue.ledgerDraws).toEqual([]);
  });
});
