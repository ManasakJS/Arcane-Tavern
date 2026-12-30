import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';
import {CardView} from '../CardView';
import {LocaleProvider, cardText, localeKey} from '@/i18n/Locale';
import {createMatch, getCardDef} from '@/engine';
import {midasId} from '@/engine/midas';
import {placeMinionInSlot,resolveDeaths} from '@/engine/effects';

afterEach(() => {cleanup(); localStorage.removeItem(localeKey);});

function playLetterGrants(count: number) {
  const state=createMatch({playerDeckId:'yellow_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:29}).state;
  state.phase='PLAYING';
  state.activePlayer='player';
  state.turnStep='MAIN_1';
  state.players.player.board.fill(null);
  state.players.player.hand=[];
  state.players.player.manaPool.YELLOW=40;
  const hands=[];
  for(let i=0;i<count;i++){
    const treasurer=placeMinionInSlot(state,'player',getCardDef('midas-campaign-006'),'letter-source-'+i,0);
    resolveDeaths(state,[],new Set([treasurer.instanceId]));
    hands.push(state.players.player.hand.filter(c=>[28,29,30,31].some(n=>c.cardId===midasId(n))).map(c=>({...c})));
  }
  return hands;
}

describe('Midas Letter Combo',()=>{
  it('appends exactly one distinct insult per gift, caps at four and opens a second pile',()=>{
    const hands=playLetterGrants(5);
    expect(hands.map(hand=>hand.map(c=>c.cardId))).toEqual([[28],[29],[30],[31],[31,28]].map(hand=>hand.map(midasId)));
    const messages=hands.slice(0,4).map(([card])=>getCardDef(card.cardId).description.split('\n'));
    messages.forEach((lines,i)=>{
      expect(lines).toHaveLength(i+1);
      expect(new Set(lines).size).toBe(i+1);
      expect(lines[0]).toBe("You're nothing but a walking pile of shit.");
      if(i) expect(lines.slice(0,-1)).toEqual(messages[i-1]);
      expect(lines.join(' ')).not.toMatch(/จดหมาย|รวมเป็น|Stack|Combo/i);
      const definition=getCardDef(hands[i][0].cardId);
      expect(definition.keywords).toEqual(['COMBO']);
      expect(definition.rarity).toBe('LEGENDARY');
      expect(cardText('en',definition).description).toBe(cardText('th',definition).description);
    });
  });

  it.each([['th','คอมโบ',/4 สแต็ก/],['en','Combo',/4 stacks/]] as const)(
    'shows the separate localized tag and all four lines in the %s generated card', (locale,label,help)=>{
      localStorage.setItem(localeKey,locale);
      const definition=getCardDef(midasId(31));
      const {container}=render(<LocaleProvider><CardView card={definition} size="lg" paintedFrame /></LocaleProvider>);
      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByText(label).getAttribute('title')).toMatch(help);
      expect(container.querySelector('.rarity-description')?.textContent?.split('\n')).toEqual(definition.description.split('\n'));
    });
});
