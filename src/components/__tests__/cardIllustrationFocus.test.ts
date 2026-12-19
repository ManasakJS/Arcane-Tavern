import {describe,expect,it} from 'vitest';
import {getCardIllustrationFocusY} from '../cardIllustrationFocus';

describe('painted card art face anchors',()=>{
 it('preserves exact top framing and uses card-specific offsets',()=>{
   expect(getCardIllustrationFocusY('dec11-blue-038')).toBe(0);
   expect(getCardIllustrationFocusY('dec12-black-020')).toBe(0);
   expect(getCardIllustrationFocusY('ccr-blue-072')).toBe(.11);
   expect(getCardIllustrationFocusY('ccr-yellow-057')).toBe(.05);
 });
 it('matches the original card for Echoes and does not reframe still life on unrelated cards',()=>{
   expect(getCardIllustrationFocusY('glo-echo-ccr-yellow-057')).toBe(.05);
   expect(getCardIllustrationFocusY('ccr-green-126')).toBeUndefined();
   expect(getCardIllustrationFocusY('totally-unknown')).toBeUndefined();
   expect(getCardIllustrationFocusY('constructor')).toBeUndefined();
   expect(getCardIllustrationFocusY(undefined)).toBeUndefined();
 });
});
