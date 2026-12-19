import { describe, expect, it } from 'vitest';
import { createCardPractice } from '../../src/engine/cardPractice';
import { canCastSoulHarvest } from '../../src/engine/validation';
import { projectStateForSeat } from '../projection';

const cardId='core-refresh-blk-020';
describe('Soul Harvest seat projection',()=>{
 for(const seat of ['player','ai'] as const) it(`keeps only ${seat}'s own eligible progress with actionable IDs`,()=>{
  const s=createCardPractice(cardId,42)!;
  const other=seat==='player'?'ai':'player';
  s.activePlayer=seat;
  s.players[seat].manaPool.BLACK=4;
  s.players[seat].graveyard=[
    {cardId,instanceId:'mine',soulHarvestSouls:2},
    {cardId,instanceId:'stolen',soulHarvestSouls:2,graveyardOriginalOwnerId:other},
  ];
  s.players[other].graveyard=[{cardId,instanceId:'opponent',soulHarvestSouls:2}];
  const view=projectStateForSeat(s,seat);
  expect(view.players.player.graveyard[0]).toMatchObject({instanceId:'mine',soulHarvestSouls:2});
  expect(view.players.player.graveyard[1].soulHarvestSouls).toBeUndefined();
  expect(view.players.ai.graveyard[0].soulHarvestSouls).toBeUndefined();
  expect(canCastSoulHarvest(view,'player','mine')).toBe(true);
  expect(canCastSoulHarvest(view,'player','stolen')).toBe(false);
  expect(s.players[seat].graveyard[1].soulHarvestSouls).toBe(2);
 });
});
