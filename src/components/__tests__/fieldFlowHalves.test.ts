import { describe, expect, it } from 'vitest';
import { changedFieldHalves } from '../arena3d/FieldBiomeTerrain3D';

describe('effective biome changes', () => {
  it('flows over only the player half when replacing a mixed Field', () => {
    expect(changedFieldHalves('VOLCANO','FOREST','OCEAN','FOREST')).toEqual({top:false,bottom:true});
  });
  it('flows over only the opposing half when its divergent Field enters', () => {
    expect(changedFieldHalves('VOLCANO','STONE','VOLCANO','OCEAN')).toEqual({top:true,bottom:false});
  });
  it('starts on both halves for the first active Field, but not on a same-biome swap', () => {
    expect(changedFieldHalves('STONE','STONE','VOLCANO','STONE')).toEqual({top:true,bottom:true});
    expect(changedFieldHalves('VOLCANO','FOREST','VOLCANO','FOREST')).toEqual({top:false,bottom:false});
  });
  it('transitions exactly the changed half when split terrain converges', () => {
    expect(changedFieldHalves('OCEAN','VOLCANO','VOLCANO','VOLCANO')).toEqual({top:false,bottom:true});
  });
});
