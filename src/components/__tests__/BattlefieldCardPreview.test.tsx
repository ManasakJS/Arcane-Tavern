import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getAllCards, getCardDef } from '@/engine';
import { BattlefieldCardPreview } from '../BattlefieldCardPreview';

afterEach(cleanup);
describe('BattlefieldCardPreview', () => {
  it('shows the entire card effect in a separate panel below the painted card', () => {
    const card = getCardDef('glo-clr-wht-03');
    const {container} = render(<BattlefieldCardPreview card={card} />);
    const face = container.querySelector('[data-vfx-card-face]')!;
    const panel = screen.getByRole('region', { name: 'เอฟเฟกต์การ์ด' });
    expect(face.nextElementSibling).toBe(panel);
    expect(within(panel).getByText(card.description)).toBeTruthy();
    expect(panel.querySelector('.line-clamp-3')).toBeNull();
  });

  it('labels an on-field token’s assigned Combat Wear with its actual penalty', () => {
    render(<BattlefieldCardPreview card={getCardDef('squire_token')} combatWear={{attackDelta:-1,healthDelta:0}} />);
    const panel = within(screen.getByRole('region', { name: 'เอฟเฟกต์การ์ด' }));
    expect(panel.getByText('สึกหรอ:')).toBeTruthy();
    expect(panel.getByText('ATK -1 / DEF 0')).toBeTruthy();
  });

  it('includes a field aura and an activated ability in the separate panel', () => {
    const field = getAllCards().find(card => card.type === 'FIELD' && card.fieldAura && card.activatedAbility)!;
    render(<BattlefieldCardPreview card={field} />);
    const panel = within(screen.getByRole('region', { name: 'เอฟเฟกต์การ์ด' }));
    expect(panel.getByText(field.activatedAbility!.description)).toBeTruthy();
    expect(panel.getByText(field.fieldAura!.description)).toBeTruthy();
  });
});
