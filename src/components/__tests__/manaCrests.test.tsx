import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MANA_COLOR_ORDER } from '@/engine';
import { ManaColorPickerStrip } from '../LandRow';
import { ManaCostPips } from '../CardView';

afterEach(cleanup);
describe('themed mana icons', () => {
  it('uses a distinctive glyph for each of the seven existing picker actions', () => {
    const pick = vi.fn();
    const ui = render(<ManaColorPickerStrip visible deckColors={['RED']} roundNumber={1}
      autoPickPrimaryMana={false} onPickColor={pick} onToggleAutoPick={vi.fn()}/>);
    const seals = [...ui.container.querySelectorAll('[data-mana-crest]')];
    expect(seals.map(n => n.getAttribute('data-mana-crest'))).toEqual(MANA_COLOR_ORDER);
    expect(new Set(seals.map(n=>n.querySelector('.mana-crest-mark')?.innerHTML)).size).toBe(7);
    fireEvent.click(ui.getByRole('button',{name:'เลือกมานาสีแดง (+1)'}));
    expect(pick).toHaveBeenCalledWith('RED');
  });
  it('preserves exact colored, generic and variable cost in both render modes', () => {
    const manaCost = { generic:3, colored:{ BLUE:2, RED:1 }, hasX:true };
    const {rerender,getAllByRole,getByRole} = render(<ManaCostPips manaCost={manaCost} />);
    expect(getAllByRole('img',{name:'Blue'})).toHaveLength(2);
    expect(getByRole('img',{name:'Generic Mana: 3'}).textContent).toBe('3');
    expect(getByRole('img',{name:/X มานา/}).textContent).toBe('X');
    rerender(<ManaCostPips manaCost={manaCost} crystals/>);
    expect(getByRole('img',{name:'Blue Mana: 2'}).textContent).toBe('2');
    expect(getByRole('img',{name:'Red Mana: 1'}).textContent).toBe('1');
  });
});
