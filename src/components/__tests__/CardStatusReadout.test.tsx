import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getCardDef, createEmptyStatuses, createMatch } from '@/engine';
import type { MinionInstance } from '@/engine/types';
import { createW7State } from '@/engine/w7Mechanics';
import { placeMinionInSlot } from '@/engine/effects';
import { useGameStore } from '@/store/useGameStore';
import { BoardMinionToken } from '../CardView';
import { MobileCardSheet } from '../MobileCardSheet';
import { BattlefieldCardPreview } from '../BattlefieldCardPreview';
import { CardStatusReadout, CompactNewStatusBadges } from '../CardStatusReadout';

afterEach(cleanup);

const card = getCardDef('w7-white-040');
const minion: MinionInstance = {
  cardId: card.id, instanceId: 'test', ownerId: 'player', slotIndex: 0,
  attack: 5, health: 6, maxHealth: 6, baseAttack: 5, baseHealth: 6, activatedUsedThisTurn: false,
  statuses: { ...createEmptyStatuses(), poison: 2, bleeding: 3, laceration: 1, burn: 2, wet: 2, freeze: 1, sleep: 1, vulnerable: 2, weakened: 1, bloodMark: 3, spore: 2 },
  armor: 4, w7Sin: 2, w7Oath: {kind: 'OWNER_ATTACK', reward: 12, dueTurn: 5},
  w7DamageWard: 5, w7PreventDamage: 2, w7Burden: {protectorId:'other',remaining: 3},
  w7LastMomentHeal: 4, tapped: true, summoningSickness: true,
  keywords: [], tempKeywords: [], tempAttackBonus: 0, tempHealthBonus: 0,
};

describe('shared live card status readout', () => {
  it('shows escalating Necropolis resource cost without assuming a fixed stack',()=>{
    const necropolis=getCardDef('black-v2-125');
    const field={instanceId:'necropolis',cardId:necropolis.id,ownerId:'player' as const,biome:necropolis.fieldBiome!,tapped:false,activatedUsedThisTurn:false,activatedUseCount:2};
    const view=render(<CardStatusReadout card={necropolis} field={field}/>);
    expect(screen.getByText('Corpses 8')).toBeTruthy();
    view.rerender(<CardStatusReadout card={necropolis} field={{...field,activatedUseCount:7}}/>);
    expect(screen.getByText('Corpses 10')).toBeTruthy();
  });
  it('shows all real stack counts and a separate bottom panel in the battlefield preview', () => {
    render(<BattlefieldCardPreview card={card} minion={minion} w7={{...createW7State(),faith:6,ring:4}} />);
    const region = within(screen.getByRole('region',{name:'สถานะปัจจุบัน'}));
    for(const label of ['Poison 2T','Bleeding 3','Laceration 1','Burn 2','Wet 2','Freeze 1','Sleep 1','Vulnerable 2','Weakened 1','Blood Mark 3','Spore 2','Sin 2/3','Damage Ward 5','Prevention 2','Burden 3','Last Moment 4','Faith 6/10','Ring 4/7','Armor 4']) {
      expect(region.getByText(label)).toBeTruthy();
    }
    expect(region.getByText('Oath')).toBeTruthy();
    expect(region.getByText('Tapped')).toBeTruthy();
    expect(region.getByText('Summoning Sickness')).toBeTruthy();
  });
  it('shows the new stacks directly on the compact battlefield card, without fabricating stacks for Oath', ()=>{
    render(<CompactNewStatusBadges card={card} minion={minion} />);
    expect(screen.getByText('Sin 2/3')).toBeTruthy();
    expect(screen.getByText('Spore 2')).toBeTruthy();
    expect(screen.getByText('Blood Mark 3')).toBeTruthy();
    expect(screen.getByText('Oath')).toBeTruthy();
    expect(screen.getByText('Damage Ward 5')).toBeTruthy();
  });
  it.each([false,true])('shows and refreshes stacks on the actual battlefield card (3D=%s)',(render3DOverlay)=>{
    const state=createMatch({playerDeckId:'white_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:15}).state;
    const creature=placeMinionInSlot(state,'player',card,'live',0);
    const show=(m:MinionInstance)=><BoardMinionToken minion={m} isPlayerMinion isAttackable={false} isTargetable={false}
      isAttacking={false} isTakingDamage={false} isBuffed={false} floatingIndicators={[]} gameState={state}
      render3DOverlay={render3DOverlay} onClick={()=>{}}/>;
    const view=render(show({...creature,w7Sin:1,statuses:{...creature.statuses,spore:2}}));
    expect(screen.getByText('Sin 1/3')).toBeTruthy();
    expect(screen.getByText('Spore 2')).toBeTruthy();
    view.rerender(show({...creature,w7Sin:3,statuses:{...creature.statuses,spore:0}}));
    expect(screen.getByText('Sin 3/3')).toBeTruthy();
    expect(screen.queryByText('Spore 2')).toBeNull();
  });
  it('shows the same complete live readout in the tap-to-inspect mobile sheet',()=>{
    const previous=useGameStore.getState();
    const state=createMatch({playerDeckId:'white_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:16}).state;
    const creature=placeMinionInSlot(state,'ai',card,'inspect',3);
    creature.w7Sin=3;creature.statuses.spore=2;creature.statuses.vulnerable=1;creature.statuses.weakened=2;
    state.players.ai.w7={...createW7State(),faith:4,ring:5};
    useGameStore.setState({gameState:state,displayState:state,inspectedCard:{source:'BOARD',ownerId:'ai',cardId:card.id,instanceId:'inspect'}});
    const view=render(<MobileCardSheet/>);
    try {
      const region=within(screen.getByRole('region',{name:'สถานะปัจจุบัน'}));
      for(const label of ['Sin 3/3','Spore 2','Vulnerable 1','Weakened 2','Faith 4/10','Ring 5/7'])expect(region.getByText(label)).toBeTruthy();
    } finally {view.unmount();useGameStore.setState(previous);}
  });
  it('shows real card-instance progress, but no unrelated W7 counter or inactive status',()=>{
    const other = {...card,id:'test-non-w7',infectionThreshold:4};
    render(<CardStatusReadout card={other} hand={{cardId:other.id,instanceId:'hand',infection:2}} w7={createW7State()}/>);
    expect(screen.getByText('Infection 2/4')).toBeTruthy();
    expect(screen.queryByText(/Faith|Ring|Sin|Spore/)).toBeNull();
  });
  it('represents a permanent freeze correctly even without numeric freeze stacks',()=>{
    render(<CardStatusReadout card={card} minion={{...minion,statuses:{...createEmptyStatuses(),innateFreeze:true}}}/>);
    expect(screen.getByText('Freeze ∞')).toBeTruthy();
    expect(screen.queryByText('Poison 2T')).toBeNull();
  });
});
