import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach,describe,expect,it} from 'vitest';
import {LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {VfxControlsPopover} from '../VfxControlsPopover';
import {shouldPlayCardCutscene} from '@/vfx/cardCutscenes';
import {allowLegendaryAnimation,legendaryAnimationDelay} from '@/vfx/legendaryAnimationPolicy';
import {myrOptions} from '@/engine/millionYearCampaign';
import type {GameEvent} from '@/engine/events';

const original=useGameStore.getState();
const storageKey='arcane-tcg-disable-legendary-animations';
afterEach(()=>{act(()=>useGameStore.setState(original,true));localStorage.removeItem(storageKey);});
describe('Legendary animation setting',()=>{
  it('opens the FX menu, changes the persisted preference, and re-enables it',()=>{
    act(()=>useGameStore.getState().updateSettings({disableLegendaryAnimations:false,vfxPreset:'balanced'}));
    render(<LocaleProvider><VfxControlsPopover/></LocaleProvider>);
    fireEvent.click(screen.getByRole('button',{name:/ตั้งค่าเอฟเฟกต์|VFX Settings/}));
    const toggle=screen.getByRole('checkbox',{name:/ปิดอนิเมชั่น Legendary|Disable Legendary animations/}) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(useGameStore.getState().settings.disableLegendaryAnimations).toBe(true);
    expect(localStorage.getItem(storageKey)).toBe('1');
    fireEvent.click(toggle);
    expect(useGameStore.getState().settings.disableLegendaryAnimations).toBe(false);
    expect(localStorage.getItem(storageKey)).toBe('0');
  });
  it('disables registered summon cutscenes and legendary spell FX but keeps regular cards',()=>{
    expect(shouldPlayCardCutscene('gbr-v2-red-126',{vfxPreset:'cinematic',disableLegendaryAnimations:true})).toBe(false);
    expect(shouldPlayCardCutscene('gbr-v2-red-126',{vfxPreset:'cinematic',disableLegendaryAnimations:false})).toBe(true);
    expect(allowLegendaryAnimation(true,'gbr-v2-red-134')).toBe(false);
    expect(allowLegendaryAnimation(true,'dawn_squire')).toBe(true);
    expect(allowLegendaryAnimation(false,'gbr-v2-red-134')).toBe(true);
    const spell:GameEvent={type:'SPELL_CAST',id:'s',cardId:'gbr-v2-red-134',instanceId:'s',playerId:'player'};
    const regular:GameEvent={...spell,cardId:'dawn_squire'};
    expect(legendaryAnimationDelay(true,spell,4200)).toBe(240);
    expect(legendaryAnimationDelay(false,spell,4200)).toBe(4200);
    expect(legendaryAnimationDelay(true,regular,4200)).toBe(4200);
  });
  it('distinguishes the field hand-payment from an Oviraptor hand slot',()=>{
    const [hand]=myrOptions(['hand'],'field-action');
    expect(hand?.th).toBe('จ่ายทรัพยากรเขียว 6');
    expect(hand?.detailTh).toContain('+1/+1');
    expect(myrOptions(['hand/2'],'dig')[0]?.en).toBe('Oviraptor in hand #3');
    expect(myrOptions(['time','hand','fossil'],'field-action').every(option=>option.detailTh&&option.detailEn&&!/NaN/.test(option.th+option.en))).toBe(true);
  });
});
