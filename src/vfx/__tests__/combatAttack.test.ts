import { describe, expect, it } from 'vitest';
import { ATTACK_HIT_MS, ATTACK_TOTAL_MS, attackMotion, attackStyle } from '../combatAttack';
import { ParticleEngine } from '../particleEngine';

describe('class attack animation', () => {
  it('dispatches by card class and defaults to a body slam', () => {
    expect(['WARRIOR','MAGE','PRIEST','NEUTRAL',undefined].map(attackStyle))
      .toEqual(['blade','orb','light','slam','slam']);
  });
  it('reaches the same contact beat for each class and settles at home', () => {
    const times = [0, 0.28, ATTACK_HIT_MS / ATTACK_TOTAL_MS, 1];
    for (const style of ['blade','orb','light','slam'] as const) {
      const pose = attackMotion(style, {dx:0,dy:-200});
      expect(pose.times).toEqual(times);
      expect([pose.x[3],pose.y[3],pose.rotate[3]]).toEqual([0,0,0]);
    }
    expect(attackMotion('slam',{dx:0,dy:-200}).x.every(x => x === 0)).toBe(true);
    expect(attackMotion('slam',{dx:-100,dy:100}).x[2]).toBeLessThan(-40);
    expect(attackMotion('orb',{dx:0,dy:-200}).y[1]).toBeGreaterThan(0);
    expect(attackMotion('light',{dx:0,dy:-200}).y[1]).toBeLessThan(0);
  });
  it('runs its lifetime and clears effects when a match ends', () => {
    const engine = new ParticleEngine();
    engine.setQuality('low');
    const effect = {type:'CLASS_ATTACK', style:'orb', from:{x:10,y:10}, to:{x:100,y:100}} as const;
    engine.spawn(effect);
    expect(engine.getActiveCount()).toBe(1);
    for (let i=0;i<21;i++) engine.step(.05,i*50);
    expect(engine.getActiveCount()).toBe(0);
    engine.spawn(effect);
    engine.spawn({type:'CLEAR_ALL'});
    expect(engine.getActiveCount()).toBe(0);
  });
});
