import {MIDAS_CASTLE_ID} from '@/engine/midasCampaignRules';
import {TimeDragonWakeReadout,TimeTravelerReadout,TimeFlowerResult,TimeTaxReadout} from './TimeWaveReadouts';
import type {CardInstance,MinionInstance,FieldInstance,TimeOfDay,GameState} from '@/engine/types';
import type {W7State} from '@/engine/w7Mechanics';
import {CardStatusReadout} from './CardStatusReadout';
import {EdenStatsLock} from './EdenStatsLock';
import {GardenHealingCharge} from './GardenHealingCharge';
import {EDEN_GARDEN_ID} from '@/vfx/vfxStateQueries';
import type { ComponentProps } from 'react';
import type { CardDefinition, CombatWear } from '@/engine';
import { cardText, useLocale } from '@/i18n/Locale';
import { CardView } from './CardView';
import { ComboRecipePanel } from './ComboRecipePanel';
import { RelatedCardsPanel } from './RelatedCardsPanel';
import { GlassDomeCharge } from './GlassDomeCharge';

type Props = Pick<ComponentProps<typeof CardView>,
  'attackOverride' | 'healthOverride' | 'maxHealthOverride' | 'armorOverride' |
  'effectiveKeywordsOverride' | 'statusesOverride'> & { card: CardDefinition; combatWear?: CombatWear; whiteDomeCharges?: number; edenGardenCharges?: number; edenStatsLocked?: boolean; timeTaxSeconds?:number; timeFlowerCard?:CardInstance; timeReturnAmount?:number;timeDragon?:MinionInstance; minion?:MinionInstance; hand?:CardInstance; field?:FieldInstance; w7?:W7State; timeOfDay?:TimeOfDay; gameState?:GameState };

export function BattlefieldCardPreview({ card, combatWear, whiteDomeCharges, edenGardenCharges, edenStatsLocked, timeTaxSeconds,timeFlowerCard,timeReturnAmount,timeDragon,minion,hand,field,w7,timeOfDay,gameState,...stats }: Props) {
  const { locale, t } = useLocale();
  const { description } = cardText(locale, card);
  return (
    <>
      <CardView card={card} size="lg" paintedFrame readOnlyPreview
        className="arcane-card-hover-preview__face" {...stats} statusesOverride={undefined} />
      <section className="arcane-card-effect-note" aria-label={t('เอฟเฟกต์การ์ด', 'Card effects')}>
        <h3>{t('เอฟเฟกต์การ์ด', 'Card effects')}</h3>
        {card.id===MIDAS_CASTLE_ID&&field&&gameState&&<p><strong>{t('ทองหลอมเหลว','Molten gold')}</strong> {gameState.players[field.ownerId].midasMoltenGold??0}/100 · <strong>Burn</strong> {gameState.players[field.ownerId].midasCastleBurn??0}/12</p>}
        {card.id===EDEN_GARDEN_ID && edenGardenCharges!==undefined && <GardenHealingCharge charges={edenGardenCharges}/>}
        {card.whiteGlassDome && whiteDomeCharges !== undefined && <GlassDomeCharge charges={whiteDomeCharges} />}
        {edenStatsLocked && <EdenStatsLock />}
        {timeDragon&&<TimeDragonWakeReadout minion={timeDragon}/>}
        {timeTaxSeconds!==undefined&&<TimeTaxReadout seconds={timeTaxSeconds}/>}
        {timeReturnAmount!==undefined&&<TimeTravelerReadout amount={timeReturnAmount}/>}
        {timeFlowerCard&&<TimeFlowerResult card={timeFlowerCard}/>}
        <p className={card.id.startsWith('dec13-ember-')?'whitespace-pre-line':undefined}>{description}</p>
        {combatWear && (
          <p><strong>{t('สึกหรอ', 'Combat Wear')}: </strong>
            {`ATK ${combatWear.attackDelta} / DEF ${combatWear.healthDelta}`}
          </p>
        )}
        {card.activatedAbility && (
          <p><strong>{t('ความสามารถกดใช้', 'Activated ability')}: </strong>{locale==='en'?card.activatedAbility.descriptionEn??t(card.activatedAbility.description):card.activatedAbility.description}</p>
        )}
        {card.secondaryActivatedAbility && (
          <p><strong>{t('ความสามารถกดใช้ 2', 'Activated ability 2')}: </strong>{t(card.secondaryActivatedAbility.description)}</p>
        )}
        {card.fieldAura && (
          <p><strong>{t('ออร่าสนาม', 'Field aura')}: </strong>{t(card.fieldAura.description)}</p>
        )}
        <CardStatusReadout card={card} minion={minion} hand={hand} field={field} w7={w7} timeOfDay={timeOfDay} gameState={gameState} statuses={stats.statusesOverride} armor={stats.armorOverride} combatWear={combatWear} />
        <ComboRecipePanel card={card} compact />
        <RelatedCardsPanel card={card} compact />
      </section>
    </>
  );
}
