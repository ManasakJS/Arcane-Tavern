import {expect,it} from 'vitest';
import {legendaryEffectPath,legendaryVoicePath} from './legendaryVoicePaths';
it('separates the Ancient Dragon’s nonverbal arrival and wake sound files',()=>{
 expect(legendaryVoicePath('dec13-time-007')).toBe('/audio/summon-dec13-time-007.mp3');
 expect(legendaryEffectPath('dec13-time-007','cast')).toBe('/audio/cast-dec13-time-007.mp3');
 expect(legendaryEffectPath('dec13-time-007','final')).toBeUndefined();
});
