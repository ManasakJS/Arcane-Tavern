import { describe, expect, it } from 'vitest';
import { getCardDef } from '../cardRegistry';
import { bounceCreature, moveCreatureToOwnGraveyard, phaseCreature, placeMinionInSlot, resolveDeaths, resolveEffects } from '../effects';
import { restoreExileTimeline } from '../grayTimeline';
import { createMatch } from '../reducer';
import type { GameEvent } from '../events';

const id='fire_elemental';
describe('Soul Harvest extra life',()=>{
 for(const fate of ['death','bounce','deck','phase','grave'] as const) it(`permanently exiles when the extra life ends by ${fate}`,()=>{
  const s=createMatch({playerDeckId:'black_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
  s.players.player.board.fill(null);
  const card=getCardDef(id);
  const events:GameEvent[]=[];
  const minion=placeMinionInSlot(s,'player',card,'one-extra-life',0);
  minion.soulHarvestSpent=true;
  const p=s.players.player;
  expect(p.board[0]?.instanceId).toBe(minion.instanceId);
  if(fate==='death') resolveDeaths(s,events,new Set([minion.instanceId]));
  if(fate==='bounce') bounceCreature(s,minion.instanceId,events);
  if(fate==='deck') resolveEffects(s,'ai',card,'source',{kind:'MINION',instanceId:minion.instanceId},events,0,[{type:'PUT_CREATURE_UNDER_DECK'}]);
  if(fate==='phase') phaseCreature(s,minion.instanceId,events);
  if(fate==='grave') moveCreatureToOwnGraveyard(s,minion,events);
  expect(p.board[0]).toBeNull();
  expect(s.permanentExileCount).toBe(1);
  expect(events).toContainEqual(expect.objectContaining({type:'CREATURE_LEFT_BOARD',destination:'EXILE',instanceId:minion.instanceId}));
  restoreExileTimeline(s,events);
  expect([...p.hand,...p.graveyard,...p.deck,...p.phasedOut.map(x=>x.minion)].some(c=>c.instanceId===minion.instanceId)).toBe(false);
 });
});
