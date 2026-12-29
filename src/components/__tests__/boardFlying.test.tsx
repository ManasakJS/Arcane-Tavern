import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyStatuses, type Keyword, type MinionInstance } from '@/engine';
import { BoardFlightAura } from '../BoardFlightAura';
import { BoardMinionToken } from '../BoardMinionToken';
import { CardView } from '../CardView';

const minion: MinionInstance = {
  instanceId: 'flying-test', cardId: 'dawn_squire', ownerId: 'player', slotIndex: 0,
  attack: 2, health: 3, maxHealth: 3, baseAttack: 2, baseHealth: 3, armor: 0,
  keywords: ['FLYING'], tempKeywords: [], tempAttackBonus: 0, tempHealthBonus: 0,
  statuses: createEmptyStatuses(), tapped: false, summoningSickness: false, activatedUsedThisTurn: false,
};

describe('Flying board visuals', () => {
  it.each([false, true])('follows effective Flying without intercepting actions (3D=%s)', (render3DOverlay) => {
    const click = vi.fn();
    const token = (effectiveKeywords: Keyword[]) => <BoardMinionToken
      minion={minion} isPlayerMinion isAttackable isTargetable={false} isAttacking={false}
      isTakingDamage={false} isBuffed={false} render3DOverlay={render3DOverlay}
      floatingIndicators={[]} onClick={click} effectiveKeywords={effectiveKeywords} />;
    const { container, rerender } = render(token([]));
    expect(container.querySelector('[data-flight-aura]')).toBeNull();
    rerender(token(['FLYING']));
    const aura = container.querySelector('[data-flight-aura]');
    expect(aura?.getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Flying/ }));
    expect(click).toHaveBeenCalledTimes(1);
    rerender(token(['REACH']));
    expect(container.querySelector('[data-flight-aura]')).toBeNull();
  });

  it('uses independent wind and feather particles, with one feather in low FX', () => {
    const { container, rerender } = render(<BoardFlightAura quiet={false} />);
    expect(container.querySelectorAll('[data-flight-feather]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-flight-ribbon]')).toHaveLength(4);
    rerender(<BoardFlightAura quiet />);
    expect(container.querySelectorAll('[data-flight-feather]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-flight-ribbon]')).toHaveLength(2);
  });

  it('does not apply the board aura to a normal card preview', () => {
    const { container } = render(<CardView cardId="inferno_hellkite" />);
    expect(container.querySelector('[data-flight-aura]')).toBeNull();
  });
});
