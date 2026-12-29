/**
 * Browser & Web Worker card catalog data source (aliased in vite.config.ts only).
 * Contains ZERO static JSON imports so 2.7 MB of card JSONs are fetched once as a
 * cacheable external `card-catalog.json` (parsed natively by Response.json()) and
 * forwarded to aiWorker via INIT_CATALOG without duplicating them in JS bundles.
 */
import type { CardCatalogPayload } from './cardCatalogSource';

export type {
  CardCatalogPayload,
  RawCardDefinition,
  RawDeckPreset,
} from './cardCatalogSource';

export const NEEDS_CATALOG_HYDRATION = true;

let hydratedCatalog: CardCatalogPayload | null = null;
const hydrators: Array<(payload: CardCatalogPayload) => void> = [];

export function getInitialCardCatalog(): CardCatalogPayload | null {
  return hydratedCatalog;
}

export function getHydratedCardCatalog(): CardCatalogPayload | null {
  return hydratedCatalog;
}

export function hydrateCardCatalog(payload: CardCatalogPayload): void {
  hydratedCatalog = payload;
  for (const fn of hydrators) {
    fn(payload);
  }
}

export function registerCatalogHydrator(fn: (payload: CardCatalogPayload) => void): void {
  hydrators.push(fn);
  if (hydratedCatalog) {
    fn(hydratedCatalog);
  }
}
