import {describe,it,expect} from 'vitest';
import {advanceQueenBands,checkpointQueenBands} from '../midasQueenCost';
import {instanceManaCost,withInstanceManaCost} from '../mana';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
const id='dec13-midas-036';
describe('Queen X/Y cost bands',()=>{
 it('matches 45 → 42 → 39 → 70 → 40 without reusing prior discounts or payments',()=>{
  const a=advanceQueenBands({x:120,y:40,paid:0,delta:0},115,0);expect(a.x+a.y).toBe(45);
  const b=advanceQueenBands(a,117,-1);expect(b.x+b.y).toBe(42);
  const c=advanceQueenBands(b,120,-1);expect(c.x+c.y).toBe(39);
  const d=advanceQueenBands(c,120,30);expect(d.x+d.y).toBe(70);
  const e=advanceQueenBands(d,150,30);expect(e.x+e.y).toBe(40);
  expect(advanceQueenBands(e,150,29).y).toBe(39);
 });
 it('caps permanent other discounts at Y=0 and never banks unused Yellow spend',()=>{
  const a=advanceQueenBands({x:120,y:40,paid:0,delta:0},200,-80);expect(a).toMatchObject({x:0,y:0});
  const b=advanceQueenBands(a,200,-20);expect(b).toMatchObject({x:20,y:40});
  expect(advanceQueenBands(b,220,-20)).toMatchObject({x:0,y:40});
 });
 it('quotes engine and UI consistently when cost changes, preserving per-instance bands',()=>{
  const s=createCardPractice(id,10)!;const p=s.players.player;
  const q={cardId:id,instanceId:'queen',coloredManaDiscount:{YELLOW:0}};p.hand=[q];
  p.midasYellowManaPaid=115;checkpointQueenBands(p);expect(withInstanceManaCost(getCardDef(id),q,s,p.id).cost).toBe(45);
  p.midasYellowManaPaid=117;q.coloredManaDiscount.YELLOW=1;checkpointQueenBands(p);expect(instanceManaCost(getCardDef(id),q,s,p.id).cost).toBe(42);
  p.midasYellowManaPaid=120;checkpointQueenBands(p);expect(withInstanceManaCost(getCardDef(id),q,s,p.id).cost).toBe(39);
  q.coloredManaDiscount.YELLOW=-30;checkpointQueenBands(p);expect(withInstanceManaCost(getCardDef(id),q,s,p.id).cost).toBe(70);
  p.midasYellowManaPaid=150;checkpointQueenBands(p);expect(withInstanceManaCost(getCardDef(id),q,s,p.id).cost).toBe(40);
 });
});
