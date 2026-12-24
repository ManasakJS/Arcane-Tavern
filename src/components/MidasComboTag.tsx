import { getCardComboInfo } from '@/engine/comboRecipes';
import { cardText, useLocale } from '@/i18n/Locale';

export function MidasComboTag({ cardId }: { cardId?: string } = {}) {
  const { locale, t } = useLocale();
  const combo = cardId ? getCardComboInfo(cardId) : null;

  let help = t(
    'เมื่อได้รับจดหมายจากไมดาสเพิ่ม จะรวมอัตโนมัติสูงสุด 4 สแต็กต่อกอง',
    'When you receive another Letter from Midas, it stacks automatically up to 4 stacks per pile.',
  );

  if (combo?.kind === 'COMBINE') {
    const resultName = cardText(locale, combo.result).name;
    if (combo.role === 'INGREDIENT') {
      const partnerNames = combo.partners.map((p) => cardText(locale, p).name).join(' + ');
      help = t(
        `คอมโบในมือ: เล่นคู่กับ ${partnerNames} → รวมเป็น ${resultName}`,
        `Hand Combo: Pair with ${partnerNames} → combines into ${resultName}`,
      );
    } else {
      const ingredientNames = combo.ingredients.map((p) => cardText(locale, p).name).join(' + ');
      help = t(
        `การ์ดผลลัพธ์คอมโบ: รวมจาก ${ingredientNames}`,
        `Combo result: combined from ${ingredientNames}`,
      );
    }
  } else if (combo?.kind === 'STACK') {
    help = t(
      `เมื่อได้รับจดหมายจากไมดาสเพิ่ม จะรวมอัตโนมัติสูงสุด ${combo.maxStage} สแต็กต่อกอง (ขั้น ${combo.currentStage}/${combo.maxStage})`,
      `When you receive another Letter from Midas, it stacks automatically up to ${combo.maxStage} stacks per pile (Stage ${combo.currentStage}/${combo.maxStage}).`,
    );
  }

  return (
    <span
      className="midas-combo-tag inline-block rounded border border-amber-400/70 bg-amber-950 px-1 text-[9px] font-bold text-amber-100"
      title={help}
    >
      {t('คอมโบ', 'Combo')}
    </span>
  );
}

export const ComboTag = MidasComboTag;
