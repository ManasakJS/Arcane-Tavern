import {describe,it,expect} from 'vitest';
import {tofuCreatureBonus,changeTofuPoints,tofuPoints,TOFU_POT_ID} from '../tofuCampaignRules';
import type {CardDefinition,PlayerState} from '../types';
const p=(n:number)=>({altars:[{cardId:TOFU_POT_ID,instanceId:'pot'}],tofuRestPoints:n}) as unknown as PlayerState;
const d=(row:number,interval=25,multiplier=1)=>({name:'เต้าหู้',type:'CREATURE',tofuCampaignRow:row,tofuScaling:{interval,multiplier}}) as unknown as CardDefinition;
describe('resting tofu pot',()=>{
 it('caps at 120, refuses insufficient points and does not affect another owner',()=>{
   const a=p(119),b=p(8);expect(changeTofuPoints(a,5)).toBe(true);expect(tofuPoints(a)).toBe(120);
   expect(changeTofuPoints(b,-10)).toBe(false);expect(tofuPoints(b)).toBe(8);
   expect(changeTofuPoints(a,-60)).toBe(true);expect(tofuPoints(a)).toBe(60);
   a.altars=[];expect(tofuPoints(a)).toBe(0);
 });
 it('uses the higher shared tier instead of adding both; independently scales individual cards',()=>{
  expect(tofuCreatureBonus(p(19),d(71))).toEqual({attack:0,health:0,keywords:[]});
  expect(tofuCreatureBonus(p(20),d(71))).toEqual({attack:1,health:1,keywords:[]});
  expect(tofuCreatureBonus(p(39),d(71))).toEqual({attack:2,health:2,keywords:[]});
  expect(tofuCreatureBonus(p(40),d(71))).toEqual({attack:2,health:3,keywords:[]});
  expect(tofuCreatureBonus(p(100),d(71))).toEqual({attack:5,health:7,keywords:[]});
  expect(tofuCreatureBonus(p(60),d(8,10,2))).toMatchObject({attack:13,health:14});
 });
 it('grants and removes the intended keyword at its exact threshold',()=>{
  expect(tofuCreatureBonus(p(99),d(72)).keywords).toEqual([]);
  expect(tofuCreatureBonus(p(100),d(72)).keywords).toEqual(['HASTE']);
  expect(tofuCreatureBonus(p(80),d(44,20)).keywords).toEqual(['INFLICT_BLEED']);
 });
});
