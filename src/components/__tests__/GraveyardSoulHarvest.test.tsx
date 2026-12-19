import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createCardPractice } from '@/engine/cardPractice';
import { dispatchAction } from '@/engine/reducer';
import { GraveyardModal } from '../GraveyardModal';

describe('Soul Harvest in graveyard',()=>{
  it.each(['core-refresh-blk-020','core-refresh-blk-077'])('uses the real eligible grave card %s and displays full-frame artwork',(id)=>{
    const state=createCardPractice(id,42)!;
    const action=vi.fn((instanceId:string)=>dispatchAction(state,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId}));
    render(<GraveyardModal playerId="player" gameState={state} onClose={()=>{}} onSoulHarvest={action}/>);
    const modal=screen.getByRole('dialog');
    const button=within(modal).getByRole('button',{name:/ร่าย.*จากสุสาน|Cast.*from graveyard/});
    expect(within(modal).getByText('Soul Harvest 2/2')).toBeTruthy();
    expect(modal.querySelector('[data-art-fill="cover-full"] img')?.getAttribute('src')).toContain(id);
    fireEvent.click(button);
    const instance=state.players.player.graveyard.find(entry=>entry.cardId===id)!;
    expect(action).toHaveBeenCalledWith(instance.instanceId);
    const result=action.mock.results[0].value as ReturnType<typeof dispatchAction>;
    expect(result.state.players.player.graveyard.some(entry=>entry.instanceId===instance.instanceId)).toBe(false);
  });
  it('shows progress but cannot spend the card without enough Souls or mana',()=>{
    const id='core-refresh-blk-020';
    const state=createCardPractice(id,42)!;
    const card=state.players.player.graveyard.find(c=>c.cardId===id)!;
    card.soulHarvestSouls=1;
    const action=vi.fn();
    const view=render(<GraveyardModal playerId="player" gameState={state} onClose={()=>{}} onSoulHarvest={action}/>);
    expect(screen.getByText('Soul Harvest 1/2')).toBeTruthy();
    expect((screen.getByRole('button',{name:/ร่าย.*จากสุสาน|Cast.*from graveyard/}) as HTMLButtonElement).disabled).toBe(true);
    card.soulHarvestSouls=2;
    state.players.player.manaPool.BLACK=0;
    view.rerender(<GraveyardModal playerId="player" gameState={state} onClose={()=>{}} onSoulHarvest={action}/>);
    fireEvent.click(screen.getByRole('button',{name:/ร่าย.*จากสุสาน|Cast.*from graveyard/}));
    expect(action).not.toHaveBeenCalled();
  });
});
