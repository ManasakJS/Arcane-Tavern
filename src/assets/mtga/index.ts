import type { ManaColor } from '../../engine/types';

export const ARENA_STONE_BG_URL = new URL('./arena-stone-bg.svg', import.meta.url).href;

export const CARD_BACK_URL = new URL('./card-back.svg', import.meta.url).href;

export const LAND_ART_URLS: Record<ManaColor, string> = {
  WHITE: new URL('./land-plains.svg', import.meta.url).href,
  BLUE: new URL('./land-island.svg', import.meta.url).href,
  BLACK: new URL('./land-swamp.svg', import.meta.url).href,
  RED: new URL('./land-mountain.svg', import.meta.url).href,
  GREEN: new URL('./land-forest.svg', import.meta.url).href,
};
