import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, describe, expect, it} from 'vitest';
import {getAllCards} from '@/engine/cardRegistry';
import {localeKey, LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {HowToPlayModal} from '../HowToPlayModal';
import {GUIDE_KEYWORDS, GUIDE_STATUSES, GUIDE_BOARD_STATES, GUIDE_COLOR_GROUPS} from '../gameGuide';

const original=useGameStore.getState();
afterEach(()=>{act(()=>useGameStore.setState(original,true));localStorage.removeItem(localeKey);});

describe('current game handbook',()=>{
  it('documents every keyword on active cards, and all engine status kinds',()=>{
    for(const card of getAllCards().filter(c=>!c.retired)){
      for(const k of card.keywords)expect(GUIDE_KEYWORDS[k],card.id+' '+k).toBeDefined();
    }
    expect(Object.keys(GUIDE_STATUSES)).toEqual(expect.arrayContaining(['poison','bleeding','laceration','burn','wet','freeze','sleep','vulnerable','weakened','bloodMark','spore','moltenArmor']));
    const entries=[...Object.values(GUIDE_KEYWORDS).filter(k=>k.id!=='CHARGE'),...Object.values(GUIDE_STATUSES),...GUIDE_BOARD_STATES,...GUIDE_COLOR_GROUPS.flatMap(g=>g.entries)];
    expect(new Set(entries.map(e=>e.id)).size).toBe(entries.length);
    expect(entries.filter(e=>e.name==='Healing')).toHaveLength(1);
    expect(entries.every(e=>e.th.length>10&&e.en.length>10)).toBe(true);
  });
  it('renders English glossary labels and descriptions with Thai search aliases',()=>{
    localStorage.setItem(localeKey,'en');
    act(()=>useGameStore.setState({howToPlayOpen:true}));
    const {container}=render(<LocaleProvider><HowToPlayModal/></LocaleProvider>);
    expect(screen.getByRole('heading',{name:'Project Arcane TCG — Game Guide'})).toBeTruthy();
    const burn=container.querySelector('[data-guide-entry="burn"]')!;
    expect(burn.textContent).toContain('Burn → Combustion');
    expect(burn.textContent).toContain('15s');
    fireEvent.change(screen.getByRole('searchbox'),{target:{value:'คำสาบาน'}});
    expect(container.querySelector('[data-guide-entry="oath"]')?.textContent).toContain('Follow the stated restriction');
  });
  it('shows all current sections and searches Thai and English terms without duplicate Healing',()=>{
    act(()=>useGameStore.setState({howToPlayOpen:true}));
    const {container}=render(<LocaleProvider><HowToPlayModal/></LocaleProvider>);
    const modal=screen.getByRole('dialog');
    expect(container.querySelectorAll('[data-guide-entry="HEALING"]')).toHaveLength(1);
    expect(container.querySelector('[data-guide-entry="TITAN"]')).toBeTruthy();
    expect(container.querySelector('[data-guide-entry="virtue"]')).toBeTruthy();
    expect(container.querySelector('[data-guide-entry="soul-harvest"]')).toBeTruthy();
    expect(container.querySelector('[data-guide-entry="molten-armor"]')).toBeTruthy();
    expect(container.querySelector('[data-guide-entry="infection"]')).toBeTruthy();
    const search=within(modal).getByRole('searchbox');
    fireEvent.change(search,{target:{value:'Soul Harvest'}});
    expect(container.querySelector('[data-guide-entry="soul-harvest"]')).toBeTruthy();
    expect(container.querySelector('[data-guide-entry="HEALING"]')).toBeFalsy();
    fireEvent.change(search,{target:{value:'คำสาบาน'}});
    expect(container.querySelector('[data-guide-entry="oath"]')).toBeTruthy();
    fireEvent.change(search,{target:{value:'no-such-mechanic'}});
    expect(container.querySelectorAll('[data-guide-entry]')).toHaveLength(0);
    fireEvent.change(search,{target:{value:''}});
    expect(container.querySelector('[data-guide-entry="HEALING"]')).toBeTruthy();
    fireEvent.keyDown(window,{key:'Escape'});
    expect(useGameStore.getState().howToPlayOpen).toBe(false);
  });
});
