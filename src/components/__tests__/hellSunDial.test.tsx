import {fireEvent,render,screen} from '@testing-library/react';
import {describe,it,expect} from 'vitest';
import {SunMoonDial} from '../arena3d/SunMoonDial';

describe('Hell Sun dial',()=>{
 it.each([false,true])('shows generated sun only while active in DAY (docked=%s)',docked=>{
  const props={turnsUntilShift:5,cycleProgress:.5,docked};
  const {container,rerender}=render(<SunMoonDial {...props} timeOfDay="DAY"/>);
  expect(container.querySelector('[data-hell-sun-dial]')).toBeNull();
  rerender(<SunMoonDial {...props} timeOfDay="DAY" hellSunActive/>);
  expect(container.querySelector('[data-hell-sun-dial]')?.getAttribute('src')).toContain('hell-sun.webp');
  expect(container.querySelector('[data-hell-sun-active-badge]')?.textContent).toMatch(/Burn\s*Lock/);
  const button=screen.getByRole('button');expect(button.getAttribute('aria-label')).toContain('แสงตะวันแห่งนรก');
  fireEvent.click(button);expect(container.querySelector('[data-hell-sun-info]')?.textContent).toContain('Burn');
  rerender(<SunMoonDial {...props} timeOfDay="NIGHT" hellSunActive/>);
  expect(container.querySelector('[data-hell-sun-dial]')).toBeNull();expect(container.querySelector('[data-hell-sun-info]')).toBeNull();expect(container.querySelector('[data-hell-sun-active-badge]')).toBeNull();
  rerender(<SunMoonDial {...props} timeOfDay="DAY"/>);
  expect(container.querySelector('[data-hell-sun-dial]')).toBeNull();
 });
});
