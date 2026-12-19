import { describe, expect, it, vi } from 'vitest';
import { findCardDef, getCardDef } from '../cardRegistry';
import { addCardToGraveyard, moveCreatureToOwnGraveyard, placeMinionInSlot, resolveDeaths } from '../effects';
import { createMatch } from '../reducer';
import type { GameEvent } from '../events';
import { getSoulHarvestProgress, soulHarvestThreshold } from '../soulHarvest';

const harvest = 'cinder_raider';
const fodder = 'fire_elemental';
vi.mock('../cardRegistry', async importOriginal => {
  const actual = await importOriginal<typeof import('../cardRegistry')>();
  const asHarvestFixture = (id: string) => {
    const def = actual.findCardDef(id);
    return def && id === 'cinder_raider' ? {...def, soulHarvestThreshold:2} : def;
  };
  return {...actual, findCardDef:asHarvestFixture, findCardDefView:asHarvestFixture};
});
function setup() {
  const s = createMatch({ playerDeckId:'black_deck', aiDeckId:'blue_deck', aiDifficulty:'normal', seed:42 }).state;
  s.players.player.board.fill(null);
  s.players.ai.board.fill(null);
  s.players.player.graveyard = [];
  s.players.ai.graveyard = [];
  const events: GameEvent[] = [];
  return { s, events, p:s.players.player, q:s.players.ai };
}
describe('Soul Harvest casualty accrual', () => {
  it('counts actual later friendly deaths and caps progress per copy', () => {
    const {s, p, events} = setup();
    placeMinionInSlot(s,'player',getCardDef(harvest),'first',0);
    resolveDeaths(s,events,new Set(['first']));
    expect(p.graveyard[0].soulHarvestSouls).toBeUndefined();
    for (let i=0;i<3;i++) {
      placeMinionInSlot(s,'player',getCardDef(fodder),'ally'+i,0);
      resolveDeaths(s,events,new Set(['ally'+i]));
      if (i===0) addCardToGraveyard(s,'player',{instanceId:'second',cardId:harvest},events,false);
    }
    expect(getSoulHarvestProgress(p.graveyard[0], soulHarvestThreshold(findCardDef))).toEqual({souls:2,required:2,ready:true});
    expect(p.graveyard.find(c=>c.instanceId==='second')?.soulHarvestSouls).toBe(2);
  });

  it('does not count opponent deaths, discard, or nonlethal movement into grave', () => {
    const {s, p, events} = setup();
    addCardToGraveyard(s,'player',{instanceId:'waiting',cardId:harvest},events,false);
    addCardToGraveyard(s,'player',{instanceId:'discarded',cardId:fodder},events,false);
    placeMinionInSlot(s,'ai',getCardDef(fodder),'enemy',0);
    resolveDeaths(s,events,new Set(['enemy']));
    const ally = placeMinionInSlot(s,'player',getCardDef(fodder),'moved',0);
    moveCreatureToOwnGraveyard(s,ally,events);
    expect(p.graveyard[0].soulHarvestSouls).toBeUndefined();
  });

  it('does not credit cards arriving in the same simultaneous death batch', () => {
    const {s, p, events} = setup();
    addCardToGraveyard(s,'player',{instanceId:'waiting',cardId:harvest},events,false);
    placeMinionInSlot(s,'player',getCardDef(harvest),'both1',0);
    placeMinionInSlot(s,'player',getCardDef(fodder),'both2',1);
    resolveDeaths(s,events,new Set(['both1','both2']));
    expect(p.graveyard[0].soulHarvestSouls).toBe(2);
    expect(p.graveyard.find(c=>c.instanceId==='both1')?.soulHarvestSouls).toBeUndefined();
  });

  it('counts only actual graveyard arrivals, excluding direct exile and stolen cards as recipients', () => {
    const {s,p,q,events}=setup();
    addCardToGraveyard(s,'player',{instanceId:'waiting',cardId:harvest},events,false);
    addCardToGraveyard(s,'ai',{instanceId:'stolen',cardId:harvest},events,false,'player');
    const exiled=placeMinionInSlot(s,'player',getCardDef(fodder),'exiled',0);
    exiled.royalExile=true;
    resolveDeaths(s,events,new Set(['exiled']));
    expect(p.graveyard[0].soulHarvestSouls).toBeUndefined();
    q.graveyardFogActive=true;
    placeMinionInSlot(s,'player',getCardDef(fodder),'redirected',0);
    resolveDeaths(s,events,new Set(['redirected']));
    expect(q.graveyard.some(c=>c.instanceId==='redirected')).toBe(true);
    expect(p.graveyard[0].soulHarvestSouls).toBe(1);
    expect(p.graveyard[1].soulHarvestSouls).toBeUndefined();
  });
});
