import { describe, expect, it } from 'vitest';
import * as registry from '../cardRegistry';

describe('campaign eligibility', () => {
  it('uses the declared set rather than the identifier prefix', () => {
    const oldId = registry.getCardDef('dec12-black-086');
    const campaign = { ...oldId, cardSet: 'CAMPAIGN' as const, collectible: true, retired: undefined };
    expect(registry.isGeneralPoolCard(campaign)).toBe(false);
    expect(registry.isGeneralPoolCard({ ...campaign, cardSet: 'STANDARD' })).toBe(true);
    expect(registry.isGeneralPoolCard({ ...campaign, cardSet: undefined })).toBe(true);
    expect(registry.isGeneralPoolCard({ ...campaign, cardSet: 'STANDARD', collectible: false })).toBe(false);
    expect(registry.isGeneralPoolCard({ ...campaign, cardSet: 'STANDARD', retired: true as const })).toBe(false);
    const newId = { ...campaign, id: 'manor-v2-example' };
    expect(registry.isGeneralPoolCard(newId)).toBe(false);
  });
  it('excludes retired W7 from the playable collection and keeps other campaigns outside the general pool', () => {
    const collection = registry.getCollectibleCards();
    const w7 = collection.filter(card => card.id.startsWith('w7-white-'));
    expect(w7).toHaveLength(0);
    expect(collection.some(card=>card.id==='manor-v2-013')).toBe(true);
    expect(registry.getRandomCollectibleCards().some(card => card.cardSet === 'CAMPAIGN')).toBe(false);
  });
});
