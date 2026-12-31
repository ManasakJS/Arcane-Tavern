/** Shared deterministic rules. No registry or DOM dependencies. */
export const MIDAS_KING_ID = 'dec13-midas-001';
export const MIDAS_CASTLE_ID = 'dec13-midas-013';
export const MIDAS_MINE_ID = 'midas-campaign-004';
export const MIDAS_QUEEN_ID = 'dec13-midas-036';
export const MIDAS_SMALL_GOLD_ID = 'midas-campaign-aux-70';
export const MIDAS_LARGE_GOLD_ID = 'midas-campaign-aux-71';
export const MIDAS_GOLD_CRATE_ID = 'midas-campaign-aux-72';
export const MIDAS_GOLD_MELT_VALUES: Readonly<Record<string,number>> = {
  [MIDAS_SMALL_GOLD_ID]:2, [MIDAS_LARGE_GOLD_ID]:6, [MIDAS_GOLD_CRATE_ID]:18,
};
export const MIDAS_DECK_MIN = 40;
export const MIDAS_DECK_MAX = 50;
export const MIDAS_PACKAGE = [MIDAS_KING_ID, MIDAS_CASTLE_ID, MIDAS_MINE_ID] as const;

export function isMidasPackageCard(id: string): boolean {
  return (MIDAS_PACKAGE as readonly string[]).includes(id);
}
export function isMidasDeck(ids: readonly string[]): boolean {
  return MIDAS_PACKAGE.every(id => ids.filter(cardId => cardId === id).length === 1);
}
export function midasDeckLimit(ids: readonly string[]): number {
  return isMidasDeck(ids) ? MIDAS_DECK_MAX : MIDAS_DECK_MIN;
}
export function isMidasDeckSizeLegal(ids: readonly string[]): boolean {
  const anyPackage = ids.some(isMidasPackageCard);
  if (anyPackage && !isMidasDeck(ids)) return false;
  return anyPackage ? ids.length===MIDAS_DECK_MAX : ids.length===MIDAS_DECK_MIN;
}
/** Do not silently replace unrelated cards or duplicate package members. */
export function addMidasDeckCard(ids: readonly string[], id: string): string[] | null {
  if (isMidasPackageCard(id)) {
    if (ids.includes(id)) return null;
    const result = [...ids.filter(c => !isMidasPackageCard(c)), ...MIDAS_PACKAGE];
    return result.length <= MIDAS_DECK_MAX ? result : null;
  }
  return ids.length < midasDeckLimit(ids) ? [...ids, id] : null;
}
/** Removing any package member opts out of the package; other cards stay in the draft. */
export function removeMidasDeckCard(ids: readonly string[], id: string): string[] {
  if (isMidasPackageCard(id)) return ids.filter(c => !isMidasPackageCard(c));
  const i = ids.lastIndexOf(id);
  return i < 0 ? [...ids] : [...ids.slice(0, i), ...ids.slice(i + 1)];
}

export function clampMidasRebel(value: number): number {
  return Math.max(0, Math.min(30, Number.isFinite(value) ? Math.floor(value) : 0));
}
export interface MidasRebelEffects {
  workerCostDiscount: number;
  attackPenalty: number;
  handCostIncrease: number;
  escapePercent: number;
  letters: number;
  initialGold: {kind:'large';count:number} | null;
  smallPercent: number;
  largePercent: number;
}
/** Effects of different kinds accumulate; each repeated kind uses its highest tier. */
export function midasRebelEffects(value: number): MidasRebelEffects {
  const r = clampMidasRebel(value);
  return {
    workerCostDiscount: r === 0 ? 1 : 0,
    attackPenalty: r >= 12 ? 2 : r >= 8 ? 1 : 0,
    handCostIncrease: r >= 16 ? 1 : 0,
    escapePercent: r >= 28 ? 90.625 : r >= 24 ? 62.5 : r >= 20 ? 25 : 0,
    letters: r >= 28 ? 2 : r >= 24 ? 1 : 0,
    initialGold: r >= 16 ? {kind:'large',count:r >= 20 ? 3 : 1} : null,
    smallPercent: r >= 16 ? 0 : r >= 4 ? 25 : 0,
    largePercent: r >= 16 ? 0 : r >= 12 ? 45 : r >= 8 ? 25 : r >= 4 ? 5 : 0,
  };
}

export function midasGoldCombinations(small: number, large: number, crates: number) {
  large += Math.floor(small / 3);
  return {small: small % 3, large: large % 3, crates: crates + Math.floor(large / 3)};
}
export function midasPaidYellowDiscount(id: string, spent: number): number {
  return Math.max(0, Math.min(id === MIDAS_KING_ID ? 160 : id === MIDAS_QUEEN_ID ? 120 : 0, Math.floor(spent)));
}
/** Board/graveyard current cost: only the permanent coating survives zone changes. */
export function midasCurrentCost(printed:number, instance:{midasCoatingCost?:number;midasStatueCost?:number}):number {
  return instance.midasStatueCost??(printed+(instance.midasCoatingCost??0));
}

/** Caller supplies server-validated base reward and held treasure counts, only for eligible PvP. */
export function calculateMidasGoldAward(base: number, treasures: number, crates: number, castleDestroyed: boolean, castCrates = 0): number {
  const total = base + 15 * treasures + 9 * crates + castCrates;
  return castleDestroyed ? Math.floor(total * 0.75) : total;
}

export function hasMidasMine(p:{altars?:readonly ({cardId:string}|null)[]}):boolean{return !!p.altars?.some(a=>a?.cardId===MIDAS_MINE_ID);}
export function isMidasWorker(cardId:string):boolean{return /^midas-campaign-(01[7-9]|02[0-2]|03[5-9]|040)$/.test(cardId);}
