import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardDefinition } from '@/engine/types';
import { LocaleProvider, localeKey } from '@/i18n/Locale';
import { DeckBuilderModal } from '../DeckBuilderModal';
import { DeckCardDetail } from '../DeckCardDetail';
import { useGameStore } from '@/store/useGameStore';

function makeCard(overrides: Partial<CardDefinition> & { id: string; name: string; nameEn: string }): CardDefinition {
  return {
    cost: 2,
    manaCost: { colored: { YELLOW: 2 }, generic: 0 },
    color: 'YELLOW',
    colors: ['YELLOW'],
    type: 'CREATURE',
    attack: 2,
    health: 2,
    keywords: [],
    targetRequirement: 'NONE',
    effects: [],
    description: 'การ์ดทดสอบ',
    descriptionEn: 'Test card',
    collectible: true,
    art: { theme: 'arcane', emblem: '✦', accentColor: '#d4a84f', bgGradient: 'from-amber-900 to-stone-950' },
    ...overrides,
  };
}

const TEST_CARDS: CardDefinition[] = [
  makeCard({ id: 'test-common-unassigned', name: 'ทหารอาสา', nameEn: 'Volunteer Soldier', rarity: undefined, cardSet: undefined }),
  makeCard({ id: 'test-rare-standard', name: 'อัศวินมาตรฐาน', nameEn: 'Standard Knight', rarity: 'RARE', cardSet: 'STANDARD' }),
  makeCard({ id: 'test-epic-campaign', name: 'จอมเวทแคมเปญ', nameEn: 'Campaign Mage', rarity: 'EPIC', cardSet: 'CAMPAIGN' }),
  makeCard({ id: 'test-legendary-standard', name: 'ราชันย์ตำนาน', nameEn: 'Legendary King', rarity: 'LEGENDARY', cardSet: 'STANDARD' }),
];

let galleryForTest = TEST_CARDS;

vi.mock('@/engine/index', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/engine/index')>();
  return {
    ...actual,
    getAllCards: () => galleryForTest,
  };
});

afterEach(() => {
  localStorage.removeItem(localeKey);
  galleryForTest = TEST_CARDS;
  vi.restoreAllMocks();
});

describe('DeckBuilderModal rarity and card set filters', () => {
  it.each(['collection', 'deck'] as const)(
    'filters by rarity (treating undefined rarity as Common) and card set (keeping unassigned only in All Sets) in %s mode',
    (mode) => {
      localStorage.setItem(localeKey, 'en');
      render(
        <LocaleProvider>
          <DeckBuilderModal open mode={mode} onClose={() => {}} />
        </LocaleProvider>,
      );

      // Initially all 4 cards are visible and Clear filters is hidden
      expect(screen.getByRole('button', { name: 'View details for Volunteer Soldier' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Standard Knight' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Campaign Mage' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Legendary King' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();

      // Filter by Common -> matches card with rarity: undefined
      const rarityGroup = screen.getByRole('group', { name: 'Filter by rarity' });
      fireEvent.click(within(rarityGroup).getByRole('button', { name: 'Common' }));
      expect(screen.getByRole('button', { name: 'View details for Volunteer Soldier' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'View details for Standard Knight' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'View details for Campaign Mage' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'View details for Legendary King' })).toBeNull();

      // Filter by Legendary -> only Legendary King
      fireEvent.click(within(rarityGroup).getByRole('button', { name: 'Legendary' }));
      expect(screen.getByRole('button', { name: 'View details for Legendary King' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'View details for Volunteer Soldier' })).toBeNull();

      // Reset rarity back to All Rarities, then filter by Standard
      fireEvent.click(within(rarityGroup).getByRole('button', { name: 'All Rarities' }));
      const setGroup = screen.getByRole('group', { name: 'Filter by card set' });
      fireEvent.click(within(setGroup).getByRole('button', { name: 'Standard' }));
      expect(screen.getByRole('button', { name: 'View details for Standard Knight' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Legendary King' })).toBeTruthy();
      // Unassigned & Campaign cards must not appear in Standard
      expect(screen.queryByRole('button', { name: 'View details for Volunteer Soldier' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'View details for Campaign Mage' })).toBeNull();

      // Filter by Campaign -> only Campaign Mage
      fireEvent.click(within(setGroup).getByRole('button', { name: 'Campaign' }));
      expect(screen.getByRole('button', { name: 'View details for Campaign Mage' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'View details for Volunteer Soldier' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'View details for Standard Knight' })).toBeNull();

      // Combine with Epic rarity -> still matches Campaign Mage; switch to Rare -> empty state
      fireEvent.click(within(rarityGroup).getByRole('button', { name: 'Epic' }));
      expect(screen.getByRole('button', { name: 'View details for Campaign Mage' })).toBeTruthy();
      fireEvent.click(within(rarityGroup).getByRole('button', { name: 'Rare' }));
      expect(screen.queryByRole('button', { name: 'View details for Campaign Mage' })).toBeNull();

      // Clear filters restores all 4 cards and hides itself
      fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(screen.getByRole('button', { name: 'View details for Volunteer Soldier' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Standard Knight' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Campaign Mage' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Legendary King' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    },
  );

  it('restores every filter, search, page and scroll after card practice remounts the collection', () => {
    localStorage.setItem(localeKey, 'en');
    galleryForTest = [
      ...TEST_CARDS,
      ...Array.from({ length: 52 }, (_, i) => makeCard({
        id: `practice-${i}`,
        name: `Trial ${String(i).padStart(2, '0')}`,
        nameEn: `Trial ${String(i).padStart(2, '0')}`,
        rarity: 'RARE', cardSet: 'STANDARD',
      })),
    ];
    const original = useGameStore.getState().startCardPractice;
    const startPractice = vi.fn();
    act(() => useGameStore.setState({ startCardPractice: startPractice }));
    const view = (initialDetailId?: string) => (
      <LocaleProvider>
        <DeckBuilderModal open mode="collection" initialDetailId={initialDetailId} onClose={() => {}} />
      </LocaleProvider>
    );
    try {
      const first = render(view());
      fireEvent.change(screen.getByRole('textbox', { name: 'Search cards' }), { target: { value: 'Trial' } });
      for (const name of ['Creature', 'Y', '2', 'Rare', 'Standard']) {
        fireEvent.click(screen.getByRole('button', { name }));
      }
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(screen.getByText('2 / 2')).toBeTruthy();
      const card = screen.getByRole('button', { name: 'View details for Trial 49' });
      const scroll = card.closest<HTMLDivElement>('.tavern-scroll')!;
      scroll.scrollTop = 160;
      fireEvent.click(card);
      fireEvent.click(screen.getByRole('button', { name: 'Try card' }));
      expect(startPractice).toHaveBeenCalledWith('practice-49');
      first.unmount();

      const returned = render(view('practice-49'));
      fireEvent.click(screen.getByRole('button', { name: 'Close card details' }));
      expect((screen.getByRole('textbox', { name: 'Search cards' }) as HTMLInputElement).value).toBe('Trial');
      for (const name of ['Creature', 'Y', '2', 'Rare', 'Standard']) {
        expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true');
      }
      expect(screen.getByText('2 / 2')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'View details for Trial 49' }).closest<HTMLDivElement>('.tavern-scroll')!.scrollTop).toBe(160);
      fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(screen.getByText('1 / 2')).toBeTruthy();
      returned.unmount();

      render(view());
      expect((screen.getByRole('textbox', { name: 'Search cards' }) as HTMLInputElement).value).toBe('');
      expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    } finally {
      act(() => useGameStore.setState({ startCardPractice: original }));
    }
  });

  it('shows Thai labels for set filter and clear button in default Thai locale', () => {
    localStorage.setItem(localeKey, 'th');
    render(
      <LocaleProvider>
        <DeckBuilderModal open mode="collection" onClose={() => {}} />
      </LocaleProvider>,
    );

    const rarityGroup = screen.getByRole('group', { name: 'กรองระดับการ์ด' });
    const setGroup = screen.getByRole('group', { name: 'กรองชุดการ์ด' });
    expect(within(rarityGroup).getByRole('button', { name: 'ทุกระดับ' })).toBeTruthy();
    expect(within(setGroup).getByRole('button', { name: 'ทุกชุด' })).toBeTruthy();
    expect(within(setGroup).getByRole('button', { name: 'มาตรฐาน' })).toBeTruthy();
    expect(within(setGroup).getByRole('button', { name: 'แคมเปญ' })).toBeTruthy();

    fireEvent.click(within(setGroup).getByRole('button', { name: 'แคมเปญ' }));
    expect(screen.getByRole('button', { name: 'ล้างตัวกรอง' })).toBeTruthy();
  });

  it('paginates card gallery in deck builder mode and resets page on filter change', () => {
    localStorage.setItem(localeKey, 'en');
    galleryForTest = Array.from({ length: 52 }, (_, i) => {
      const num = String(i + 1).padStart(2, '0');
      return makeCard({
        id: `deck-page-${num}`,
        name: `การ์ด ${num}`,
        nameEn: `Deck Card ${num}`,
        rarity: 'COMMON',
        cardSet: 'STANDARD',
      });
    });

    render(
      <LocaleProvider>
        <DeckBuilderModal open mode="deck" onClose={() => {}} />
      </LocaleProvider>,
    );

    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View details for Deck Card 01' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'View details for Deck Card 49' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View details for Deck Card 49' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'View details for Deck Card 01' })).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search cards' }), {
      target: { value: 'Deck Card 01' },
    });
    expect(screen.queryByText('2 / 2')).toBeNull();
    expect(screen.getByRole('button', { name: 'View details for Deck Card 01' })).toBeTruthy();
  });
});

describe('DeckCardDetail cardSet badge', () => {
  it('shows Standard or Campaign badge only when cardSet is defined', () => {
    localStorage.setItem(localeKey, 'en');

    const { rerender } = render(
      <LocaleProvider>
        <DeckCardDetail card={TEST_CARDS[1]} onClose={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.getByText('Standard')).toBeTruthy();

    rerender(
      <LocaleProvider>
        <DeckCardDetail card={TEST_CARDS[2]} onClose={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.getByText('Campaign')).toBeTruthy();

    rerender(
      <LocaleProvider>
        <DeckCardDetail card={TEST_CARDS[0]} onClose={() => {}} />
      </LocaleProvider>,
    );
    expect(screen.queryByText('Standard')).toBeNull();
    expect(screen.queryByText('Campaign')).toBeNull();
  });
});
