import {describe,expect,it} from 'vitest';
import grayRetired from '@/data/dec12-gray-retired.json';
import grayCore from '@/data/dec12-gray-core-cards.json';
import grayAdvanced from '@/data/dec12-gray-advanced-cards.json';
import grayTrain from '@/data/dec12-gray-train-cards.json';
import grayTempo from '@/data/dec12-gray-tempo-cards.json';
import grayChaos from '@/data/dec12-gray-chaos-cards.json';
import grayClockControl from '@/data/dec12-gray-clock-control-cards.json';
import grayDragon from '@/data/dec12-gray-dragon-cards.json';
import grayTimeline from '@/data/dec12-gray-timeline-cards.json';
import grayDragonEyes from '@/data/dec12-gray-dragon-eyes-cards.json';
import grayBride from '@/data/dec12-gray-bride-cards.json';
import { getAllDecks, getCardDef, getCollectibleCards } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { getPresetBotPlan } from '@/engine/botPresetPlans';
import { validateCustomDeck } from '@/storage/customDecks';

describe('Gray expansion release contract',()=>{
  it('retires the 43 named cards without losing stable records for saved decks',()=>{
    const collectible=new Set(getCollectibleCards().map(card=>card.id));
    expect(new Set(grayRetired).size).toBe(43);
    for(const id of grayRetired) {
      expect(getCardDef(id).retired, id).toBe(true);
      expect(collectible.has(id), id).toBe(false);
      expect(createCardPractice(id), id).toBeNull();
    }
  });
  it('registers exact, unique IDs for the complete Gray expansion and uses no generic mana',()=>{
    const cards=[...grayCore,...grayAdvanced,...grayTrain,...grayTempo,...grayChaos,...grayClockControl,...grayDragon,...grayTimeline,...grayDragonEyes,...grayBride] as Array<{id:string}>;
    const ids=new Set(cards.map(card=>card.id));
    expect(ids.size).toBe(cards.length);
    expect([...ids].sort()).toEqual(Array.from({length:59},(_,i)=>`dec12-gray-${String(i+1).padStart(3,'0')}`));
    for(const id of ids) {
      const card=getCardDef(id);
      expect(card.colors,id).toEqual(id==='dec12-gray-012'?['WHITE']:['GRAY']);
      if(id==='dec12-gray-012')expect(card.collectible).toBe(false);
      expect(card.manaCost.generic,id).toBe(0);
      expect(card.manaCost.colored.GRAY??0,id).toBe(card.cost);
    }
  });
  it('keeps all presets legal, without retired cards, with bot plans for mono and mixed Gray',()=>{
    const decks=getAllDecks();
    expect(decks.some(d=>d.colors.length===1&&d.colors[0]==='GRAY'&&d.cardIds.some(id=>id.startsWith('dec12-gray-')))).toBe(true);
    expect(decks.some(d=>d.colors.length>=2&&d.colors.includes('GRAY')&&d.cardIds.some(id=>id.startsWith('dec12-gray-')))).toBe(true);
    for(const deck of decks){
      expect(deck.cardIds,deck.id).toHaveLength(40);
      expect(deck.cardIds.some(id=>grayRetired.includes(id)),deck.id).toBe(false);
      expect(validateCustomDeck(deck.cardIds,getCardDef).valid,deck.id).toBe(true);
      if(deck.colors.includes('GRAY')) expect(getPresetBotPlan(deck.id),deck.id).toBeTruthy();
    }
  });
});
