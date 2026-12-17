import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const assets = resolve('unity-client/Assets');
const read = (path: string) => readFileSync(resolve(assets, path), 'utf8');
const { groups } = JSON.parse(read('Resources/SpellFx/Styles.json')) as {
  groups: { style: string; motion: string; ids: string[] }[];
};

describe('Unity spell motion catalogue', () => {
  it('assigns each spell and field exactly once and references defined motions', () => {
    const { cards } = JSON.parse(read('StreamingAssets/Data/cards-all.json')) as {
      cards: { id: string; type: string }[];
    };
    const spells = cards.filter(c => c.type !== 'CREATURE').map(c => c.id);
    expect(groups.flatMap(g => g.ids).sort()).toEqual(spells.sort());
    const source = read('Scripts/VFX/SpellCastVFX.cs');
    const motions = source.match(/enum Motion\s*\{([^}]+)\}/)?.[1].split(',').map(s => s.trim());
    for (const group of groups) expect(motions).toContain(group.motion);
  });

  it('distinguishes mechanics even when the spell has multiple effects', () => {
    const motion = (id: string) => groups.find(g => g.ids.includes(id))?.motion;
    expect(motion('frost_bind')).toBe('Freeze');
    expect(motion('meteor_cataclysm')).toBe('Clock');
    expect(motion('soul_drain')).toBe('Drain');
    expect(motion('glo-dr-01')).toBe('Cards');
    expect(motion('valiant_stance')).toBe('Shield');
    expect(motion('dec12-black-030')).toBe('Void');
  });
});
