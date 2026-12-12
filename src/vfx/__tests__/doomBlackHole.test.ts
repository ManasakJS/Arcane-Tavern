import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction, getCardDef, type GameEvent } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const id = 'dec12-black-030';
const cast = {type:'SPELL_CAST',id:'cast',instanceId:'spell',cardId:id,playerId:'player'} as const;
const points = new Map([['own',{x:210,y:460}],['foe',{x:654,y:215}],['survivor',{x:520,y:215}]]);
const anchors = {
  board: (side: 'player'|'ai') => ({x:side==='player'?385:417,y:side==='player'?426:238,width:580}),
  hero: () => ({x:40,y:20}),
  target: (ref: {kind:string;instanceId?:string}) => points.get(ref.instanceId ?? '') ?? null,
};

describe('DOOM! Blender black hole', () => {
  it('shows one arena-centered cinematic with or without affected creatures', () => {
    const cues = planSpellShowcase(getCardDef(id),cast,anchors);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({cinematic:'doomBlackHole',at:{x:401,y:332},width:580,delay:0});
    expect(spellMotionLifetime(cues[0],false)).toBe(2000);
    expect(spellMotionLifetime(cues[0],true)).toBe(390);
    expect(planSpellShowcase(getCardDef('dec12-black-033'),{...cast,cardId:'dec12-black-033'},anchors)).toEqual([]);
  });

  it('pulls only the creatures the rules engine actually exiled, on both sides', () => {
    const s=createMatch({playerDeckId:'variant_black_manor',aiDeckId:'green_deck',aiDifficulty:'normal',seed:5}).state;
    s.phase='PLAYING';s.activePlayer='player';s.turnStep='MAIN_1';
    s.players.player.manaPool.BLACK=20;
    s.players.player.hand=[{instanceId:'spell',cardId:id}];
    placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'own',1);
    placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'foe',1);
    placeMinionInSlot(s,'ai',getCardDef('dec12-black-033'),'survivor',2);
    const {state, events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'});
    const spell=events.find((e):e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    expect(spell).toBeDefined();
    expect(planSpellShowcase(getCardDef(id),spell,anchors,events)[0]?.doomInfall).toEqual([points.get('own'),points.get('foe')]);
    expect(state.players.ai.board[2]?.instanceId).toBe('survivor');
    expect(state.players.player.board[1]).toBeNull();
    expect(state.players.ai.board[1]).toBeNull();
    expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
  });
});
