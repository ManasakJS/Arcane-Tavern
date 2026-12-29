import {findCardDefView} from './cardRegistry';
import {withInstanceManaCost} from './mana';
import type {CardDefinition, GameState, PlayerId, PlayerState} from './types';

export const HEROIC_MONUMENT = 'ccr-yellow-129';
export const ANIMAL_GRAVE = 'ccr-green-149';
export const FOREST_WRATH = 'ccr-green-152';
export const WILD_WRATH = 'ccr-green-153';
export const MONUMENT_OPTIONS = [
  {id:'monument-double',cost:2,th:'2 แต้ม: ฮีโร่เราได้รับเกราะครั้งถัดไป 2 เท่า',en:'2 points: double your hero’s next armor gain'},
  {id:'monument-discount',cost:4,th:'4 แต้ม: เลือกการ์ดในมือ 2 ใบ ลดค่าร่ายเหลืองใบละ 2 (ค่าร่ายรวมต่ำสุด 1)',en:'4 points: reduce Yellow cost of 2 cards in hand by 2 (minimum total cost 1)'},
  {id:'monument-buff',cost:6,th:'6 แต้ม: ครีเชอร์ฝ่ายเราทุกตัว +2/+2 จนจบเทิร์น',en:'6 points: give allied creatures +2/+2 this turn'},
  {id:'monument-reward',cost:8,th:'8 แต้ม: ฮีโร่เราได้รับเกราะ 12 และรับการ์ดเหลืองสุ่ม 1 ใบ',en:'8 points: gain 12 hero armor and a random Yellow card'},
] as const;

export function isMonoYellow(def:CardDefinition) {
  return def.color==='YELLOW' && def.colors.length===1 && (def.manaCost.colored.YELLOW??0)>0 &&
    def.manaCost.generic===0 && !def.manaCost.hasX;
}
export function weightedYellow(roll:number,reward=false) {
  return roll<(reward?80:70)?'COMMON':roll<(reward?95:90)?'RARE':'EPIC';
}
export function chooseAnimalGraveCount(eligible:number):number {
  return eligible>=24?24:eligible>=16?16:eligible>=8?8:0;
}
export function monumentDiscountCards(state:GameState,side:PlayerId) {
  return state.players[side].hand.filter(c=>{
    const def=findCardDefView(c.cardId);
    if(!def || def.manaCost.hasX || c.monumentYellowDiscount) return false;
    const priced=withInstanceManaCost(def,c,state,side);
    return priced.cost>1 && (priced.manaCost.colored.YELLOW??0)>0;
  });
}
export function allowedMonumentOptions(state:GameState,side:PlayerId) {
  const p=state.players[side];
  return MONUMENT_OPTIONS.filter(({id,cost})=>monumentHasPoints(p,cost)
    && (id!=='monument-double'||!p.doubleNextHeroArmor)
    && (id!=='monument-discount'||monumentDiscountCards(state,side).length>=2)
    && (id!=='monument-buff'||p.board.some(m=>m&&m.health>0&&m.diveState?.level!=='ABYSSAL')));
}
export function monumentHasPoints(player:PlayerState,amount:number) {
  return player.field?.cardId===HEROIC_MONUMENT && (player.field.heroicPoints??0)>=amount;
}
