import { describe, expect, it } from 'vitest';
import { authoredLegendaryBounds, surfaceForCreatureSlots } from '../authoredBattleSpells';
import { getCardDef } from '@/engine';

describe('three spell artwork release', () => {
  it('keeps the Legendary footage centered on its chosen target in desktop and compact modes', () => {
    const chosen={x:173,y:294};
    for (const small of [true,false]) {
      const b=authoredLegendaryBounds(chosen,small);
      expect(b.x+b.w/2).toBeCloseTo(chosen.x);
      expect(b.y+b.h*427/720).toBeCloseTo(chosen.y);
    }
  });
  it('maps visible creature slots only, with responsive host coordinates', () => {
    const rect = (x:number,y:number,w:number,h:number) => ({left:x,top:y,right:x+w,bottom:y+h,width:w,height:h});
    expect(surfaceForCreatureSlots([rect(115,135,28,53),rect(345,287,28,56),rect(1,1,0,0)],{left:97,top:120}))
      .toEqual({x:18,y:15,w:258,h:208});
    expect(surfaceForCreatureSlots([], {left:0,top:0})).toBeNull();
  });
  it('preserves the original separate mechanics: Freeze, targeted strike, and scheduled Cataclysm', () => {
    expect(getCardDef('dec11-blue-029').effects).toContainEqual({
      type:'AFFECT_FILTERED_CREATURES',scope:'BOTH',filter:{},action:{kind:'STATUS',status:'freeze',amount:1},
    });
    expect(getCardDef('red-rework-meteor').effects).toContainEqual({type:'DAMAGE',amount:12});
    expect(getCardDef('meteor_cataclysm').effects).toContainEqual({type:'SCHEDULE_METEOR',turns:3,amount:10});
  });
});
