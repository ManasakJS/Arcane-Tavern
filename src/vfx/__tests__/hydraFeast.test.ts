import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent } from '@/engine';
import { buildLegacyCardScenario as createCardPractice } from '@/engine/__tests__/legacyCardScenario';
import { HYDRA_FEAST_ID } from '../hydraFeast';
import { greenLegendaryDuration } from "../greenLegendaryNative";
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const anchors = {
  board: (side: 'player'|'ai') => ({ x: 400, y: side === 'player' ? 420 : 250, width: 580 }),
  hero: () => null,
  target: () => null,
  graveyard: (side: 'player'|'ai') => ({ x: 66, y: side === 'player' ? 480 : 145 }),
};

describe('Hydra Carrion Feast Blender cue', () => {
  it('uses selected grave exiles and paints only after confirmation', () => {
    const base = createCardPractice(HYDRA_FEAST_ID, 9)!;
    const spell = base.players.player.hand[0];
    const begun = dispatchAction(base, { type: 'PLAY_CARD', playerId: 'player', instanceId: spell.instanceId });
    expect(begun.events.some(e=>e.type==='SPELL_CAST')).toBe(false);
    const ids=(begun.state.pendingBoardKeepChoice?.eligibleInstanceIds??[]).slice(0,2);
    expect(ids).toHaveLength(2);
    const {state,events}=dispatchAction(begun.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids});
    const cast=events.find((e): e is Extract<GameEvent,{type:'SPELL_CAST'}>=>e.type==='SPELL_CAST')!;
    const [cue]=planSpellShowcase(getCardDef(HYDRA_FEAST_ID),cast,anchors,events);
    expect(cue).toMatchObject({cinematic:'hydraFeast',at:{x:400,y:250},from:{x:66,y:480},hydraConsumed:2});
    expect(cue.impact).toBeUndefined();
    expect(spellMotionLifetime(cue,false)).toBe(greenLegendaryDuration('hydra-feast',1750));
    expect(spellMotionLifetime(cue,true)).toBe(390);
    expect(state.players.ai.hero.hp).toBe(base.players.ai.hero.hp);
    expect(state.players.ai.graveyard.length).toBeGreaterThan(base.players.ai.graveyard.length);
  });
  it('never fabricates an impact when there are no eligible grave cards', () => {
    const base=createCardPractice(HYDRA_FEAST_ID,9)!;
    base.players.player.graveyard=[];
    const out=dispatchAction(base,{type:'PLAY_CARD',playerId:'player',instanceId:base.players.player.hand[0]!.instanceId});
    expect(out.state.pendingBoardKeepChoice).toBeUndefined();
    expect(out.events.some(e=>e.type==='SPELL_CAST'||e.type==='DAMAGE_DEALT')).toBe(false);
  });
});
