import { describe, expect, it } from 'vitest';
import {
  MIDAS_KING_ID, MIDAS_CASTLE_ID, MIDAS_MINE_ID, MIDAS_QUEEN_ID,
  MIDAS_SMALL_GOLD_ID, MIDAS_LARGE_GOLD_ID, MIDAS_GOLD_CRATE_ID,
  addMidasDeckCard, removeMidasDeckCard, isMidasDeckSizeLegal, isMidasDeck,
  midasRebelEffects, clampMidasRebel, midasGoldCombinations, midasPaidYellowDiscount,
  calculateMidasGoldAward
} from '../midasCampaignRules';

describe('Midas starting deck package', () => {
  const fillers = Array.from({length:37}, (_,i)=>'f'+i);
  it.each([MIDAS_KING_ID,MIDAS_CASTLE_ID,MIDAS_MINE_ID])('adds the complete trio once when adding %s', (id) => {
    const next = addMidasDeckCard(fillers,id);
    expect(next?.length).toBe(40);
    expect(next?.slice(-3)).toEqual([MIDAS_KING_ID,MIDAS_CASTLE_ID,MIDAS_MINE_ID]);
    expect(isMidasDeck(next!)).toBe(true);
    expect(addMidasDeckCard(next!, id)).toBeNull();
  });
  it('rejects a partial trio and a non-Midas oversized deck',()=>{
    expect(isMidasDeckSizeLegal([...fillers,'x','y',MIDAS_KING_ID])).toBe(false);
    expect(isMidasDeckSizeLegal([...fillers,'x','y','z','w'])).toBe(false);
  });
  it('requires exactly 50 for the trio and rejects 40 and 51',()=>{
    const next = addMidasDeckCard(fillers,MIDAS_CASTLE_ID)!;
    expect(isMidasDeckSizeLegal(next)).toBe(false);
    expect(isMidasDeckSizeLegal([...next,...Array(10).fill('x')])).toBe(true);
    expect(isMidasDeckSizeLegal([...next,...Array(11).fill('x')])).toBe(false);
    expect(removeMidasDeckCard(next,MIDAS_MINE_ID)).toEqual(fillers);
  });
});
describe('Rebel tiers',()=>{
  it.each([[-1,0],[31,30],[7,7]])('clamps %s to %s', (input,output)=>expect(clampMidasRebel(input)).toBe(output));
  it('uses only the highest repeated effect, while different effects coexist',()=>{
    expect(midasRebelEffects(28)).toEqual({
      workerCostDiscount:0,attackPenalty:2,handCostIncrease:1,escapePercent:90.625,letters:2,
      initialGold:{kind:'large',count:3},smallPercent:0,largePercent:0
    });
    expect(midasRebelEffects(24).escapePercent).toBe(62.5);
    expect(midasRebelEffects(20).escapePercent).toBe(25);
    expect(midasRebelEffects(12)).toMatchObject({attackPenalty:2,smallPercent:25,largePercent:45});
    expect(midasRebelEffects(8)).toMatchObject({attackPenalty:1,smallPercent:25,largePercent:25});
    expect(midasRebelEffects(0).workerCostDiscount).toBe(1);
  });
});
describe('Midas gold and price calculations',()=>{
  it('automatically rolls three small to one large, then three large to one crate',()=>{
    expect(midasGoldCombinations(11,2,1)).toEqual({small:2,large:2,crates:2});
    expect(midasGoldCombinations(9,0,0)).toEqual({small:0,large:0,crates:1});
    expect([MIDAS_SMALL_GOLD_ID,MIDAS_LARGE_GOLD_ID,MIDAS_GOLD_CRATE_ID].length).toBe(3);
  });
  it('applies only the printed history discount with individual floors',()=>{
    expect(midasPaidYellowDiscount(MIDAS_KING_ID,170)).toBe(160);
    expect(midasPaidYellowDiscount(MIDAS_QUEEN_ID,130)).toBe(120);
    expect(midasPaidYellowDiscount(MIDAS_QUEEN_ID,50)).toBe(50);
  });
  it('adds every held reward then floors castle reduction once',()=>{
    expect(calculateMidasGoldAward(5,4,2,true)).toBe(62);
    expect(calculateMidasGoldAward(2,0,0,true)).toBe(1);
    expect(calculateMidasGoldAward(5,4,2,false)).toBe(83);
  });
});
