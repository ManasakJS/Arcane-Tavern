import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { LocaleProvider, localeKey, cardText } from '@/i18n/Locale';
import { getCardDef } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { DeckBuilderModal } from '../DeckBuilderModal';
import { GraveyardResourceBar } from '../GraveyardResourceBar';

afterEach(()=>localStorage.removeItem(localeKey));
describe('Manor V2 real web UI smoke',()=>{
  it.each(['collection','deck'] as const)('shows campaign cards and excludes retired cards in %s',mode=>{
    localStorage.setItem(localeKey,'en');
    const view=render(<LocaleProvider><DeckBuilderModal open mode={mode} onClose={()=>{}}/></LocaleProvider>);
    const search=screen.getByRole('textbox',{name:'Search cards'});
    const campaign=cardText('en',getCardDef('manor-v2-035')).name;
    const retired=cardText('en',getCardDef('dec13-purple-030')).name;
    fireEvent.change(search,{target:{value:campaign}});
    expect(screen.getByRole('button',{name:'View details for '+campaign})).toBeTruthy();
    const set=screen.getByRole('group',{name:'Filter by card set'});
    fireEvent.click(within(set).getByRole('button',{name:'Standard'}));
    expect(screen.queryByRole('button',{name:'View details for '+campaign})).toBeNull();
    fireEvent.click(within(set).getByRole('button',{name:'Campaign'}));
    expect(screen.getByRole('button',{name:'View details for '+campaign})).toBeTruthy();
    fireEvent.click(within(set).getByRole('button',{name:'All Sets'}));
    fireEvent.change(search,{target:{value:retired}});
    expect(screen.queryByRole('button',{name:'View details for '+retired})).toBeNull();
    view.unmount();
  });
  it('displays Blood resource, actual stack count, correct cost and per-turn limit',()=>{
    localStorage.setItem(localeKey,'en');
    const state=createCardPractice('ccr-black-042',71)!;
    state.players.player.manorBloodContract=true;
    state.players.player.resources.BLACK=4;
    const view=render(<LocaleProvider><GraveyardResourceBar gameState={state} isHumanPriority/></LocaleProvider>);
    const button=screen.getByRole('button',{name:/Blood\. Available: 4\. Cost: 2\. Uses left: 2\/2/});
    expect(button.getAttribute('data-resource-color')).toBe('BLACK');
    expect((button as HTMLButtonElement).disabled).toBe(false);
    state.players.player.resourceUsesThisTurn.BLACK=2;
    view.rerender(<LocaleProvider><GraveyardResourceBar gameState={state} isHumanPriority/></LocaleProvider>);
    expect((screen.getByRole('button',{name:/Blood\. Available: 4\. Cost: 2\. Uses left: 0\/2/}) as HTMLButtonElement).disabled).toBe(true);
  });
});
