import lilyArt from '@/vfx/eden-garden-lily.webp';
import {useLocale} from '@/i18n/Locale';

export function GardenHealingCharge({charges,compact=false}:{charges:number;compact?:boolean}) {
  const {t}=useLocale();
  const label=t('พลังรักษาที่สวนกักเก็บ','Healing stored in the garden');
  const value=`${charges}/80`;
  return <span data-eden-garden-charge title={`${label} ${value}`}
      className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border font-bold tabular-nums ${charges===80?'border-emerald-200 bg-emerald-200 text-emerald-950':'border-emerald-300/80 bg-stone-950/95 text-emerald-100'} ${compact?'pointer-events-none px-1 text-[9px] leading-[13px] shadow':'px-2 py-0.5 text-[12px] leading-5'}`}>
    <img src={lilyArt} alt="" aria-hidden="true" className={compact?'h-3 w-3 shrink-0 object-contain':'h-4 w-4 shrink-0 object-contain'}/>
    <span className={compact?'sr-only':undefined}>{label}</span><span>{value}</span>
  </span>;
}
