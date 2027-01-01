/** Deterministic, data-only scoring for the Heavenly Kitchen. No catalog or UI dependencies. */
import { nextInt } from './rng';
export type CookRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
export interface CookIngredient {
  id: string;
  name: string;
  rarity: CookRarity;
  food?: boolean;
  creature?: boolean;
  cookEffect?: boolean;
}
export const TOFU_MENU_ROWS = [86,87,88,89,90,91,92,61,62,63,32,33,34] as const;
type Term = readonly [readonly string[], number];
interface Recipe {
  row: number;
  terms: readonly Term[];
  otherFood?: number;
  bonusRows?: readonly number[];
  special?: readonly string[];
}
const term = (words: string, weight: number): Term => [words.split('|'),weight];
export const TOFU_RECIPES: readonly Recipe[] = [
  {row:86,terms:[term('เห็ด',15),term('น้ำ|ซุป',30),term('เต้าหู้',5)]},
  {row:87,terms:[term('ไข่',15),term('น้ำ|ซุป',30),term('เต้าหู้',5)],bonusRows:[45,44],special:['พริก','ซอสพริก']},
  {row:88,terms:[term('ไข่',15),term('น้ำ|ซุป',30),term('เต้าหู้',5)],otherFood:2,bonusRows:[13],special:['ทองคำ']},
  {row:89,terms:[term('นม',30),term('เต้าหู้',30),term('น้ำตาล',2)],otherFood:-50,bonusRows:[14],special:['เห็ดทรัฟเฟิล']},
  {row:90,terms:[term('เห็ด',15),term('ซอส',30),term('เต้าหู้',5)],bonusRows:[46,45,12],special:['เหล้า','โลหิต','มังกร']},
  {row:91,terms:[term('สมุนไพร',30),term('น้ำ|ซุป',-30),term('เต้าหู้',5)]},
  {row:92,terms:[term('น้ำตาล',30),term('เต้าหู้',30)],otherFood:-50},
  {row:61,terms:[term('ผลไม้',30),term('เต้าหู้',30),term('น้ำตาล',30)],otherFood:-50,bonusRows:[47]},
  {row:62,terms:[term('น้ำมัน',40),term('ทอด',40),term('เต้าหู้',10)],bonusRows:[73,46],special:['น้ำมัน']},
  {row:63,terms:[term('ข้าว',90),term('เต้าหู้',10)],otherFood:5},
  {row:32,terms:[term('พริก',25),term('สมุนไพร',50),term('เต้าหู้',10),term('ซอส',25),term('เนื้อ',5)],bonusRows:[54,72],special:['พริก','ซอสพริก']},
  {row:33,terms:[term('ผัก',25),term('พริก',25),term('เต้าหู้',25)],bonusRows:[72],special:['พริก','ซอสพริก']},
  {row:34,terms:[term('ผัก',25),term('ผลไม้',25),term('เต้าหู้',50)]},
  {row:169,terms:[term('เต้าหู้',-25)],otherFood:5},
];
const RARITY_POINTS: Record<CookRarity,number> = {COMMON:1,RARE:2,EPIC:3,LEGENDARY:4};
const RARITY_CHANCE: Record<CookRarity,number> = {COMMON:60,RARE:20,EPIC:15,LEGENDARY:5};
function matches(name:string,word:string):boolean {
  return word==='น้ำ' ? name.replace(/น้ำตาล/g,'').includes('น้ำ') : name.includes(word);
}
const SPECIAL_WORDS = TOFU_RECIPES.flatMap(r=>[...r.terms.flatMap(([words])=>words),...(r.special??[])]);
export function classifyCookIngredient(c: CookIngredient): 'FORBIDDEN' | 'INGREDIENT' | 'JUNK' {
  if(c.name.includes('เมนู')) return 'FORBIDDEN';
  if(c.food || c.cookEffect || SPECIAL_WORDS.some(w=>matches(c.name,w))) return 'INGREDIENT';
  return 'JUNK';
}
export function scoreTofuRecipes(ingredients:readonly CookIngredient[],includeOtherMenus=true,fryMultiplier=1) {
  return TOFU_RECIPES.filter(r=>includeOtherMenus || r.row!==169).map(r=>{
    const score=ingredients.reduce((sum,c)=>{
      const terms=r.terms.filter(([words])=>words.some(w=>matches(c.name,w)));
      const own=terms.reduce((n,[words,w])=>n+w*(words.includes('ทอด')?fryMultiplier:1),0);
      return sum+own+(terms.length===0&&c.food?(r.otherFood??0):0);
    },0);
    return {row:r.row,score:Math.max(0,score)};
  });
}
export function cookBounds(ingredients:readonly CookIngredient[]) {
  return {min:Math.floor(ingredients.length/2),max:Math.floor(ingredients.reduce((sum,c)=>sum+RARITY_POINTS[c.rarity],0)/2)};
}
export function tofuCreatureChance(rarity:CookRarity,tofuCreatures:number,special:boolean,legendaryBonus=0) {
  return Math.min(100, RARITY_CHANCE[rarity]+5*tofuCreatures+(special?10:0)+(rarity==='LEGENDARY'?legendaryBonus:0));
}
export function hasSpecialIngredient(row:number,cards:readonly CookIngredient[]) {
  return TOFU_RECIPES.find(r=>r.row===row)?.special?.some(word=>cards.some(c=>matches(c.name,word)))??false;
}
/** Preview before any payment. Duplicate IDs or a Menu are never legal ingredients. */
export function inspectCook(cards:readonly CookIngredient[],minGood=2) {
  const ingredients=cards.filter(c=>classifyCookIngredient(c)==='INGREDIENT');
  const junk=cards.filter(c=>classifyCookIngredient(c)==='JUNK');
  const forbidden=cards.filter(c=>classifyCookIngredient(c)==='FORBIDDEN');
  const valid=cards.length>=2&&ingredients.length>=minGood&&forbidden.length===0&&new Set(cards.map(c=>c.id)).size===cards.length;
  return {valid, ingredients,junk,forbidden,pEclect:cards.length?junk.length/cards.length:0,...cookBounds(ingredients)};
}
export function planTofuCooking(cards:readonly CookIngredient[],rngState:number,options:{minGood?:number;includeOtherMenus?:boolean;fryMultiplier?:number}={}) {
  const check=inspectCook(cards,options.minGood);
  if(!check.valid) return {valid:false as const,rngState};
  const roll=(max:number)=>{const r=nextInt(rngState,max);rngState=r.nextState;return r.value;};
  const scores=scoreTofuRecipes(check.ingredients,options.includeOtherMenus,options.fryMultiplier);
  const total=scores.reduce((sum,r)=>sum+r.score,0);
  const peculiar=(check.junk.length>0&&roll(cards.length)<check.junk.length)||total===0;
  const count=peculiar ? 1 : check.min+roll(check.max-check.min+1);
  const menuRows:number[]=[];
  for(let i=0;i<count;i++){
    if(peculiar){menuRows.push(16);continue;}
    let r=roll(total);
    for(const entry of scores){if(r<entry.score){menuRows.push(entry.row);break;}r-=entry.score;}
  }
  return {valid:true as const,peculiar,count,turns:Math.ceil(count/2),menuRows,scores,total,check,rngState};
}
