import {expect,it} from 'vitest';
import {legendaryVoicePath} from './legendaryVoicePaths';
it('keeps only Azragon’s nonverbal cue in this release',()=>{
  expect(legendaryVoicePath('dec13-ember-012')).toBeUndefined();
  expect(legendaryVoicePath('dec13-ember-014')).toBeUndefined();
  expect(legendaryVoicePath('dec13-ember-013')).toBe('/audio/summon-dec13-ember-013.mp3');
  expect(legendaryVoicePath('dec13-eden-031')).toBe('/audio/summon-dec13-eden-031.mp3');
});
