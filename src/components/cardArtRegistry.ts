import {
  CARD_ART_PNG_SET,
  CARD_ART_WEBP_SET,
  FITTED_CARD_ART_SET,
} from './cardArtManifest';

const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

// Deliberate Gray expansion art carryovers from retired cards with matching subjects.
// Real illustrations for a new ID override these aliases.
const GRAY_ART_CARRYOVERS = new Map<string, string>([
  ['dec12-gray-001', 'mana_acceleration_ritual'],
  ['dec12-gray-002', 'chrono_apprentice'],
  ['dec12-gray-003', 'ex-gray-012'],
  ['dec12-gray-004', 'ex-gray-008'],
  ['dec12-gray-005', 'glo-ctl-gry-04'],
  ['dec12-gray-006', 'glo-ctl-gry-09'],
  ['dec12-gray-007', 'ex-gray-021'],
  ['dec12-gray-008', 'temporal_rift_mage'],
  ['dec12-gray-009', 'ex-gray-015'],
  ['dec12-gray-013', 'ex-gray-005'],
  ['dec12-gray-016', 'glo-ctl-gry-12'],
  ['dec12-gray-017', 'chrono_warden_golem'],
  ['dec12-gray-018', 'glo-ctl-gry-11'],
  ['dec12-gray-020', 'ex-gray-030'],
  ['dec12-gray-021', 'ex-gray-018'],
  ['dec12-gray-022', 'paradox_drake'],
  ['dec12-gray-025', 'ex-gray-029'],
  ['dec12-gray-027', 'ex-gray-028'],
  ['dec12-gray-035', 'ex-gray-006'],
  ['dec12-gray-045', 'ex-gray-022'],
]);

/**
 * Resolves the illustration URL in `public/card-art/` for a given card ID.
 * When `fitted` is true, prefers `.fitted.webp` if available, falling back to `.webp` then `.png`.
 */
export function getCardIllustrationUrl(
  cardId: string,
  options?: { fitted?: boolean },
): string | undefined {
  if (!cardId) return undefined;
  if (cardId === 'core-white-v2-spirit-form') return getCardIllustrationUrl('core-white-v2-134', options);
  if (cardId === 'dec11-blue-069') return getCardIllustrationUrl('dec11-blue-056', options);
  if (cardId.startsWith('glo-echo-')) return getCardIllustrationUrl(cardId.slice('glo-echo-'.length), options);
  if (options?.fitted && FITTED_CARD_ART_SET.has(cardId)) {
    return `${PUBLIC_BASE}card-art/${cardId}.fitted.webp`;
  }
  if (CARD_ART_WEBP_SET.has(cardId)) {
    return `${PUBLIC_BASE}card-art/${cardId}.webp`;
  }
  if (CARD_ART_PNG_SET.has(cardId)) {
    return `${PUBLIC_BASE}card-art/${cardId}.png`;
  }
  const carryover = GRAY_ART_CARRYOVERS.get(cardId);
  return carryover ? getCardIllustrationUrl(carryover, options) : undefined;
}
