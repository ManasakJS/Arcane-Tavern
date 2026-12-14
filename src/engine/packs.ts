import type { CardRarity } from './types';

export const packNames = {
  STANDARD:'Standard Pack', RED:'แพ็กสีแดง', BLUE:'แพ็กสีฟ้า', GREEN:'แพ็กสีเขียว',
  WHITE:'แพ็กสีขาว', BLACK:'แพ็กสีดำ', YELLOW:'แพ็กสีเหลือง', GRAY:'แพ็กสีเทา',
};
export type Pack = keyof typeof packNames;
export const packKinds = Object.keys(packNames) as Pack[];
export const refund: Record<CardRarity,number> = { COMMON:1, RARE:3, EPIC:10, LEGENDARY:30 };
export function packPrice(kind: Pack, count: 1|10) {
  return (kind === 'STANDARD' ? 20 : 30) * count - (count === 10 ? 10 : 0);
}

export interface Order {
  action:'buy'|'open';
  kind:Pack;
  count:1|10;
  version:number;
  id:string;
}
export interface Drop { card:string; gold:number }
export interface Inventory {
  version:number;
  pity:number;
  packs:Partial<Record<Pack,number>>;
  cards:Record<string,number>;
  last?:Order;
  reveals?:Drop[];
}
export const emptyInventory = ():Inventory => ({version:0,pity:0,packs:{},cards:{}});
export interface PackView { inventory:Inventory; gold:number; issue?:'funds'|'stock'|'changed' }
