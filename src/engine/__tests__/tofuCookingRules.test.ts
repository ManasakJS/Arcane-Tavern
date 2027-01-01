import {describe,it,expect} from 'vitest';
import {inspectCook,scoreTofuRecipes,planTofuCooking,tofuCreatureChance,hasSpecialIngredient,CookIngredient} from '../tofuCookingRules';
const tofu:CookIngredient={id:'a',name:'เต้าหู้',rarity:'COMMON',creature:true};
const mushroom:CookIngredient={id:'b',name:'เห็ดหอม',rarity:'COMMON',food:true};
const broth:CookIngredient={id:'c',name:'น้ำซุป',rarity:'RARE',food:true};
const junk:CookIngredient={id:'d',name:'เวทไร้ชื่อ',rarity:'EPIC'};
describe('Heavenly Kitchen scoring',()=>{
 it('counts each ingredient rarity, one junk and full recipe table',()=>{
  const x=inspectCook([tofu,mushroom,broth,junk]); expect(x.valid).toBe(true);expect(x.pEclect).toBe(.25);expect([x.min,x.max]).toEqual([1,2]);
  const scores=scoreTofuRecipes(x.ingredients);expect(scores.find(x=>x.row===86)?.score).toBe(50);
  expect(scores.reduce((sum,x)=>sum+x.score,0)).toBe(257);
 });
 it('rejects menus, duplicate cards and insufficient valid ingredients',()=>{
  expect(inspectCook([tofu,junk]).valid).toBe(false);
  expect(inspectCook([tofu,tofu]).valid).toBe(false);
  expect(inspectCook([tofu,mushroom,{...broth,name:'เมนูน้ำซุป'}]).valid).toBe(false);
 });
 it('counts sugar only when recipe calls for sugar, not as liquid',()=>{
  const sugar:CookIngredient={id:'s',name:'น้ำตาล',rarity:'COMMON',food:true};
  expect(scoreTofuRecipes([sugar]).find(r=>r.row===86)?.score).toBe(0);
  expect(scoreTofuRecipes([sugar]).find(r=>r.row===92)?.score).toBe(30);
 });
 it('never counts either half of an OR twice or per-ingredient negative clipping',()=>{
  expect(scoreTofuRecipes([broth]).find(x=>x.row===86)?.score).toBe(30);
  expect(scoreTofuRecipes([tofu,broth]).find(x=>x.row===91)?.score).toBe(0);
 });
 it('is reproducible and yields valid bounded outcomes across seeds',()=>{
  for(let seed=1;seed<=200;seed++){
   const x=planTofuCooking([tofu,mushroom,broth,junk],seed);
   expect(x).toEqual(planTofuCooking([tofu,mushroom,broth,junk],seed));
   if(x.valid){expect(x.turns).toBe(1);expect([1,2]).toContain(x.count);expect(x.menuRows).toHaveLength(x.count);}
  }
 });
 it('caps creature probability and only gives legendary bonuses to legendary',()=>{
   expect(tofuCreatureChance('LEGENDARY',4,true,15)).toBe(50);
   expect(tofuCreatureChance('COMMON',10,true,15)).toBe(100);
   expect(hasSpecialIngredient(90,[{...broth,name:'เหล้าโลหิตมังกร'}])).toBe(true);
 });
});
