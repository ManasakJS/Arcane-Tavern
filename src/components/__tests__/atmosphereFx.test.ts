import { describe, expect, it } from 'vitest';
import { atmosphereCue } from '../AtmosphereFx';

describe('supplemental battlefield effects', () => {
  it('maps the two wide spells to different looks on the opponent lane', () => {
    const spell = { type: 'SPELL_CAST' as const, id: 'a', playerId: 'player' as const, instanceId: 's' };
    expect(atmosphereCue({ ...spell, cardId: 'dec11-blue-029' })).toEqual({ style: 'frost', cinematicIce: true });
    expect(atmosphereCue({ ...spell, cardId: 'flame_sweep' })).toEqual({ style: 'sweep', side: 'ai' });
    expect(atmosphereCue({ ...spell, cardId: 'meteor_cataclysm' })).toBeUndefined();
    expect(atmosphereCue({ type:'METEOR_IMPACT', id:'m', playerId:'ai', cardId:'meteor_cataclysm' })).toEqual({style:'meteor',cinematicMeteor:true});
    expect(atmosphereCue({ ...spell, cardId: 'red-rework-meteor' })).toBeUndefined();
    expect(atmosphereCue({ ...spell, cardId: 'volcanic_burst' })).toBeUndefined();
    expect(atmosphereCue({ ...spell, cardId: 'wild_heart_infusion' })).toBeUndefined();
  });

  it('distinguishes three entry effects and reverses the lane for the other player', () => {
    const entry = { type: 'BATTLECRY_TRIGGERED' as const, id: 'a', playerId: 'ai' as const, sourceInstanceId: 's' };
    expect(atmosphereCue({ ...entry, cardId: 'inferno_hellkite' })).toEqual({ style: 'inferno', side: 'player' });
    expect(atmosphereCue({ ...entry, cardId: 'wildfire_behemoth' })).toEqual({ style: 'wildfire', side: 'player' });
    expect(atmosphereCue({ ...entry, cardId: 'leviathan_tempest' })).toEqual({ style: 'frost', side: 'player' });
    expect(atmosphereCue({ ...entry, cardId: 'bloodflame_reaver' })).toBeUndefined();
  });

  it('uses sacrifice and time events without listening to damage or normal attacks', () => {
    const ability = { type: 'ABILITY_ACTIVATED' as const, sourceKind: 'MINION' as const, instanceId: 's', playerId: 'player' as const, id: 'a', cardId: 'bloodflame_reaver', abilityId: 'blood_pact_burn' };
    expect(atmosphereCue(ability)).toBeUndefined();
    expect(atmosphereCue({ ...ability, target: { kind: 'MINION', instanceId: 't' } })).toEqual({ style: 'blood', side: 'ai' });
    const shift = { id: 'a', type: 'TIME_OF_DAY_CHANGED' as const, roundNumber: 3, reason: 'AUTO_CYCLE' as const };
    expect(atmosphereCue({ ...shift, from: 'NIGHT', to: 'DAY' })).toEqual({ style: 'day' });
    expect(atmosphereCue({ ...shift, from: 'DAY', to: 'NIGHT' })).toEqual({ style: 'night' });
  });
});
