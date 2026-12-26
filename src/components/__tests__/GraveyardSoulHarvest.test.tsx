import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createCardPractice } from '@/engine/cardPractice';
import { dispatchAction } from '@/engine/reducer';
import { GraveyardModal } from '../GraveyardModal';
import {MobileCardSheet} from '../MobileCardSheet';
import {useGameStore} from '@/store/useGameStore';

describe('Soul Harvest in graveyard',()=>{
  it.each(['player','ai'] as const)('opens full detail from the %s graveyard without offering cast actions',owner=>{
    const state=createCardPractice('gbr-v2-red-034',52)!;
    const instance={cardId:'gbr-v2-red-126',instanceId:'grave-inspect'};
    state.players[owner].graveyard=[instance];
    const previous=useGameStore.getState();useGameStore.setState({gameState:state,displayState:state,inspectedCard:null});
    const view=render(<><GraveyardModal playerId={owner} gameState={state} onClose={()=>{}}/><MobileCardSheet/></>);
    try{
      fireEvent.click(screen.getByRole('button',{name:/อ่านรายละเอียด|Inspect/}));
      expect(useGameStore.getState().inspectedCard).toEqual({source:'GRAVEYARD',instanceId:'grave-inspect',cardId:instance.cardId,ownerId:owner});
      const detail=screen.getByRole('dialog',{name:/รายละเอียดการ์ด|Card details:/});
      expect(detail.textContent).toMatch(/Afterburn|Inferno/);
      expect(within(detail).queryByRole('button',{name:/^ร่าย|^Cast/})).toBeNull();
    }finally{view.unmount();useGameStore.setState(previous);}
  });

  it.each(['core-refresh-blk-020','core-refresh-blk-077'])('uses the real eligible grave card %s and displays full-frame artwork',(id)=>{
    const state=createCardPractice(id,42)!;
    state.players.player.graveyard=state.players.player.graveyard.filter(c=>c.cardId===id);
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
    state.players.player.graveyard=state.players.player.graveyard.filter(c=>c.cardId===id);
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
