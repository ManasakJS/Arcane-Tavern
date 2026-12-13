import { useLocale } from '@/i18n/Locale';

export function MidasComboTag() {
  const { t } = useLocale();
  const help = t(
    'เมื่อได้รับจดหมายจากไมดาสเพิ่ม จะรวมอัตโนมัติสูงสุด 4 สแต็กต่อกอง',
    'When you receive another Letter from Midas, it stacks automatically up to 4 stacks per pile.',
  );
  return (
    <span
      className="midas-combo-tag inline-block rounded border border-amber-400/70 bg-amber-950 px-1 text-[9px] font-bold text-amber-100"
      title={help}
    >
      {t('คอมโบ', 'Combo')}
    </span>
  );
}
