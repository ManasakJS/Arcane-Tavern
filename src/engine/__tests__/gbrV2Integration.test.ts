import { describe, expect, it } from 'vitest';
import { getAllCards, getAllDecks, getCardDef, getCollectibleCards, isGeneralPoolCard } from '../cardRegistry';
import { isCollectionCardVisible, isDeckCardAvailable } from '../deckVisibility';
import { createCardPractice } from '../cardPractice';
import { maxCopiesPerCard } from '../deckRules';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../pveNpcMatches';
import { validateDeckSubmission } from '../../../server/deckValidator';
import retired from '../../data/gbr-v2-retired.json';
import green from '../../data/gbr-v2-green-cards.json';
import blue from '../../data/gbr-v2-blue-cards.json';
import red from '../../data/gbr-v2-red-cards.json';
import plans from '../../data/bot-preset-plans.json';

describe('GBR V2 integrated release', () => {
  it('registers each specified card once, keeps old Red IDs retired, restores only the two approved cards', () => {
    const cards=getAllCards(), byId=new Map(cards.map(c=>[c.id,c]));
    expect(byId.size).toBe(cards.length);
    expect(green).toHaveLength(111); // 110 sheet rows plus existing dependent Hydra token
    expect(blue).toHaveLength(108);
    expect(red).toHaveLength(101);
    expect(red.filter(c=>c.collectible)).toHaveLength(96);
    for(const c of [...green,...blue,...red]){
      const actual=getCardDef(c.id);
      expect(actual.name,c.id).toBe(c.name);
      expect(actual.cost,c.id).toBe(c.cost);
      expect(actual.rarity,c.id).toBe(c.rarity);
      expect(actual.type,c.id).toBe(c.type);
      expect(actual.attack,c.id).toBe(c.attack);
      expect(actual.health,c.id).toBe(c.health);
    }
    const collectible=new Set(getCollectibleCards().map(c=>c.id));
    for(const id of retired){
      const c=getCardDef(id);
      expect(c.retired,id).toBe(true);
      expect(isCollectionCardVisible(c),id).toBe(false);
      expect(isGeneralPoolCard(c),id).toBe(false);
      expect(collectible.has(id),id).toBe(false);
      expect(createCardPractice(id),id).toBeNull();
    }
    for(const id of ['dec13-green-020','dec11-blue-063','dec11-blue-046']){
      const c=getCardDef(id);
      expect(c.retired,id).not.toBe(true);
      expect(c.collectible,id).toBe(false);
      expect(isCollectionCardVisible(c),id).toBe(false);
      expect(isDeckCardAvailable(c),id).toBe(false);
    }
    for(const id of ['ex-blue-006','aqua_shifter'])expect(getCardDef(id).retired,id).not.toBe(true);
    for(const id of ['ex-multi-004'])expect(getCardDef(id).retired,id).not.toBe(true);
  });
  it('all 76 preset and 70 PvE rosters are legal; bot keys present; all PvE stages install', () => {
    const decks=getAllDecks();
    expect(decks).toHaveLength(76);expect(PVE_NPC_MATCHES).toHaveLength(70);
    for(const d of [...decks,...PVE_NPC_MATCHES]){
      expect(d.cardIds,d.id).toHaveLength(40);
      const counts=new Map<string,number>();
      for(const id of d.cardIds){
        expect(isDeckCardAvailable(getCardDef(id)),d.id+':'+id).toBe(true);
        counts.set(id,(counts.get(id)??0)+1);
      }
      for(const [id,n] of counts)expect(n,d.id+':'+id).toBeLessThanOrEqual(maxCopiesPerCard(getCardDef(id).rarity));
    }
    for(const d of decks){
      const plan=(plans as Record<string,{keyCards:string[]}>)[d.id];
      expect(plan.keyCards.every(id=>d.cardIds.includes(id)),d.id).toBe(true);
      expect(validateDeckSubmission({deckId:d.id}).cardIds,d.id).toHaveLength(40);
    }
    const player=decks[0]!;
    for(const npc of PVE_NPC_MATCHES){
      expect(npc.keyCards.every(id=>npc.cardIds.includes(id)),npc.id).toBe(true);
      const m=createPveNpcMatch(npc.id,{playerDeckId:player.id,playerDeckCardIds:player.cardIds,playerColors:player.colors,seed:2026});
      expect(m?.state.players.ai.hero.maxHp,npc.id).toBe(npc.hp);
      expect(m?.state.pveNpcStage,npc.id).toBe(npc.stage);
      for(const m2 of m!.state.players.ai.board)if(m2){
        if(npc.id==='red-07'&&m2.cardId==='red-rework-phoenix-egg'){
          expect(isDeckCardAvailable(getCardDef(m2.cardId))).toBe(false);
          expect(isDeckCardAvailable(getCardDef('red-rework-phoenix'))).toBe(false);
        }else expect(getCardDef(m2.cardId).retired,npc.id+':'+m2.cardId).not.toBe(true);
      }
    }
  });
});
