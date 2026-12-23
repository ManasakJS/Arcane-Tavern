import React, {useEffect, useRef} from 'react';
import {createPortal} from 'react-dom';
import {useLocale} from '../i18n/Locale';
import {canActivateAbility} from '@/engine';
import type {FieldInstance, GameState} from '@/engine/types';

export const VAMPIRE_MANOR_ID='dec12-black-051';
export type ManorAbilityId='manor-valerian'|'manor-evangeline';

/** Choosing a patron is purely UI state. Only a valid, explicit button press
 * dispatches an ability, so opening, cancelling or losing priority costs no HP. */
export function ManorAbilityChoice({field,state,onChoose,onCancel}:{
  field:FieldInstance;state:GameState;onChoose:(id:ManorAbilityId)=>void;onCancel:()=>void;
}) {
  const {t}=useLocale();
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    panel.current?.focus();
    return ()=>{if(previous?.isConnected)previous.focus();};
  },[]);
  const options=[
    {id:'manor-valerian' as const,name:t('รับใช้วาเลเรียน','Serve Valerian'),reward:t('เรียกข้ารับใช้เลือดของวาเลเรียน 2 ตัว แล้วสุ่มรับการ์ดค่าร่ายเลขคู่ 1 ใบ','Summon 2 Valerian Blood Servants, then generate 1 even-cost Manor card.')},
    {id:'manor-evangeline' as const,name:t('รับใช้เอวานเจลีน','Serve Evangeline'),reward:t('เรียกข้ารับใช้เลือดของเอวานเจลีน 2 ตัว แล้วสุ่มรับการ์ดค่าร่ายเลขคี่ 1 ใบ','Summon 2 Evangeline Blood Servants, then generate 1 odd-cost Manor card.')},
  ];
  return createPortal(
    <div className="fixed inset-0 z-[11000] flex items-center justify-center p-3 bg-black/70 backdrop-blur-sm" onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)onCancel();}}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('เลือกความสามารถคฤหาสน์แวมไพร์','Choose Vampire Manor ability')}
        onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();onCancel();}}}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-violet-400/70 bg-gradient-to-b from-[#271831] to-[#100c17] p-4 text-amber-50 shadow-2xl focus:outline-none">
        <h2 className="text-lg font-extrabold text-center text-violet-100">{t('คฤหาสน์แวมไพร์','Vampire Manor')}</h2>
        <p className="mt-1 text-sm text-center text-violet-200">{t('เลือก 1 ความสามารถต่อเทิร์น · สละ HP 4','Choose one ability per turn · Pay 4 HP')}</p>
        <div className="mt-4 grid gap-3">
          {options.map(option=>{
            const valid=canActivateAbility(state,'player','FIELD',field.instanceId,option.id).valid;
            return <button key={option.id} type="button" disabled={!valid} onClick={e=>{e.stopPropagation();if(valid)onChoose(option.id);}}
              className="min-h-[68px] w-full rounded-xl border border-violet-400 bg-violet-950/80 p-3 text-left hover:bg-violet-800 focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-40 disabled:cursor-not-allowed">
              <span className="block font-extrabold text-violet-100">{option.name}</span>
              <span className="mt-1 block text-sm text-stone-200">{option.reward}</span>
            </button>;
          })}
        </div>
        <p className="mt-3 text-xs text-center text-amber-200">{t('สุ่มเฉพาะการ์ดที่ตรงเงื่อนไข ไม่รวม Legendary','Only eligible cards; Legendary excluded.')}</p>
        <button type="button" className="mt-3 min-h-[44px] w-full rounded-xl border border-stone-500 bg-stone-900 text-stone-100 font-bold" onClick={e=>{e.stopPropagation();onCancel();}}>{t('ยกเลิก','Cancel')}</button>
      </div>
    </div>,document.body);
}
