import { describe, expect, it } from 'vitest';
import { COLOR_ATTACK_COLORS, getColorAttackStyle, getColorAttackFrame, getColorAttackSize } from '../colorCombat';
import { ParticleEngine } from '../particleEngine';

describe('color combat VFX', () => {
  it('maps every creature color to its own artwork, with a safe colorless fallback', () => {
    const frames = COLOR_ATTACK_COLORS.map(c => getColorAttackStyle(c));
    expect(frames.map(x=>x.cell)).toEqual([0,1,2,3,4,5]);
    expect(new Set(frames.map(x=>x.kind)).size).toBe(6);
    expect(getColorAttackStyle(undefined)).toBe(getColorAttackStyle('COLORLESS'));
  });
  it('lands at the resolved target along any angle and scales impact with damage', () => {
    for (const color of COLOR_ATTACK_COLORS) {
      const from = {x:80,y:240}, to = {x:200,y:40};
      expect(getColorAttackFrame(color,from,to,190).center).toEqual(to);
      expect(getColorAttackFrame(color,from,to,670).alpha).toBe(0);
      expect(getColorAttackSize(7,false)).toBeGreaterThan(getColorAttackSize(1,false));
      expect(getColorAttackSize(7,true)).toBeLessThan(getColorAttackSize(7,false));
    }
  });
  it('removes expired strikes and clears active strikes on match reset', () => {
    const engine = new ParticleEngine();
    engine.setQuality('low');
    const fx={type:'COLOR_STRIKE',color:'BLACK',from:{x:10,y:10},to:{x:20,y:40},damage:3} as const;
    engine.spawn(fx);
    expect(engine.getActiveCount()).toBe(1);
    for (let i=0;i<20;i++) engine.step(.05,i*50);
    expect(engine.getActiveCount()).toBe(0);
    engine.spawn(fx);
    engine.spawn({type:'CLEAR_ALL'});
    expect(engine.getActiveCount()).toBe(0);
  });
});
