import { describe, expect, it, vi } from 'vitest';
import { getCardDef, type PlayerId } from '@/engine';
import { GRAY_CLAW_ID, planGrayClawImpact, drawGrayTimeSpell, planGrayTimeSpellCast } from '../grayTimeSpellFx';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const board = (side: PlayerId) => ({x:200,y:side==='player'?430:190,width:340});
const hero = (side: PlayerId) => ({x:300,y:side==='player'?550:88});
const positions = {board,hero,target:()=>null};
const spell = (cardId: string) => ({type:'SPELL_CAST' as const, id:'visual', instanceId:'probe', playerId:'player' as const,cardId});
const sample = getCardDef('red-rework-meteor');

describe('Gray Blender spell presentation',()=>{
  it.each(['dec12-gray-027','dec12-gray-036'])('anchors %s to the caster’s row',cardId=>{
    const cues = planSpellShowcase({...sample,id:cardId},spell(cardId),positions);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({cardId,cinematic:'grayTime',kind:'wave',at:board('player'),width:340});
    expect(planGrayTimeSpellCast({...spell(cardId),playerId:'ai'},positions)?.[0]?.at).toEqual(board('ai'));
  });

  it.each(['dec12-gray-052','dec12-gray-059'])('centers one non-fake-damage cue between both rows for %s',cardId=>{
    const cues = planGrayTimeSpellCast(spell(cardId),positions);
    expect(cues).toHaveLength(1);
    expect(cues?.[0]).toMatchObject({cardId,at:{x:200,y:310}});
    expect(cues?.[0]?.impact).toBeUndefined();
  });

  it('gives no impact when scheduling Claw, and one arena cue when the actual marker occurs',()=>{
    expect(planSpellShowcase({...sample,id:GRAY_CLAW_ID},spell(GRAY_CLAW_ID),positions)).toEqual([]);
    expect(planGrayTimeSpellCast(spell(GRAY_CLAW_ID),positions)).toEqual([]);
    expect(planGrayClawImpact(spell('dec12-gray-052'),positions)).toBeUndefined();
    const cue = planGrayClawImpact(spell(GRAY_CLAW_ID),positions)!;
    expect(cue).toMatchObject({kind:'wave',cinematic:'grayTime',at:{x:200,y:310},width:340});
    expect(spellMotionLifetime(cue,false)).toBe(1667);
    expect(spellMotionLifetime(cue,true)).toBe(390);
  });

  it('negotiation cannot look like damage or a healing result and reset anchors differ',()=>{
    const offer = planGrayTimeSpellCast(spell('dec12-gray-032'),positions)?.[0];
    expect(offer).toMatchObject({kind:'ritual',signature:'invoke'});
    expect(offer?.impact).toBeUndefined();
    const reset = planGrayTimeSpellCast(spell('dec12-gray-033'),positions)?.[0];
    expect(reset).toMatchObject({kind:'ritual',signature:'restore',at:{x:200,y:310}});
    const cosmos = planGrayTimeSpellCast(spell('dec12-gray-029'),positions)?.[0];
    expect(cosmos?.at).toEqual(hero('player'));
    expect(planGrayTimeSpellCast(spell('red-rework-meteor'),positions)).toBeUndefined();
  });

  it('draws two stationary outlines and no texture or movement with reduced motion',()=>{
    const cue = planGrayTimeSpellCast(spell('dec12-gray-033'),positions)![0];
    const ctx = {canvas:{clientWidth:390,clientHeight:844},save:vi.fn(),restore:vi.fn(),stroke:vi.fn(),
      beginPath:vi.fn(),ellipse:vi.fn(),drawImage:vi.fn()} as unknown as CanvasRenderingContext2D;
    drawGrayTimeSpell(ctx,cue,110,true);
    drawGrayTimeSpell(ctx,cue,190,true);
    const calls = vi.mocked(ctx.ellipse).mock.calls;
    expect(calls).toHaveLength(4);
    expect(calls.slice(0,2)).toEqual(calls.slice(2,4));
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalledTimes(2);
  });
});
