import { describe, expect, it } from 'vitest';
import { getAllDecks } from '../../src/engine/cardRegistry';
import { validateDeckSubmission } from '../deckValidator';

describe('current presets in PvP', () => {
  it.each(getAllDecks())('accepts $id with exactly its displayed cards and colors', (preset) => {
    const selected = validateDeckSubmission({ deckId: preset.id });
    expect(selected.cardIds).toEqual(preset.cardIds);
    expect(selected.colors).toEqual(preset.colors);
    // A copied preset must also pass the stricter custom-deck checks.
    expect(validateDeckSubmission({
      deckId: 'copied-preset', cardIds: preset.cardIds, colors: preset.colors,
    }).cardIds).toHaveLength(40);
  });
});
