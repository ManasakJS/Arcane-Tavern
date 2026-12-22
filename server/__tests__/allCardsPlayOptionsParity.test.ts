import { describe, expect, it } from 'vitest';
import { getAllCards, getCardDef } from '../../src/engine/cardRegistry';
import { createCardPractice } from '../../src/engine/cardPractice';
import { placeMinionInSlot } from '../../src/engine/effects';
import { FROST_AVATAR_RITUAL } from '../../src/engine/frostWave';
import { LEVIATHAN_ID } from '../../src/engine/glojoConfirmed';
import { MANA_COLOR_ORDER } from '../../src/engine/mana';
import { getFreeBoardSlots } from '../../src/engine/positioning';
import { computeProjectedPlayOptions } from '../playOptions';

describe('Server computeProjectedPlayOptions Parity Across Special Mechanics', () => {
  it('exposes frostAvatarOptions for dec13-frost-016', () => {
    const s = createCardPractice(FROST_AVATAR_RITUAL, 101)!;
    s.players.player.maxManaPool.BLUE = 12;
    s.players.player.manaPool.BLUE = 12;
    s.players.player.resources.BLUE = 4;

    const opts = computeProjectedPlayOptions(s, 'player');
    const item = opts.playableHand.find((x) => x.instanceId === s.players.player.hand[0].instanceId)!;
    expect(item.valid).toBe(true);
    expect(item.hasX).toBe(true);
    expect(item.frostAvatarOptions).toBeDefined();
    expect(item.frostAvatarOptions!.length).toBeGreaterThan(0);
    expect(item.frostAvatarOptions).toContain(1);
    expect(item.frostAvatarOptions).toContain(10); // 2 avatars * 4 drops
  });

  it('exposes moveTargetSlots and isFrostSwap for every MOVE_CREATURE_ADJACENT card', () => {
    const moveCards = getAllCards().filter(
      (c) => !c.retired && c.effects.some((e) => e.type === 'MOVE_CREATURE_ADJACENT'),
    );
    expect(moveCards.map(card=>card.id)).toContain('ccr-blue-098');

    for (const card of moveCards) {
      const s = createCardPractice(card.id, 202)!;
      for (const c of MANA_COLOR_ORDER) {
        s.players.player.maxManaPool[c] = 20;
        s.players.player.manaPool[c] = 20;
      }
      const opts = computeProjectedPlayOptions(s, 'player');
      const hand = s.players.player.hand.find((h) => h.cardId === card.id)!;
      const item = opts.playableHand.find((x) => x.instanceId === hand.instanceId)!;
      expect(item.valid, card.id).toBe(true);
      expect(item.requiresTarget, card.id).toBe(true);
      expect(item.moveTargetSlots, card.id).toBeDefined();
      expect(Object.keys(item.moveTargetSlots!).length, card.id).toBeGreaterThan(0);
      if (card.id === 'dec13-frost-015') {
        expect(item.isFrostSwap).toBe(true);
      }
    }
  });

  it('projects free Water/Frost Dancer Tap abilities after GBR rework', () => {
    for (const id of ['dec11-blue-047', 'dec13-frost-014']) {
      const s = createCardPractice(id, 303)!;
      s.players.player.maxManaPool.BLUE = 6;
      s.players.player.manaPool.BLUE = 0; // Dancers now Tap for free.
      const slot = getFreeBoardSlots(s.players.player)[0]!;
      const m = placeMinionInSlot(s, 'player', getCardDef(id), `m_${id}`, slot);
      m.summoningSickness = false;

      const opts = computeProjectedPlayOptions(s, 'player');
      const ab = opts.playableAbilities.find((a) => a.instanceId === m.instanceId)!;
      expect(ab, id).toBeDefined();
      expect(ab.valid, id).toBe(true);
      expect(ab.paymentOptions, id).toBeUndefined();
    }
  });

  it('exposes leviathanOptions for dec11-blue-038 and aureliaOptions/aureliaValidMasks for dec11-white-051', () => {
    const s = createCardPractice(LEVIATHAN_ID, 404)!;
    for (const c of MANA_COLOR_ORDER) {
      s.players.player.maxManaPool[c] = 30;
      s.players.player.manaPool[c] = 30;
    }
    const lev = placeMinionInSlot(s, 'player', getCardDef(LEVIATHAN_ID), 'lev_1', 2);
    lev.summoningSickness = false;
    const aur = placeMinionInSlot(s, 'player', getCardDef('dec11-white-051'), 'aur_1', 3);
    aur.summoningSickness = false;

    const opts = computeProjectedPlayOptions(s, 'player');
    const levAb = opts.playableAbilities.find((a) => a.instanceId === lev.instanceId)!;
    expect(levAb.valid).toBe(true);
    expect(levAb.leviathanOptions?.map((o) => o.bit)).toEqual([1, 2, 4, 8]);

    const aurAb = opts.playableAbilities.find((a) => a.instanceId === aur.instanceId)!;
    expect(aurAb.valid).toBe(true);
    expect(aurAb.aureliaOptions?.length).toBe(3);
    expect(aurAb.aureliaValidMasks).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('projects flexible X, unavailable Overheat, and optional multi-target parity', () => {
    const s = createCardPractice('dec11-blue-037', 505)!;
    s.players.player.manaPool.BLUE = 9;
    s.players.player.maxManaPool.BLUE = 9;

    const opts1 = computeProjectedPlayOptions(s, 'player');
    const item1 = opts1.playableHand[0]!;
    expect(item1.xMustUseAll).toBeFalsy();
    expect(item1.minX).toBe(1);
    expect(item1.maxX).toBe(9);

    // Overheat omitted when neither HP nor Flame is affordable
    const sOver = createCardPractice('gbr-v2-red-054', 506)!;
    sOver.players.player.hero.hp = 8; // <= Overheat 8
    sOver.players.player.resources.RED = 7; // < Overheat 8
    const optsOver = computeProjectedPlayOptions(sOver, 'player');
    expect(optsOver.playableHand[0]?.emberOverheatCost).toBeUndefined();

    const sHpOnly = createCardPractice('gbr-v2-red-073', 508)!;
    const hpOnlyCost = getCardDef('gbr-v2-red-073').emberOverheat!;
    sHpOnly.players.player.hero.hp=hpOnlyCost;
    sHpOnly.players.player.resources.RED=50;
    expect(computeProjectedPlayOptions(sHpOnly,'player').playableHand[0]?.emberOverheatCost).toBeUndefined();
    sHpOnly.players.player.hero.hp=hpOnlyCost+1;
    expect(computeProjectedPlayOptions(sHpOnly,'player').playableHand[0]?.emberOverheatCanPayHp).toBe(true);
    expect(computeProjectedPlayOptions(sHpOnly,'player').playableHand[0]?.emberOverheatCanPayFlame).toBe(false);
    sHpOnly.players.player.hand[0]!.soulHarvestSpent=true;
    expect(computeProjectedPlayOptions(sHpOnly,'player').playableHand[0]?.emberOverheatCost).toBeUndefined();

    // Active Yellow creature keeps freeSlots + multiTargetGroups + allowEmpty.
    const sVal = createCardPractice('ccr-yellow-057', 507)!;
    const optsVal = computeProjectedPlayOptions(sVal, 'player');
    const valItem = optsVal.playableHand.find((x) => x.instanceId === sVal.players.player.hand[0].instanceId)!;
    expect(valItem.valid).toBe(true);
    expect(valItem.freeSlots.length).toBeGreaterThan(0);
    expect(valItem.multiTargetAllowEmpty).toBe(true);
    expect(valItem.multiTargetGroups!.length).toBeGreaterThan(0);

    // When player board is empty, optional selection still allows empty.
    sVal.players.player.board.fill(null);
    const optsValEmpty = computeProjectedPlayOptions(sVal, 'player');
    const valEmptyItem = optsValEmpty.playableHand.find((x) => x.instanceId === sVal.players.player.hand[0].instanceId)!;
    expect(valEmptyItem.multiTargetGroups?.some((g) => g.length === 0)).toBe(true);
  });
});
