import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { createMatch, getCardDef } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import { storeWhiteHealing } from '@/engine/whiteTime';
import type { MinionInstance } from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import { BoardMinionToken } from '../BoardMinionToken';
import { BattlefieldCardPreview } from '../BattlefieldCardPreview';
import { MobileCardSheet } from '../MobileCardSheet';

const id = 'dec11-white-044';
const testState = () => createMatch({ playerDeckId: 'white_deck', aiDeckId: 'green_deck', aiDifficulty: 'normal', seed: 10 }).state;
const label = (n: number) => `พลังรักษาที่กักเก็บ ${n}/60`;

afterEach(cleanup);

it.each([false, true])('shows the live reserve only for a Dome in play (3D=%s)', (render3DOverlay) => {
  const state = testState();
  const minion = placeMinionInSlot(state, 'ai', getCardDef(id), 'dome', 3);
  const token = (creature: MinionInstance) => <BoardMinionToken minion={creature} isPlayerMinion={false}
    isAttackable={false} isTargetable={false} isAttacking={false} isTakingDamage={false} isBuffed={false}
    floatingIndicators={[]} render3DOverlay={render3DOverlay} fitMobileSlot={!render3DOverlay} onClick={() => {}}/>;
  const view = render(token(minion));
  expect(screen.getByTitle(label(0)).textContent).toContain('0/60');
  storeWhiteHealing(state, 9);
  view.rerender(token({ ...minion }));
  expect(screen.getByTitle(label(4)).textContent).toContain('4/60');
  storeWhiteHealing(state, 140);
  view.rerender(token({ ...minion }));
  expect(screen.getByTitle(label(60)).textContent).toContain('60/60');
  view.rerender(token({ ...minion, cardId: 'dawn_squire' }));
  expect(screen.queryByTitle(label(60))).toBeNull();
});

it('shows only the board instance’s value in the desktop detail preview', () => {
  const card = getCardDef(id);
  const view = render(<BattlefieldCardPreview card={card} />);
  expect(screen.queryByTitle(label(0))).toBeNull();
  view.rerender(<BattlefieldCardPreview card={card} whiteDomeCharges={0} />);
  expect(screen.getByTitle(label(0)).textContent).toContain('0/60');
  view.rerender(<BattlefieldCardPreview card={card} whiteDomeCharges={16} />);
  expect(screen.getByTitle(label(16)).textContent).toContain('16/60');
});

it('shows the reserve when inspecting the Dome on mobile', () => {
  const previous = useGameStore.getState();
  const state = testState();
  placeMinionInSlot(state, 'player', getCardDef(id), 'dome', 0);
  storeWhiteHealing(state, 18);
  useGameStore.setState({
    gameState: state, displayState: state,
    inspectedCard: { cardId: id, ownerId: 'player', source: 'BOARD', instanceId: 'dome' },
  });
  const entry = render(<MobileCardSheet />);
  try {
    expect(screen.getByTitle(label(9)).textContent).toContain('9/60');
  } finally {
    entry.unmount();
    useGameStore.setState(previous);
  }
});

it.each(['player', 'ai'] as const)('marks Raquel-affected units on the board for %s', (side) => {
  const state=testState();
  const minion=placeMinionInSlot(state,side,getCardDef('dawn_squire'),'locked-unit',3);
  const token=(render3DOverlay:boolean)=><BoardMinionToken minion={minion} isPlayerMinion={side==='player'}
    isAttackable={false} isTargetable={false} isAttacking={false} isTakingDamage={false} isBuffed={false}
    floatingIndicators={[]} render3DOverlay={render3DOverlay} onClick={()=>{}}/>;
  const view=render(token(false));
  const label='ราเควล: เพิ่ม ATK หรือ Max HP ไม่ได้';
  expect(screen.queryByTitle(label)).toBeNull();
  minion.edenStatsLocked=true;
  view.rerender(token(false));
  expect(screen.getByTitle(label)).toBeTruthy();
  view.rerender(token(true));
  expect(screen.getByTitle(label)).toBeTruthy();
});
