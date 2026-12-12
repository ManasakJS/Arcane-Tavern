import {expect,it} from 'vitest';
import {findCardDefView,getCardDefView,getCardDef,getAllCards} from '../cardRegistry';

it('reuses immutable definition views without affecting callers that need a clone',()=>{
 const view=getCardDefView('lightning_bolt');
 expect(getCardDefView('lightning_bolt')).toBe(view);
 expect(findCardDefView('lightning_bolt')).toBe(view);
 expect(findCardDefView('missing-card-id')).toBeUndefined();
 expect(Object.isFrozen(view)).toBe(true);
 expect(Object.isFrozen(view.effects[0])).toBe(true);
 expect(()=>{Object.assign(view.effects[0],{amount:999});}).toThrow();
 const clone=getCardDef('lightning_bolt');
 Object.assign(clone.effects[0],{amount:777});
 expect(view.effects[0]).toMatchObject({amount:3});
 expect(getCardDef('lightning_bolt').effects[0]).toMatchObject({amount:3});
});

it('preserves every normalized card definition when producing a view',()=>{
 for(const card of getAllCards())expect(getCardDefView(card.id),card.id).toEqual(getCardDef(card.id));
});
