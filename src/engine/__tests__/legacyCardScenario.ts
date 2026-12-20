import { buildCardScenario } from '../cardPractice';
import { getCardDef } from '../cardRegistry';

/** Historical rules and VFX remain testable after a card leaves Collection. */
export function buildLegacyCardScenario(cardId: string, seed?: number) {
  return buildCardScenario(getCardDef(cardId), seed);
}
