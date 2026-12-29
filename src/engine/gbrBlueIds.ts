// Leaf constants: safe to import while the engine's effect modules initialize.
export const GBR_TOWER='gbr-v2-blue-087', GBR_XINGLING='gbr-v2-blue-151', GBR_SWORD='gbr-v2-blue-154', GBR_SCHOOL='gbr-v2-blue-162';

// Keep legacy bits stable for saved mid-game instances; bit 4 belonged to the removed discard mode.
export const XINGLING_MODE_BITS = {
  'gbr-xingling-combo': 1,
  'gbr-xingling-summon': 2,
  'gbr-xingling-manual': 16,
  'gbr-xingling-disciples': 32,
  'gbr-xingling-cataclysm': 8,
} as const;
export const XINGLING_MODE_COUNT=Object.keys(XINGLING_MODE_BITS).length;
export function xinglingModeBit(id:string):number {
  return Object.prototype.hasOwnProperty.call(XINGLING_MODE_BITS,id)?XINGLING_MODE_BITS[id as keyof typeof XINGLING_MODE_BITS]:0;
}
export function xinglingModesUsed(mask:number|undefined):number {
  return Object.values(XINGLING_MODE_BITS).filter(bit=>((mask??0)&bit)!==0).length;
}
export const XINGLING_COMBO_IDS=['ccr-blue-103','gbr-v2-blue-102','ccr-blue-139','ccr-blue-140'] as const;
export const XINGLING_DISCIPLE_IDS=['dec12-blue-016','dec13-frost-020','dec11-blue-047','dec13-frost-014'] as const;
export const XINGLING_MANUAL_ID='ccr-blue-131';
export const XINGLING_CATACLYSM_ID='gbr-v2-blue-153';
