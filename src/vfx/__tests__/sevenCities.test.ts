import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type PlayerId } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';
import { prefersLedgerHD, ledgerFrame, isLedgerMobileDevice } from '../sevenCities';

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
    expect(cue.ledgerDraws?.map(resolve => resolve())).toEqual(Array(2).fill(draw(mirror?'ai':'player')));
    expect(result.state.players.player.hero.armor - before.players.player.hero.armor).toBe(5);
    expect(result.state.players.ai.hero.armor - before.players.ai.hero.armor).toBe(5);
    expect(result.state.players.player.hand.length).toBe(before.players.player.hand.length + 1);
    expect(result.state.players.ai.hand.length).toBe(before.players.ai.hand.length);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });

  it('uses the exact doubled armor and actual drawn count without private IDs',()=>{
    const before=createCardPractice(card.id,12)!;
    before.players.player.doubleNextHeroArmor=true;
    before.players.player.deck=[{cardId:'dawn_squire',instanceId:'secret-ledger-draw'}];
    const r=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId});
    const result=r.events.find(e=>e.type==='LEDGER_RESOLVED');
    expect(result).toMatchObject({armor:[{side:'player',amount:10},{side:'ai',amount:5}],drawn:1});
    expect(JSON.stringify(result)).not.toContain('secret-ledger-draw');
    const mirrored=projectEventsForSeat(r.events,'ai');
    expect(mirrored.find(e=>e.type==='LEDGER_RESOLVED')).toMatchObject({playerId:'ai',armor:[{side:'ai',amount:10},{side:'player',amount:5}],drawn:1});
    const cast=mirrored.find(e=>e.type==='SPELL_CAST')!;
    const [cue]=planSpellShowcase(card,cast,anchors,mirrored);
    expect(cue.ledgerArmorValues).toEqual([10,5]);
    expect(cue.ledgerDraws).toHaveLength(1);
  });

  it('does not invent armor or a draw after the action hits an empty deck', () => {
    const before=createCardPractice(card.id, 12)!;
    before.players.player.deck=[];
    const {events}=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId});
    const cast=events.find(e=>e.type==='SPELL_CAST')!;
    const [cue]=planSpellShowcase(card,cast,anchors,events.filter(e=>e.type!=='ARMOR_GAINED'&&e.type!=='LEDGER_RESOLVED'));
    expect(cue.ledgerArmor).toEqual([]);
    expect(cue.ledgerDraws).toEqual([]);
  });
});

describe('Ledger HD asset selection', () => {
  it('keeps HD off phones, low settings and reduced motion', () => {
    expect(prefersLedgerHD('high',false,false)).toBe(true);
    expect(prefersLedgerHD('high',true,false)).toBe(false);
    expect(prefersLedgerHD('low',false,false)).toBe(false);
    expect(prefersLedgerHD('high',false,true)).toBe(false);
  });

  it('does not treat a narrow window or a fine-pointer touchscreen PC as mobile', () => {
    expect(isLedgerMobileDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false, false)).toBe(false);
    expect(isLedgerMobileDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false, true)).toBe(false);
    expect(isLedgerMobileDevice('Mozilla/5.0 (Linux; Android 13; Pixel 7)', false, false)).toBe(true);
    expect(isLedgerMobileDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X)', true, true)).toBe(true);
    expect(isLedgerMobileDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X)', false, false, true)).toBe(true);
  });

  it('keeps exact animation timing across the three HD sheets and falls back per page', () => {
    expect(ledgerFrame(15, true, [true,true,true])).toEqual({page:0,x:2304,y:1296,w:768,h:432});
    expect(ledgerFrame(16, true, [true,true,true])).toEqual({page:1,x:0,y:0,w:768,h:432});
    expect(ledgerFrame(32, true, [true,true,true])).toEqual({page:2,x:0,y:0,w:768,h:432});
    expect(ledgerFrame(16, true, [true,false,true])).toEqual({page:-1,x:1536,y:432,w:384,h:216});
    expect(ledgerFrame(0, false, [true,true,true])).toEqual({page:-1,x:0,y:0,w:384,h:216});
  });
});
