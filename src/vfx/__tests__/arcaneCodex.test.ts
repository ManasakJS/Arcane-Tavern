import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { projectEventsForSeat } from '../../../server/projection';
import { ARCANE_CODEX_ID, CODEX_GENERATED_IDS, getNewCodexHandIds } from '../arcaneCodex';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const marks=CODEX_GENERATED_IDS.map((_,tier)=>({at:{x:400+tier*80,y:630},tier}));
const anchors={
  board:(side:'player'|'ai')=>({x:450,y:side==='player'?420:210,width:660}),
  hero:()=>null,target:()=>null,codexHand:()=>marks,
};
const spell=getCardDef(ARCANE_CODEX_ID);
describe('Supreme Arcane Codex Blender visual',()=>{
  it('GBR B161 keeps the book cinematic, adds ten Blue cap, and never targets hand cards',()=>{
    const before=createCardPractice(spell.id,33)!;
    before.players.player.hand.push({cardId:CODEX_GENERATED_IDS[0],instanceId:'older-apprentice'});
    const result=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId});
    expect(result.state.players.player.hand.map(c=>c.cardId)).toEqual([CODEX_GENERATED_IDS[0]]);
    expect(result.state.players.player.hand[0]?.instanceId).toBe('older-apprentice');
    expect(getNewCodexHandIds(before,result.state)).toEqual([]);
    expect(result.state.players.player.blueManaCapBonus).toBe((before.players.player.blueManaCapBonus??0)+10);
    expect(result.state.players.player.maxManaPool).toEqual(before.players.player.maxManaPool);
    expect(result.state.players.ai.hand).toEqual(before.players.ai.hand);
    expect(result.state.players.player.manaPool.BLUE).toBe(before.players.player.manaPool.BLUE-12);
    const cast=result.events.find((e): e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const cue=planSpellShowcase(spell,cast,anchors,result.events)[0];
    expect(cue).toMatchObject({cinematic:'arcaneCodex',width:660});
    expect(cue.codexTargets).toBeUndefined();
    expect(spellMotionLifetime(cue,false)).toBe(2100);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });
  it('shows the book but no private hand detail to the other projected seat',()=>{
    const before=createCardPractice(spell.id,33)!;
    const result=dispatchAction(before,{type:'PLAY_CARD',playerId:'player',instanceId:before.players.player.hand[0].instanceId});
    const events=projectEventsForSeat(result.events,'ai');
    const cast=events.find((e): e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const cue=planSpellShowcase(spell,cast,anchors,events)[0];
    expect(cue.cinematic).toBe('arcaneCodex');
    expect(cue.at).toMatchObject({x:450,y:210});
    expect(cue.codexTargets).toBeUndefined();
  });
});
