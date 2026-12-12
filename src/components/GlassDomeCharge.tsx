import { WHITE_DOME_CHARGE_CAP } from '@/engine/whiteTime';
import { useLocale } from '@/i18n/Locale';

export function GlassDomeCharge({ charges, compact = false }: { charges: number; compact?: boolean }) {
  const { t } = useLocale();
  const value = `${charges}/${WHITE_DOME_CHARGE_CAP}`;
  const label = t('พลังรักษาที่กักเก็บ', 'Stored healing');
  return (
    <span data-glass-dome-charge title={`${label} ${value}`}
      className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border tabular-nums font-bold ${
        charges === WHITE_DOME_CHARGE_CAP
          ? 'border-amber-200 bg-amber-200 text-amber-950'
          : 'border-amber-300/75 bg-stone-950/95 text-amber-100'
      } ${compact ? 'pointer-events-none px-1 text-[9px] leading-[13px] shadow' : 'px-2 py-0.5 text-[12px] leading-5'}`}>
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"
        className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3.5 w-3.5 shrink-0'}>
        <circle cx="8" cy="8" r="6.4" stroke="currentColor" strokeWidth="1.2"/>
        <path d="M8 4.4v7.2M4.4 8h7.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
      </svg>
      <span className={compact ? 'sr-only' : undefined}>{label}</span><span>{value}</span>
    </span>
  );
}
