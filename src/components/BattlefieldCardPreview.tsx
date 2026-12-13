import {EdenStatsLock} from './EdenStatsLock';
import {GardenHealingCharge} from './GardenHealingCharge';
import {EDEN_GARDEN_ID} from '@/vfx/edenLegendaryNative';
import type { ComponentProps } from 'react';
import type { CardDefinition, CombatWear } from '@/engine';
import { cardText, useLocale } from '@/i18n/Locale';
import { CardView } from './CardView';
import { GlassDomeCharge } from './GlassDomeCharge';

type Props = Pick<ComponentProps<typeof CardView>,
  'attackOverride' | 'healthOverride' | 'maxHealthOverride' | 'armorOverride' |
  'effectiveKeywordsOverride' | 'statusesOverride'> & { card: CardDefinition; combatWear?: CombatWear; whiteDomeCharges?: number; edenGardenCharges?: number; edenStatsLocked?: boolean };

export function BattlefieldCardPreview({ card, combatWear, whiteDomeCharges, edenGardenCharges, edenStatsLocked, ...stats }: Props) {
  const { locale, t } = useLocale();
  const { description } = cardText(locale, card);
  return (
    <>
      <CardView card={card} size="lg" paintedFrame readOnlyPreview
        className="arcane-card-hover-preview__face" {...stats} />
      <section className="arcane-card-effect-note" aria-label={t('เอฟเฟกต์การ์ด', 'Card effects')}>
        <h3>{t('เอฟเฟกต์การ์ด', 'Card effects')}</h3>
        {card.id===EDEN_GARDEN_ID && edenGardenCharges!==undefined && <GardenHealingCharge charges={edenGardenCharges}/>}
        {card.whiteGlassDome && whiteDomeCharges !== undefined && <GlassDomeCharge charges={whiteDomeCharges} />}
        {edenStatsLocked && <EdenStatsLock />}
        <p className={card.id.startsWith('dec13-ember-')?'whitespace-pre-line':undefined}>{description}</p>
        {combatWear && (
          <p><strong>{t('สึกหรอ', 'Combat Wear')}: </strong>
            {`ATK ${combatWear.attackDelta} / DEF ${combatWear.healthDelta}`}
          </p>
        )}
        {card.activatedAbility && (
          <p><strong>{t('ความสามารถกดใช้', 'Activated ability')}: </strong>{t(card.activatedAbility.description)}</p>
        )}
        {card.fieldAura && (
          <p><strong>{t('ออร่าสนาม', 'Field aura')}: </strong>{t(card.fieldAura.description)}</p>
        )}
      </section>
    </>
  );
}
