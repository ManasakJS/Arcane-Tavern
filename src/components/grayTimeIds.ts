export const TIME_DICE='dec13-time-001';
export const TIME_COIN='dec13-time-002';
export const TIME_DRAGON='dec13-time-007';
export const TIME_BANK='dec13-time-009';
export const TIME_PLEDGE='dec13-time-010';
export const TIME_WATCHER='dec13-time-012';
export const TIME_TRAVELER='dec13-time-013';
export const TIME_BELL='dec13-time-014';
export const TIME_FLOWER='dec13-time-020';
export type TimeChoice='HEADS'|'TAILS'|'OVER'|'UNDER';
export function nextTimeCastPicker(cardId:string, returning:boolean) {
 if(cardId==='gray-v2-154')return 'WAGER';
 if(cardId===TIME_COIN)return 'COIN';
 if(cardId===TIME_WATCHER)return 'WATCHER';
 if(cardId===TIME_PLEDGE)return 'PLEDGE';
 if(cardId===TIME_TRAVELER&&!returning)return 'TRAVEL';
}
