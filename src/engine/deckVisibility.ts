import type { CardDefinition } from './types';

// Existing IDs retained for history or explicitly callable generated effects.
// They are not visible in either browsable collection or a saved deck's card list.
export const hiddenLegacyCardIds = new Set([
  'core-white-v2-spirit-form',
  'dec13-green-020', 'dec11-blue-063', 'dec11-blue-046',
  'ember_spark_token', 'smoldering_spark_token', 'red-rework-phoenix-egg',
  'red-rework-foundry-spirit',
]);
export const isDeckCardAvailable = <T extends Pick<CardDefinition, 'id' | 'collectible' | 'retired'>>(card: T | undefined | null): card is T =>
  !!card && card.collectible && !card.retired && !hiddenLegacyCardIds.has(card.id);
export const isCollectionCardVisible = (card: Pick<CardDefinition, 'id' | 'retired'>) =>
  !card.retired && !hiddenLegacyCardIds.has(card.id);
