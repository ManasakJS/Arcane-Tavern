import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAllCards, getAllDecks, getCardDef } from '@/engine';
import { maxCopiesPerCard } from '@/engine/deckRules';
import expansionCards from '@/data/expansion-cards.json';
import { getCardIllustrationUrl } from '../cardArtRegistry';
import { LocaleProvider, cardText, localeKey } from '@/i18n/Locale';
import { DeckBuilderModal } from '../DeckBuilderModal';
import { useGameStore } from '@/store/useGameStore';
import { LobbyScreen } from '../LobbyScreen';

// Use a real long expansion card without rendering the entire 321-card gallery in jsdom.
vi.mock('@/engine/index', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/engine/index')>();
  return {
    ...actual,
    getAllCards: () => [...actual.getAllCards()
      .filter((card) => card.collectible && !card.retired && card.id.startsWith('glo-'))
      .sort((a, b) => b.description.length - a.description.length).slice(0, 1), actual.getCardDef('squire_token'), actual.getCardDef('dec13-midas-052'), actual.getCardDef('dec11-blue-046')],
  };
});

afterEach(() => localStorage.removeItem(localeKey));

const sample = getAllCards().filter((card) => card.collectible && !card.retired && card.id.startsWith('glo-'))
  .sort((a, b) => b.description.length - a.description.length)[0]!;
const english = cardText('en', sample);

describe('Deck Builder card detail', () => {
  it('reads full rules from a gallery card even with a full deck, then returns keyboard focus', async () => {
    localStorage.setItem(localeKey, 'en');
    const closeBuilder = vi.fn();
    render(<LocaleProvider><DeckBuilderModal open onClose={closeBuilder} /></LocaleProvider>);
    const card = screen.getByRole('button', { name: 'View details for ' + english.name });
    const add = screen.getByRole('button', { name: 'Add ' + english.name }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    card.focus();
    fireEvent.click(card);
    const dialog = screen.getByRole('dialog', { name: english.name });
    expect(within(dialog).getByRole('heading', { name: english.name })).toBe(document.activeElement);
    const cardFace = dialog.querySelector('[data-card-size="lg"][data-painted-frame]');
    const effects = within(dialog).getByRole('region', { name: 'Card effects' });
    expect(cardFace?.parentElement?.nextElementSibling).toBe(effects);
    expect(effects.querySelector('p')?.textContent).toBe(english.description);
    expect(effects.querySelector('.line-clamp-3')).toBeNull();
    expect((within(dialog).getByRole('button', { name: 'Add to deck' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText('Deck is full')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Try card' })).toBeNull();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: english.name })).toBeNull();
    expect(closeBuilder).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(card));
  });

  it('resolves a different bundled 3:2 illustration for every expansion card', () => {
    const urls = expansionCards.map(card => getCardIllustrationUrl(card.id, { fitted: true }));
    expect(urls).toHaveLength(215);
    expect(expansionCards.some(card=>card.id==='ex-multi-017')).toBe(false);
    expect(urls.every(url => typeof url === 'string')).toBe(true);
    expect(new Set(urls).size).toBe(215);
  });

  it('adds from the expanded card without closing, updates totals, and respects rarity caps on a phone', () => {
    localStorage.setItem(localeKey, 'en');
    const width = window.innerWidth;
    const height = window.innerHeight;
    Object.assign(window, {innerWidth: 390, innerHeight: 844});
    try {
      render(<LocaleProvider><DeckBuilderModal open onClose={() => {}} /></LocaleProvider>);
      fireEvent.click(screen.getByRole('button', { name: 'New empty deck' }));
      fireEvent.click(screen.getByRole('button', { name: 'View details for ' + english.name }));
      const dialog = screen.getByRole('dialog', { name: english.name });
      const button = within(dialog).getByRole('button', { name: 'Add to deck' }) as HTMLButtonElement;
      const max = maxCopiesPerCard(sample.rarity);
      expect(button.disabled).toBe(false);
      for (let n = 0; n < max; n++) fireEvent.click(button);
      expect(screen.getByRole('dialog', { name: english.name })).toBe(dialog);
      expect(dialog.querySelector('[aria-live="polite"]')?.textContent).toContain('Copies in deck: ' + max + '/' + max + ' · Deck: ' + max + '/40');
      expect(button.disabled).toBe(true);
      expect(within(dialog).getByText('Copy limit reached')).toBeTruthy();
      fireEvent.click(button);
      expect(dialog.querySelector('[aria-live="polite"]')?.textContent).toContain('Deck: ' + max + '/40');
    } finally { Object.assign(window, {innerWidth: width, innerHeight: height}); }
  });

  it('opens from a deck row without altering copies and leaves plus/minus independent on a small viewport', () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    Object.assign(window, {innerWidth: 380, innerHeight: 760});
    try {
      localStorage.setItem(localeKey, 'en');
      render(<LocaleProvider><DeckBuilderModal open onClose={() => {}} /></LocaleProvider>);
      fireEvent.click(screen.getByRole('button', { name: 'New empty deck' }));
      expect(screen.queryByRole('button', { name: 'View details for ' + english.name + ' in deck' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Add ' + english.name }));
      expect(screen.queryByRole('dialog', { name: english.name })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /^My Deck/ }));
      const row = screen.getByRole('button', { name: 'View details for ' + english.name + ' in deck' });
      fireEvent.click(row);
      const dialog = screen.getByRole('dialog', { name: english.name });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close card details' }));
      expect(screen.getByRole('button', { name: 'View details for ' + english.name + ' in deck' })).toBe(row);
      fireEvent.click(screen.getByRole('button', { name: 'Remove one copy of ' + english.name }));
      expect(screen.queryByRole('button', { name: 'View details for ' + english.name + ' in deck' })).toBeNull();
    } finally { Object.assign(window, {innerWidth: width, innerHeight: height}); }
  });
});


describe('Card Collection', () => {
  it('opens from the lobby, filters the catalogue, and inspects even a token without any deck controls', async () => {
    localStorage.setItem(localeKey, 'en');
    render(<LocaleProvider><LobbyScreen /></LocaleProvider>);
    const menu = screen.getByRole('button', { name: 'Collection' });
    fireEvent.click(menu);
    const collection = await screen.findByRole('dialog', { name: 'Card Collection' });
    const gallery = within(collection);
    const search = gallery.getByRole('textbox', { name: 'Search cards' });
    expect(document.activeElement).toBe(search);
    expect(gallery.queryByRole('button', { name: /^Add |^Remove |^My Deck|New empty deck/ })).toBeNull();
    const token = getAllCards().find(card => card.id === 'squire_token')!;
    const tokenName = cardText('en', token).name;
    fireEvent.change(search, { target: { value: tokenName } });
    fireEvent.click(gallery.getByRole('button', { name: 'Field' }));
    expect(gallery.queryByRole('button', { name: 'View details for ' + tokenName })).toBeNull();
    fireEvent.click(gallery.getByRole('button', { name: 'Creature' }));
    fireEvent.click(gallery.getByRole('button', { name: 'Y' }));
    fireEvent.click(gallery.getByRole('button', { name: String(token.cost) }));
    const entry = gallery.getByRole('button', { name: 'View details for ' + tokenName });
    fireEvent.click(entry);
    const detail = within(screen.getByRole('dialog', { name: tokenName }));
    expect(detail.getByRole('region', { name: 'Card effects' })).toBeTruthy();
    expect(detail.queryByRole('button', { name: 'Add to deck' })).toBeNull();
    expect(detail.getByText('Combat Wear:')).toBeTruthy();
    fireEvent.click(detail.getByRole('button', { name: 'Close card details' }));
    await waitFor(() => expect(document.activeElement).toBe(entry));
    fireEvent.click(gallery.getByRole('button', { name: 'Close collection' }));
    await waitFor(() => expect(document.activeElement).toBe(menu));
  });
  it('keeps a retired Village out of Collection search and the initial detail screen', () => {
    localStorage.setItem(localeKey, 'en');
    const retired = getAllCards().find(card => card.id === 'dec13-midas-052')!;
    const name = cardText('en', retired).name;
    render(<LocaleProvider><DeckBuilderModal open mode="collection" initialDetailId={retired.id} onClose={() => {}} /></LocaleProvider>);
    const collection = within(screen.getByRole('dialog', { name: 'Card Collection' }));
    fireEvent.change(collection.getByRole('textbox'), { target: { value: name } });
    expect(collection.queryByRole('button', { name: 'View details for ' + name })).toBeNull();
    expect(screen.queryByRole('dialog', { name })).toBeNull();
  });
  it('hides retired and old generated-only cards without silently deleting old deck slots', () => {
    localStorage.setItem(localeKey, 'en');
    const previous = useGameStore.getState().customDecks;
    const retired = getCardDef('dec13-midas-052');
    const oldGenerated = getCardDef('dec11-blue-046');
    const oldDeck = { ...getAllDecks()[0], id: 'old-retired-test', name: 'Old deck', nameEn: 'Old deck', isCustom: true,
      cardIds: [...getAllDecks()[0].cardIds.slice(0, 38), retired.id, oldGenerated.id] };
    act(() => useGameStore.setState({ customDecks: [oldDeck] }));
    try {
      const collection = render(<LocaleProvider><DeckBuilderModal open mode="collection" onClose={() => {}} /></LocaleProvider>);
      fireEvent.change(screen.getByRole('textbox', { name: 'Search cards' }), { target: { value: cardText('en', oldGenerated).name } });
      expect(screen.queryByRole('button', { name: 'View details for ' + cardText('en', oldGenerated).name })).toBeNull();
      collection.unmount();
      render(<LocaleProvider><DeckBuilderModal open mode="deck" onClose={() => {}} /></LocaleProvider>);
      fireEvent.change(document.getElementById('load-template-select')!, { target: { value: oldDeck.id } });
      expect(screen.queryByRole('button', { name: 'View details for ' + cardText('en', retired).name + ' in deck' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'View details for ' + cardText('en', oldGenerated).name + ' in deck' })).toBeNull();
      expect(screen.getByText('2 unavailable card slots')).toBeTruthy();
      const replace = screen.getByRole('button', { name: 'Remove unavailable slots from draft' });
      fireEvent.click(replace);
      expect(screen.queryByText('2 unavailable card slots')).toBeNull();
      expect(useGameStore.getState().customDecks[0].cardIds).toEqual(oldDeck.cardIds);
    } finally {
      act(() => useGameStore.setState({ customDecks: previous }));
    }
  });

  it('starts a disposable match from the expanded Collection card and repeats the same test', () => {
    localStorage.setItem(localeKey, 'en');
    const saved = useGameStore.getState();
    try {
      render(<LocaleProvider><DeckBuilderModal open mode="collection" onClose={() => {}} /></LocaleProvider>);
      fireEvent.click(screen.getByRole('button', { name: 'View details for ' + english.name }));
      fireEvent.click(within(screen.getByRole('dialog', { name: english.name })).getByRole('button', { name: 'Try card' }));
      const current = useGameStore.getState();
      expect(current.screen).toBe('GAME');
      expect(current.gameMode).toBe('BOT');
      expect(current.practiceCardId).toBe(sample.id);
      expect(current.gameState?.players.player.hand.map(c => c.cardId)).toEqual([sample.id]);
      expect(current.settings).toBe(saved.settings);
      expect(current.customDecks).toBe(saved.customDecks);
      fireEvent.click(screen.getByRole('button', { name: 'Close card details' }));
      current.rematch();
      expect(useGameStore.getState().gameState?.players.player.hand[0].cardId).toBe(sample.id);
      current.returnToLobby();
      expect(useGameStore.getState().practiceReturnCardId).toBe(sample.id);
      expect(useGameStore.getState().gameState).toBeNull();
    } finally {
      useGameStore.setState(saved);
    }
  });

});
