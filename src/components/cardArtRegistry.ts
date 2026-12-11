const CARD_ILLUSTRATIONS = import.meta.glob<string>('./card-art/*.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default',
});

/**
 * Resolves the bundled illustration URL for a given card ID.
 * When `fitted` is true, prefers `.fitted.webp` if available, falling back to `.webp` then `.png`.
 */
export function getCardIllustrationUrl(
  cardId: string,
  options?: { fitted?: boolean },
): string | undefined {
  if (!cardId) return undefined;
  if (cardId === 'dec11-blue-069') return getCardIllustrationUrl('dec11-blue-056', options);
  if (cardId.startsWith('glo-echo-')) return getCardIllustrationUrl(cardId.slice('glo-echo-'.length), options);
  if (options?.fitted) {
    const fitted = CARD_ILLUSTRATIONS[`./card-art/${cardId}.fitted.webp`];
    if (fitted) return fitted;
  }
  return (
    CARD_ILLUSTRATIONS[`./card-art/${cardId}.webp`] ??
    CARD_ILLUSTRATIONS[`./card-art/${cardId}.png`]
  );
}
