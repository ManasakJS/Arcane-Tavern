import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAllDecks, getCardDef } from '@/engine';
import { LocaleProvider, localeKey } from '@/i18n/Locale';
import { CUSTOM_DECKS_STORAGE_KEY } from '@/storage/customDecks';
import { decodeDeckCode, encodeDeckCode } from '@/storage/deckCode';
import { useGameStore } from '@/store/useGameStore';
import { DeckBuilderModal } from '../DeckBuilderModal';

vi.mock('@/engine/index', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/engine/index')>();
  return { ...actual, getAllCards: () => actual.getAllCards().slice(0, 8) };
});

const initial = useGameStore.getState();
const deck = getAllDecks()[1]!;
const existing = { ...getAllDecks()[0]!, id: 'custom_existing', name: 'Existing', isCustom: true };

function openBuilder(mode: 'deck' | 'collection' = 'deck') {
  localStorage.setItem(localeKey, 'en');
  render(<LocaleProvider><DeckBuilderModal open mode={mode} onClose={() => {}} /></LocaleProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(localeKey);
  localStorage.removeItem(CUSTOM_DECKS_STORAGE_KEY);
  useGameStore.setState(initial, true);
});

describe('deck code controls', () => {
  it('copies the current deck using the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    openBuilder();
    fireEvent.click(screen.getByRole('button', { name: 'Copy deck code' }));
    await screen.findByText('Deck code copied. Ready to share!');
    expect(decodeDeckCode(writeText.mock.calls[0][0], getCardDef)).toMatchObject({ ok: true, cardIds: getAllDecks()[0].cardIds });
  });

  it('shows a selectable code when clipboard access fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    openBuilder();
    fireEvent.click(screen.getByRole('button', { name: 'Copy deck code' }));
    const textbox = await screen.findByRole('textbox', { name: 'Code to copy' }) as HTMLTextAreaElement;
    expect(textbox.readOnly).toBe(true);
    expect(textbox.value.startsWith('ARCANE1:')).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(textbox));
  });

  it('rejects a bad code, then creates a draft with the imported cards without overwriting a saved deck', () => {
    localStorage.setItem(CUSTOM_DECKS_STORAGE_KEY, JSON.stringify([existing]));
    useGameStore.setState({ customDecks: [existing] });
    openBuilder();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: existing.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Paste deck code' }));
    const input = screen.getByRole('textbox', { name: 'Deck code' });
    fireEvent.change(input, { target: { value: 'broken' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load deck from code' }));
    expect(screen.getByRole('alert').textContent).toContain('Invalid deck code');
    expect((document.getElementById('custom-deck-name') as HTMLInputElement).value).toBe('Existing');
    fireEvent.change(input, { target: { value: encodeDeckCode('Deck shared by a friend', deck.cardIds) } });
    fireEvent.click(screen.getByRole('button', { name: 'Load deck from code' }));
    expect(screen.getByRole('status').textContent).toContain('Save it as a new deck');
    expect(useGameStore.getState().customDecks.map(d => d.id)).toEqual([existing.id]);
    fireEvent.click(screen.getByRole('button', { name: /^(Save Deck|บันทึกเด็ค)$/i }));
    expect(useGameStore.getState().customDecks).toHaveLength(2);
    expect(useGameStore.getState().customDecks[0].cardIds).toEqual(existing.cardIds);
    expect(useGameStore.getState().customDecks[1]).toMatchObject({ name: 'Deck shared by a friend', cardIds: deck.cardIds });
  });

  it('does not add deck editing controls to Collection', () => {
    openBuilder('collection');
    expect(screen.queryByRole('button', { name: 'Paste deck code' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy deck code' })).toBeNull();
  });
});

describe('physically removed Midas card slots',()=>{
  it('shows missing slots without crashing and repairs only an unsaved draft',()=>{
    const damaged={...existing,id:'custom_damaged_midas',name:'Damaged Midas deck',
      cardIds:['dec13-midas-006','dec13-midas-017',...existing.cardIds.slice(2)]};
    useGameStore.setState({customDecks:[damaged]});
    openBuilder();
    fireEvent.change(screen.getByRole('combobox'),{target:{value:damaged.id}});
    expect(screen.getByText('2 unavailable card slots')).toBeTruthy();
    expect((screen.getByRole('button',{name:/^(Save Deck|บันทึกเด็ค)$/i}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'Remove unavailable slots from draft'}));
    expect(screen.queryByText('2 unavailable card slots')).toBeNull();
    expect((screen.getByRole('button',{name:/^(Save Deck|บันทึกเด็ค)$/i}) as HTMLButtonElement).disabled).toBe(true);
    expect(useGameStore.getState().customDecks[0].cardIds).toEqual(damaged.cardIds);
  });
});
