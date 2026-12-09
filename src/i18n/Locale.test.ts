import { describe, expect, it } from 'vitest';
import { getCardDef } from '../engine/cardRegistry';
import deckCards from '../data/cards.json';
import { cardText, translate } from './Locale';

describe('Arcane display language', () => {
  it('has English names and rules for every card and token', () => {
    for (const { id } of deckCards) {
      const card = getCardDef(id);
      const english = cardText('en', card);
      expect(english.name, id).toBe(card.nameEn);
      expect(english.description, id).toMatch(/[A-Za-z]/);
      expect(english.description, id).not.toMatch(/[ก-๛]/);
      expect(cardText('th', card)).toEqual({ name: card.name, description: card.description });
      for (const extra of [card.fieldAura, card.activatedAbility, card.dayBonus, card.nightBonus, card.positionRule, card.lowHpBonus, card.resourceUpgrade]) {
        if (!extra) continue;
        expect(translate('en', extra.description), id).not.toMatch(/[ก-๛]/);
        expect(translate('th', extra.description), id).toBe(extra.description);
      }
    }
  });

  it('leaves existing English labels and Thai-mode mixed labels untouched', () => {
    expect(translate('th', 'แบทเทิลออนไลน์ (Online PvP)')).toBe('แบทเทิลออนไลน์ (Online PvP)');
    expect(translate('en', 'แบทเทิลออนไลน์ (Online PvP)')).toBe('Online PvP');
    expect(translate('th', 'Flying')).toBe('Flying');
    expect(translate('en', 'Flying')).toBe('Flying');
  });
});
