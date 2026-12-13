import {LockKeyhole} from 'lucide-react';
import {useLocale} from '@/i18n/Locale';

export function EdenStatsLock({compact=false}:{compact?:boolean}) {
  const {t}=useLocale();
  const label=t('ราเควล: เพิ่ม ATK หรือ Max HP ไม่ได้','Raquel: ATK and max HP cannot increase');
  return <span title={label} aria-label={label} data-eden-stats-lock
    className={`inline-flex items-center gap-0.5 rounded border border-sky-300 bg-slate-950 px-1 font-bold text-sky-100 ${compact?'text-[8px]':'text-xs'}`}>
    <LockKeyhole aria-hidden="true" className={compact?'h-2 w-2':'h-3 w-3'}/>
    {compact? t('ล็อก','Locked') : label}
  </span>;
}
