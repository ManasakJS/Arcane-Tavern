import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createEmptyStatuses, type MinionInstance } from '@/engine';
import { BoardMinionToken } from '../BoardMinionToken';
import { CardView } from '../CardView';

afterEach(cleanup);

const minion: MinionInstance = {
  instanceId: 'stat-test', cardId: 'dawn_squire', ownerId: 'player', slotIndex: 0,
  attack: 7, health: 2, maxHealth: 4, baseAttack: 7, baseHealth: 4, armor: 3,
  keywords: [], tempKeywords: [], tempAttackBonus: 0, tempHealthBonus: 0,
  statuses: createEmptyStatuses(), tapped: true, summoningSickness: false, activatedUsedThisTurn: false,
};

describe('creature stat ink', () => {
  it.each([false, true])('retains live values on the card and keeps armor separate (painted=%s)', (paintedFrame) => {
    render(<CardView cardId="dawn_squire" size="lg" paintedFrame={paintedFrame}
      attackOverride={7} healthOverride={2} maxHealthOverride={4} armorOverride={3}/>);
    for (const [label, value] of [['ATK', 7], ['HP', 2], ['Armor', 3]] as const) {
      const stat = screen.getByTitle(`${label} ${value}`);
      expect(stat.textContent).toBe(String(value));
      expect(stat.querySelector('svg')).not.toBeNull();
      expect(stat.classList.contains('creature-stat-ink')).toBe(label === 'Armor');
      if (label !== 'Armor') expect(stat.classList.contains('rarity-stat')).toBe(true);
      expect(stat.className).not.toMatch(/bg-|shadow|border/);
    }
  });

  it.each([false, true])('uses outlined live numbers without a chip and announces fatigue (3D=%s)', (render3DOverlay) => {
    render(<BoardMinionToken minion={minion} isPlayerMinion isAttackable={false} isTargetable={false}
      isAttacking={false} isTakingDamage={false} isBuffed={false} floatingIndicators={[]}
      render3DOverlay={render3DOverlay} onClick={() => {}}/>);
    const button = screen.getByRole('button', { name: /เหนื่อยล้า/ });
    const stats = screen.getByTitle('ATK 7 / HP 2');
    expect(button.contains(stats)).toBe(true);
    expect(stats.textContent).toBe('7/2');
    expect(stats.dataset.damaged).toBe('true');
    expect(stats.classList.contains('creature-stat-ink')).toBe(true);
    expect(stats.className).not.toMatch(/bg-|shadow|border/);
    expect(screen.getByTitle('Armor 3').querySelector('svg')).not.toBeNull();
  });

  it('does not show combat figures on spells, leaving mana pips intact', () => {
    const { container } = render(<CardView cardId="flame_sweep" size="lg" paintedFrame armorOverride={3}/>);
    expect(container.querySelector('.creature-stat-ink, .rarity-stat')).toBeNull();
    expect(container.querySelector('[data-mana-crest]')).not.toBeNull();
  });
});
