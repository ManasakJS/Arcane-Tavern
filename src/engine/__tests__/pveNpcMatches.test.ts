import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction } from '../reducer';
import { computeAiMulligan, computeNextAiAction } from '../ai';
import { getCardDef } from '../cardRegistry';
import { getPresetBotPlan } from '../botPresetPlans';
import { validateCustomDeck } from '../../storage/customDecks';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../pveNpcMatches';

describe('PvE NPC decks and starting HP', () => {
  it('uses distinct legal 40-card builds for all seven chapters', () => {
    expect(PVE_NPC_MATCHES).toHaveLength(70);
    const decks = new Set<string>();
    for (const npc of PVE_NPC_MATCHES) {
      const result = validateCustomDeck(npc.cardIds, getCardDef);
      expect(result.errors, npc.id).toEqual([]);
      expect(result.colors, npc.id).toEqual(npc.colors);
      expect(getPresetBotPlan('pve-' + npc.id)?.keyCards).toEqual(npc.keyCards);
      expect(npc.keyCards.every(id => npc.cardIds.includes(id)), npc.id).toBe(true);
      decks.add(npc.cardIds.slice().sort().join(','));
    }
    expect(decks.size).toBe(70);
  });
  it('builds all 70 real engine matches and respects chapter HP boundaries', () => {
    for (let index = 0; index < 70; index++) {
      const npc = PVE_NPC_MATCHES[index];
      const result = createPveNpcMatch(npc.id, { playerDeckId: 'white_deck', seed: 24 + index });
      const { state } = result!;
      expect(state.players.player.hero.hp).toBe(40);
      expect(state.players.ai.hero).toMatchObject({ hp: npc.hp, maxHp: npc.hp });
      const contract=npc.cardIds.includes('manor-v2-009');
      expect(Boolean(state.players.ai.manorBloodContract)).toBe(contract);
      expect(state.players.ai.deck.length + state.players.ai.hand.length).toBe(contract?39:40);
      expect(state.aiDifficulty).toBe(npc.difficulty);
      expect(state.pveNpcStage).toBe(npc.stage);
      expect(computeAiMulligan(state).every(id => state.players.ai.hand.some(c => c.instanceId === id))).toBe(true);
      if (index % 10 === 0) expect(npc.hp).toBe(25);
      if (index % 10 === 9) {
        expect(npc.hp).toBe(100);
        expect(getCardDef(npc.keyCards[0]).rarity).toBe('LEGENDARY');
      }
      if (index % 10) expect(npc.hp).toBeGreaterThan(PVE_NPC_MATCHES[index - 1].hp);
    }
    expect(createPveNpcMatch('nonexistent',{playerDeckId:'white_deck'})).toBeNull();
    expect(createMatch({playerDeckId:'white_deck',aiDeckId:'red_deck',aiDifficulty:'hard'}).state.players.ai.hero.hp).toBe(40);
  });
  it('drives two legal opening decisions for every NPC through the real reducer', () => {
    const seed = Array.from({length:100}, (_,i)=>i+1).find((n)=>
      createPveNpcMatch('white-01',{playerDeckId:'white_deck',seed:n})!.state.firstPlayer==='ai');
    expect(seed).toBeDefined();
    for (const npc of PVE_NPC_MATCHES) {
      let state=createPveNpcMatch(npc.id,{playerDeckId:'white_deck',seed})!.state;
      state=dispatchAction(state,{type:'CONFIRM_MULLIGAN',playerId:'player',replaceInstanceIds:[]}).state;
      state=dispatchAction(state,{type:'CONFIRM_MULLIGAN',playerId:'ai',replaceInstanceIds:computeAiMulligan(state)}).state;
      const mana=computeNextAiAction(state);
      expect(mana?.type,npc.id).toBe('PICK_TURN_MANA');
      state=dispatchAction(state,mana!).state;
      const opening=computeNextAiAction(state);
      expect(opening,npc.id).not.toBeNull();
      expect(()=>dispatchAction(state,opening!)).not.toThrow();
    }
  });

});
