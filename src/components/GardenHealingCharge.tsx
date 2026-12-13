import {useLocale} from '@/i18n/Locale';

export function GardenHealingCharge({charges,compact=false}:{charges:number;compact?:boolean}) {
  const {t}=useLocale();
  const label=t('พลังรักษาที่สวนกักเก็บ','Healing stored in the garden');
  const value=`${charges}/80`;
  return <span data-eden-garden-charge title={`${label} ${value}`}
      className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border font-bold tabular-nums ${charges===80?'border-emerald-200 bg-emerald-200 text-emerald-950':'border-emerald-300/80 bg-stone-950/95 text-emerald-100'} ${compact?'pointer-events-none px-1 text-[9px] leading-[13px] shadow':'px-2 py-0.5 text-[12px] leading-5'}`}>
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className={compact?'h-2.5 w-2.5 shrink-0':'h-3.5 w-3.5 shrink-0'}>
      <path d="m8 14 0-8M8 10C3.3 10 1.5 7.4 2 3.5 5.8 3.3 8 5.8 8 10Zm0-2.5c0-3.7 2-5.6 6-6-.1 4-2.1 6-6 6Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.25"/>
    </svg>
    <span className={compact?'sr-only':undefined}>{label}</span><span>{value}</span>
  </span>;
}
