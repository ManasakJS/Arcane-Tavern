import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getCardDef } from '@/engine';
import { maxCopiesPerCard } from '@/engine/deckRules';
import { LocaleProvider, cardText, localeKey } from '@/i18n/Locale';
import { CardView } from '../CardView';
import { DeckCardDetail } from '../DeckCardDetail';
import { BattlefieldCardPreview } from '../BattlefieldCardPreview';
import type { CardDefinition } from '@/engine/types';

afterEach(() => {
  cleanup();
  localStorage.removeItem(localeKey);
});

describe('Combo QoL UI', () => {
  it('shows card-aware Combo tag & partner tooltip on both COMBO-keyword and active non-keyword combo cards', () => {
    localStorage.setItem(localeKey, 'th');
    const waterSword = getCardDef('ccr-blue-033');
    const frostSword = getCardDef('ccr-blue-034');
    const mergedSword = getCardDef('ccr-blue-059');

    const { unmount } = render(
      <LocaleProvider>
        <CardView card={waterSword} size="lg" paintedFrame />
      </LocaleProvider>,
    );
    const badge = screen.getByText('คอมโบ');
    expect(badge.getAttribute('title')).toContain(cardText('th', frostSword).name);
    expect(badge.getAttribute('title')).toContain(cardText('th', mergedSword).name);
    expect(badge.getAttribute('title')).not.toContain('ไมดาส');
    unmount();

    // Active combo pair without JSON COMBO keyword still shows Combo badge in UI
    const frostStance = getCardDef('ccr-blue-049');
    const waterStance = getCardDef('ccr-blue-050');
    render(
      <LocaleProvider>
        <CardView card={frostStance} size="lg" paintedFrame />
      </LocaleProvider>,
    );
    const stanceBadge = screen.getByText('คอมโบ');
    expect(stanceBadge.getAttribute('title')).toContain(cardText('th', waterStance).name);
  });

  it('shows full recipe in DeckCardDetail, navigates between partner/result cards with Back button, and supports Deck Builder quick-add', () => {
    localStorage.setItem(localeKey, 'en');
    const waterSword = getCardDef('ccr-blue-033');
    const frostSword = getCardDef('ccr-blue-034');
    const mergedSword = getCardDef('ccr-blue-059');

    function DeckHarness() {
      const [counts, setCounts] = useState<Record<string, number>>({ [waterSword.id]: 1 });
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      const makeAction = (target: CardDefinition) => ({
        onAdd: () => setCounts((prev) => ({ ...prev, [target.id]: (prev[target.id] ?? 0) + 1 })),
        copies: counts[target.id] ?? 0,
        copyLimit: maxCopiesPerCard(target.rarity),
        total,
        deckLimit: 40,
      });
      return (
        <LocaleProvider>
          <DeckCardDetail
            card={waterSword}
            onClose={() => {}}
            deckAction={makeAction(waterSword)}
            getCardDeckAction={(target) => (target.collectible ? makeAction(target) : undefined)}
          />
        </LocaleProvider>
      );
    }

    render(<DeckHarness />);
    const dialog = screen.getByRole('dialog');
    const comboSection = within(dialog).getByRole('region', { name: 'Hand Combo Recipe' });
    const frostName = cardText('en', frostSword).name;
    const mergedName = cardText('en', mergedSword).name;

    expect(within(comboSection).getByText(frostName)).toBeTruthy();
    expect(within(comboSection).getByText(mergedName)).toBeTruthy();
    expect(within(comboSection).getByText('Not in deck')).toBeTruthy();

    // Quick-add partner straight from combo recipe panel
    fireEvent.click(within(comboSection).getByRole('button', { name: `Add combo partner ${frostName} to deck` }));
    expect(within(comboSection).getByText(`In deck 1/${maxCopiesPerCard(frostSword.rarity)}`)).toBeTruthy();

    // Click merged result card to inspect it -> shows both ingredients + Back button
    fireEvent.click(within(comboSection).getByRole('button', { name: `Inspect combo card ${mergedName}` }));
    expect(within(dialog).getByRole('heading', { name: mergedName })).toBeTruthy();
    expect(within(dialog).getByText('Combined from (2 cards)')).toBeTruthy();
    // Non-collectible result token hides bottom Add to deck footer
    expect(within(dialog).queryByRole('button', { name: 'Add to deck' })).toBeNull();

    // Go back to waterSword
    fireEvent.click(within(dialog).getByRole('button', { name: `Back to ${cardText('en', waterSword).name}` }));
    expect(within(dialog).getByRole('heading', { name: cardText('en', waterSword).name })).toBeTruthy();
  });

  it('shows compact Hand Combo recipe in BattlefieldCardPreview', () => {
    localStorage.setItem(localeKey, 'th');
    const stormFrost = getCardDef('gbr-v2-blue-100');
    const stormWater = getCardDef('gbr-v2-blue-101');
    const stormResult = getCardDef('gbr-v2-blue-102');

    render(
      <LocaleProvider>
        <BattlefieldCardPreview card={stormFrost} />
      </LocaleProvider>,
    );
    expect(screen.getByLabelText('สูตรคอมโบในมือ')).toBeTruthy();
    expect(screen.getByText(cardText('th', stormWater).name)).toBeTruthy();
    expect(screen.getByText(cardText('th', stormResult).name)).toBeTruthy();
  });
});
