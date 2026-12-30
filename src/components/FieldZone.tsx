import { MIDAS_CASTLE_ID } from '@/engine/midasCampaignRules';
import {TimeTaxReadout} from './TimeWaveReadouts';
import {TIME_BANK} from './grayTimeIds';
import {GardenHealingCharge} from './GardenHealingCharge';
import {EDEN_GARDEN_ID} from '@/vfx/vfxStateQueries';
import { cardText, useLocale } from '../i18n/Locale';
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Castle,
  Clock,
  Eye,
  Flame,
  Mountain,
  RotateCw,
  Skull,
  Sparkles,
  Sun,
  Trees,
  Waves,
  Zap,
} from '@/components/ArcaneIcons';
import type { FieldBiome, FieldInstance, GameState, PlayerId } from '@/engine/types';
import { canActivateAbility, findCardDef } from '@/engine';
import { useGameStore, type HoveredCardInfo } from '@/store/useGameStore';
import { useViewportMode } from '@/hooks/useViewportMode';
import type { Point } from '@/vfx';
import { CardArtSvg } from './CardArtSvg';
import { PlacementLanding } from './PlacementLanding';
import {ManorAbilityChoice,VAMPIRE_MANOR_ID} from './ManorAbilityChoice';

export interface FieldInspectInfo {
  source: 'FIELD';
  instanceId: string;
  cardId: string;
  ownerId: PlayerId;
}

export interface FieldZoneProps {
  playerId: PlayerId;
  field: FieldInstance | null;
  gameState: GameState;
  isHumanPriority: boolean;
  isDropAvailable?: boolean;
  onSelectEmptyField?: () => void;
  onActivateField?: (field: FieldInstance, origin: Point, abilityId?:string) => void;
  onHoverCard?: (info: HoveredCardInfo | null) => void;
  onInspectField?: (info: FieldInspectInfo) => void;
  compact?: boolean;
  render3DOverlay?: boolean;
}

interface BiomeBadgeStyle {
  label: string;
  labelTh: string;
  pillClass: string;
  borderClass: string;
  icon: React.ReactNode;
}

const BIOME_BADGE_MAP: Record<FieldBiome, BiomeBadgeStyle> = {
  STONE: {
    label: 'Stone',
    labelTh: 'ศิลาโบราณ',
    pillClass: 'bg-stone-800/90 border-stone-400/50 text-stone-200',
    borderClass: 'border-amber-500/70',
    icon: <Mountain className="w-2.5 h-2.5" />,
  },
  OCEAN: {
    label: 'Ocean',
    labelTh: 'มหาสมุทร',
    pillClass: 'bg-cyan-950/90 border-cyan-400/65 text-cyan-200',
    borderClass: 'border-cyan-400/80',
    icon: <Waves className="w-2.5 h-2.5" />,
  },
  VOLCANO: {
    label: 'Volcano',
    labelTh: 'ภูเขาไฟ',
    pillClass: 'bg-orange-950/90 border-orange-400/70 text-orange-200',
    borderClass: 'border-orange-500/85',
    icon: <Flame className="w-2.5 h-2.5" />,
  },
  FOREST: {
    label: 'Forest',
    labelTh: 'พงไพร',
    pillClass: 'bg-emerald-950/90 border-emerald-400/65 text-emerald-200',
    borderClass: 'border-emerald-400/80',
    icon: <Trees className="w-2.5 h-2.5" />,
  },
  CITADEL: {
    label: 'Citadel',
    labelTh: 'ป้อมปราการ',
    pillClass: 'bg-amber-950/90 border-amber-400/70 text-amber-200',
    borderClass: 'border-amber-400/85',
    icon: <Castle className="w-2.5 h-2.5" />,
  },
  SANCTUARY: {
    label: 'Sanctuary',
    labelTh: 'วิหารศักดิ์สิทธิ์',
    pillClass: 'bg-yellow-950/90 border-yellow-300/70 text-yellow-100',
    borderClass: 'border-yellow-300/85',
    icon: <Sun className="w-2.5 h-2.5" />,
  },
  NECROPOLIS: {
    label: 'Necropolis',
    labelTh: 'สุสานวิญญาณ',
    pillClass: 'bg-purple-950/90 border-purple-400/70 text-purple-200',
    borderClass: 'border-purple-400/85',
    icon: <Skull className="w-2.5 h-2.5" />,
  },
  CHRONOS: {
    label: 'Chronos',
    labelTh: 'ห้วงกาลเวลา',
    pillClass: 'bg-indigo-950/90 border-sky-400/70 text-sky-200',
    borderClass: 'border-sky-400/85',
    icon: <Clock className="w-2.5 h-2.5" />,
  },
};

export const FieldZone: React.FC<FieldZoneProps> = ({
  playerId,
  field,
  gameState,
  isHumanPriority,
  isDropAvailable = false,
  onSelectEmptyField,
  onActivateField,
  onHoverCard,
  onInspectField,
  compact = false,
  render3DOverlay = false,
}) => {
  const { locale, t } = useLocale();
  const isPlayerSide = playerId === 'player';
  const [showRichTooltip, setShowRichTooltip] = useState(false);
  const [manorChoice,setManorChoice]=useState<{instanceId:string;turn:number;origin:Point}|null>(null);

  const landingId = useGameStore((s) =>
    s.activeEvent?.type === 'FIELD_PLAYED' ? s.activeEvent.instanceId : null,
  );
  const { isTouch, isMobile, isCompactLandscape } = useViewportMode();
  const touchFirst = isTouch || isMobile;
  const isCompact = compact || isCompactLandscape;
  const slotSize = isCompactLandscape
    ? 'w-11 h-9'
    : isCompact
      ? 'w-14 h-12'
      : 'w-16 h-14';

  const containerLabel = isPlayerSide ? t("โซน Field ของคุณ") : t("โซน Field ของคู่ต่อสู้");

  if (!field) {
    const emptyBiome = BIOME_BADGE_MAP.STONE;
    if (render3DOverlay) {
      return (
        <div
          data-board-side={playerId}
          data-drop-zone={isPlayerSide ? 'player-field' : undefined}
          className="relative w-full h-full pointer-events-auto"
          aria-label={containerLabel}
        >
          {isPlayerSide && isDropAvailable ? (
            <button
              type="button"
              data-board-side={playerId}
              data-slot-kind="FIELD"
              data-slot-index={0}
              onClick={(e) => {
                e.stopPropagation();
                onSelectEmptyField?.();
              }}
              aria-label={t("เปิดใช้งานการ์ด Field")}
              className="w-full h-full tavern-placement-available relative rounded-lg border border-transparent bg-transparent flex flex-col items-center justify-center text-emerald-100 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 mb-0.5 text-emerald-300" />
              <span className="text-[8px] font-bold leading-none">{t("ลง Field")}</span>
            </button>
          ) : (
            <div
              data-board-side={playerId}
              data-slot-kind="FIELD"
              data-slot-index={0}
              title={t("ช่อง Field (ว่าง — ภูมิประเทศเริ่มต้น: ศิลาโบราณ)")}
              className="w-full h-full rounded-lg flex flex-col items-center justify-center text-stone-300/45 gap-0.5"
            >
              <span>{emptyBiome.icon}</span>
              <span className="text-[8px] font-semibold leading-none">Field</span>
            </div>
          )}
        </div>
      );
    }
    return (
      <div
        data-board-side={playerId}
        data-drop-zone={isPlayerSide ? 'player-field' : undefined}
        className={`tavern-counter flex items-center rounded-xl bg-black/60 border border-amber-500/25 ${
          isCompactLandscape ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2 py-1'
        }`}
        aria-label={containerLabel}
      >
        <span className="hidden xl:inline-block text-[9px] font-bold uppercase tracking-wider text-amber-300/65 pr-1.5 border-r border-amber-500/20">
          Field
        </span>

        {isPlayerSide && isDropAvailable ? (
          <button
            type="button"
            data-board-side={playerId}
            data-slot-kind="FIELD"
            data-slot-index={0}
            onClick={(e) => {
              e.stopPropagation();
              onSelectEmptyField?.();
            }}
            aria-label={t("เปิดใช้งานการ์ด Field")}
            className={`${slotSize} tavern-placement-available relative rounded-lg border-2 border-dashed border-emerald-300 bg-emerald-950/55 flex flex-col items-center justify-center text-emerald-100 cursor-pointer`}
          >
            <Sparkles className="w-3.5 h-3.5 mb-0.5 text-emerald-300" />
            <span className="text-[8px] font-bold leading-none">{t("ลง Field")}</span>
          </button>
        ) : (
          <div
            data-board-side={playerId}
            data-slot-kind="FIELD"
            data-slot-index={0}
            title={t("ช่อง Field (ว่าง — ภูมิประเทศเริ่มต้น: ศิลาโบราณ)")}
            className={`${slotSize} rounded-lg border border-stone-600/45 bg-stone-950/55 shadow-inner flex flex-col items-center justify-center text-stone-500 gap-0.5`}
          >
            <span className="opacity-45">{emptyBiome.icon}</span>
            <span className="text-[8px] font-semibold opacity-50 leading-none">Field</span>
          </div>
        )}
      </div>
    );
  }

  const cardDef = findCardDef(field.cardId);
  if (!cardDef) return null;

  const activeBiome: FieldBiome = field.biome ?? cardDef.fieldBiome ?? 'STONE';
  const biomeMeta = BIOME_BADGE_MAP[activeBiome] ?? BIOME_BADGE_MAP.STONE;
  const ability = cardDef.activatedAbility;
  const fieldAura = cardDef.fieldAura;
  const secondary=cardDef.secondaryActivatedAbility;
  const canSecondary=Boolean(secondary&&isPlayerSide&&isHumanPriority&&canActivateAbility(gameState,playerId,'FIELD',field.instanceId,secondary.id).valid);
  const secondaryButton=field.cardId!==VAMPIRE_MANOR_ID&&canSecondary&&secondary?<button type="button" aria-label={secondary.id==='necropolis-giant'?t('เรียกโครงกระดูกยักษ์: Corpsecraft 8','Summon Giant Skeleton: Corpsecraft 8'):secondary.id==='white-church-oath'?t('ปฏิญาณแห่งแสง','Oath of Light'):t('รับใช้เอวานเจลีน','Serve Evangeline')} title={secondary.description} className="absolute bottom-1 right-0 z-30 rounded px-1 bg-violet-900 border border-violet-300 text-violet-50 text-[10px] font-bold" onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();onActivateField?.(field,{x:r.left+r.width/2,y:r.top+r.height/2},secondary.id);}}>{secondary.id==='necropolis-giant'?'CC8':secondary.id==='white-church-oath'?'Oath':t('เอวา','Eva')}</button>:null;

  const canActivate =
    isPlayerSide &&
    isHumanPriority &&
    Boolean(ability) &&
    canActivateAbility(gameState, playerId, 'FIELD', field.instanceId, ability!.id).valid;

  const isManor=field.cardId===VAMPIRE_MANOR_ID;
  const manorPicker=isManor&&isHumanPriority&&(canActivate||canSecondary)&&manorChoice?.instanceId===field.instanceId&&manorChoice.turn===gameState.turnNumber
    ? <ManorAbilityChoice field={field} state={gameState} onCancel={()=>setManorChoice(null)} onChoose={id=>{
        if(canActivateAbility(gameState,playerId,'FIELD',field.instanceId,id).valid){
          const origin=manorChoice.origin;setManorChoice(null);onActivateField?.(field,origin,id);
        }
      }}/> : null;
  const openFieldAbility=(origin:Point)=>{
    if(isManor){setManorChoice({instanceId:field.instanceId,turn:gameState.turnNumber,origin});setShowRichTooltip(false);onHoverCard?.(null);}
    else onActivateField?.(field,origin);
  };
  const isUsed = field.tapped || field.activatedUsedThisTurn;
  const castleCounters=field.cardId===MIDAS_CASTLE_ID?gameState.players[playerId]:undefined;
  const blueReserve=field.cardId==='gbr-v2-blue-087'?field.gbrBlueReserve??0:undefined;
  const solarBurn=field.cardId==='gbr-v2-red-136'?field.gbrRedStoredBurn??0:undefined;
  const grayMeter=field.cardId==='gray-v2-125'?`${field.grayV2MallPoints??0}/30`:field.cardId==='gray-v2-127'?`${field.grayV2BankSeconds??0}/60s`:undefined;
  const heroism=field.cardId==='ccr-yellow-129' ? field.heroicPoints??0 : undefined;
  const timeTax=field.cardId===TIME_BANK?field.timeBankSeconds??0:undefined;
  const gardenCharge=field.cardId===EDEN_GARDEN_ID?field.edenGardenStoredHealing??0:undefined;
  const inspectPayload: FieldInspectInfo = {
    source: 'FIELD',
    instanceId: field.instanceId,
    cardId: field.cardId,
    ownerId: playerId,
  };

  const tooltipSummary = [
    t(`${cardDef.name} (${cardDef.nameEn})`, cardDef.nameEn),
    t(`ภูมิประเทศ: ${t(biomeMeta.labelTh, biomeMeta.label)} (${biomeMeta.label})`, `Terrain: ${biomeMeta.label}`),
    fieldAura ? t(`ออร่า: ${t(fieldAura.description)}`, `Aura: ${t(fieldAura.description)}`) : null,
    ability ? t(`สกิล: ${t(ability.name)} — ${t(ability.description)}`, `Ability: ${t(ability.name)} — ${t(ability.description)}`) : null,
  ]
    .filter(Boolean)
    .join(' | ');

  if (render3DOverlay) {
    return (
      <div
        data-board-side={playerId}
        data-drop-zone={isPlayerSide ? 'player-field' : undefined}
        className="relative w-full h-full pointer-events-auto"
        aria-label={containerLabel}
      >
        {secondaryButton}
        {manorPicker}
        <PlacementLanding animate={landingId === field.instanceId} fillContainer>
          <button
            type="button"
            data-board-side={playerId}
            data-slot-kind="FIELD"
            data-slot-index={0}
            data-field-id={field.instanceId}
            data-field-biome={activeBiome}
            data-target-kind="FIELD"
            data-target-id={field.instanceId}
            onClick={(e) => {
              e.stopPropagation();
              if (canActivate || (isManor&&canSecondary)) {
                const rect = e.currentTarget.getBoundingClientRect();
                openFieldAbility({x:rect.left+rect.width/2,y:rect.top+rect.height/2});
                return;
              }
              if (touchFirst) {
                onInspectField?.(inspectPayload);
              }
            }}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
              if (!onHoverCard) {
                setShowRichTooltip(true);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              onHoverCard({
                cardId: field.cardId,
                instanceId: field.instanceId,
                previewSide: rect.left + rect.width / 2 < window.innerWidth / 2 ? 'right' : 'left',
              });
            }}
            onPointerLeave={() => {
              setShowRichTooltip(false);
              onHoverCard?.(null);
            }}
            onFocus={(event) => setShowRichTooltip(event.currentTarget.matches(':focus-visible'))}
            onBlur={() => setShowRichTooltip(false)}
            title={onHoverCard ? undefined : tooltipSummary}
            aria-label={t(`Field ${cardText(locale, cardDef).name} (${t(biomeMeta.labelTh, biomeMeta.label)})${canActivate ? ' — กดเพื่อใช้สกิล' : ''}`, `${cardDef.nameEn} (${biomeMeta.label})${canActivate ? ' — Select to activate' : ''}`)}
            className={`relative w-full h-full rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              canActivate || touchFirst ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 inline-flex items-center gap-0.5 px-1 py-0 rounded border text-[8px] font-bold leading-tight shadow ${biomeMeta.pillClass}`}
            >
              {biomeMeta.icon}
              <span className="hidden sm:inline">{biomeMeta.label}</span>
            </span>

            {canActivate ? (
              <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-sky-500 border border-white text-white flex items-center justify-center shadow">
                <Zap className="w-2.5 h-2.5" />
              </span>
            ) : fieldAura ? (
              <span
                title={t(`ออร่าติดตัว: ${t(fieldAura.description)}`, `Passive aura: ${t(fieldAura.description)}`)}
                className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-amber-950/90 border border-amber-300/75 text-amber-300 flex items-center justify-center"
              >
                <Sparkles className="w-2 h-2" />
              </span>
            ) : null}

            {timeTax!==undefined&&<span className="absolute bottom-0.5 left-0.5"><TimeTaxReadout seconds={timeTax} compact/></span>}
            {gardenCharge!==undefined && <span className="absolute bottom-0.5 left-0.5"><GardenHealingCharge charges={gardenCharge} compact /></span>}
            {blueReserve!==undefined && <span title={t('มานาสำรอง','Blue mana reserve')} className="absolute bottom-1 left-0.5 rounded bg-sky-950 px-1 text-[9px] font-bold text-sky-200">{blueReserve}/10</span>}
            {castleCounters&&<span className="pointer-events-none absolute bottom-0.5 left-0.5 z-20 flex flex-col gap-px text-[8px] font-black leading-tight">
              <span data-midas-molten={castleCounters.midasMoltenGold??0} title={t('ทองหลอมเหลว','Molten gold')} className="rounded bg-amber-950/95 px-1 text-amber-200">✦ {castleCounters.midasMoltenGold??0}/100</span>
              <span data-midas-burn={castleCounters.midasCastleBurn??0} title={t('Burn ปราสาท','Castle Burn')} className="rounded bg-red-950/95 px-1 text-orange-100">🔥 {castleCounters.midasCastleBurn??0}/12</span>
            </span>}
            {solarBurn!==undefined && <span data-solar-burn={solarBurn} title={t("Burn ที่เก็บไว้","Stored Burn")} className="absolute bottom-0.5 left-0.5 rounded bg-red-950 px-1 text-[9px] font-bold text-orange-100">Burn {solarBurn}/10</span>}
            {grayMeter!==undefined&&<span className="absolute bottom-0.5 left-0.5 rounded bg-slate-950 text-slate-100 px-1 font-bold text-[9px]">{grayMeter}</span>}{heroism!==undefined && <span data-heroism-points={heroism} title={t("แต้มวีรชน", "Heroism points")} className="absolute bottom-0.5 left-0.5 rounded bg-amber-950 px-1 text-[9px] font-bold text-amber-200">{heroism}</span>}
            {isUsed && (
              <span
                title={field.tapped ? t("แท็ปแล้ว") : t("ใช้สกิลเทิร์นนี้แล้ว")}
                className="absolute bottom-0.5 right-0.5 px-1 py-0 rounded bg-stone-950/90 border border-stone-400/70 text-[8px] font-bold text-stone-200 flex items-center"
              >
                <RotateCw className="w-2 h-2" />
              </span>
            )}
          </button>
        </PlacementLanding>

        {touchFirst && canActivate && onInspectField && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectField(inspectPayload);
            }}
            aria-label={t(`ดูรายละเอียด Field ${cardText(locale, cardDef).name}`, `View Field details: ${cardText(locale, cardDef).name}`)}
            className="absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full bg-stone-950/95 border border-amber-300/80 text-amber-200 flex items-center justify-center shadow"
          >
            <Eye className="w-3 h-3" />
          </button>
        )}

        {showRichTooltip && !touchFirst && (
          <div
            role="tooltip"
            className={`pointer-events-none absolute right-0 z-40 w-64 rounded-xl border border-amber-400/45 bg-[#120d16]/98 px-3 py-2.5 text-left text-xs text-[#f3e7cf] shadow-[0_12px_30px_rgba(0,0,0,0.88)] ${
              isPlayerSide ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-1 mb-1.5 border-b border-white/10">
              <span className="font-bold text-amber-200 truncate">{cardText(locale, cardDef).name}</span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${biomeMeta.pillClass}`}
              >
                {biomeMeta.icon}
                {t(biomeMeta.labelTh, biomeMeta.label)}
              </span>
            </div>
            {fieldAura && (
              <div className="mb-1.5 rounded-md bg-emerald-950/45 border border-emerald-500/30 px-2 py-1 text-[11px] text-emerald-100">
                <span className="font-semibold text-emerald-300">{t("ออร่าสนาม:") + " "}</span>
                {t(fieldAura.description)}
              </div>
            )}
            {ability && (
              <div className="rounded-md bg-sky-950/45 border border-sky-400/30 px-2 py-1 text-[11px] text-sky-100">
                <span className="font-semibold text-sky-300">{t("สกิล (")}{t(ability.name)}): </span>
                {t(ability.description)}
              </div>
            )}
            {!fieldAura && !ability && (
              <p className="text-[11px] text-stone-300">{cardText(locale, cardDef).description}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-board-side={playerId}
      data-drop-zone={isPlayerSide ? 'player-field' : undefined}
      className={`tavern-counter relative flex items-center rounded-xl bg-black/65 border border-amber-500/30 ${
        isCompactLandscape ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2 py-1'
      }`}
      aria-label={containerLabel}
    >
      <span className="hidden xl:inline-block text-[9px] font-bold uppercase tracking-wider text-amber-300/70 pr-1.5 border-r border-amber-500/20">
        Field
      </span>

      <div className="relative flex items-center gap-1.5">
        {secondaryButton}
        {manorPicker}
        <PlacementLanding animate={landingId === field.instanceId}>
          <motion.button
            type="button"
            layout
            initial={false}
            animate={{
              scale: 1,
              opacity: field.tapped ? 0.82 : 1,
              rotate: field.tapped ? 6 : 0,
            }}
            data-board-side={playerId}
            data-slot-kind="FIELD"
            data-slot-index={0}
            data-field-id={field.instanceId}
            data-field-biome={activeBiome}
            data-target-kind="FIELD"
            data-target-id={field.instanceId}
            onClick={(e) => {
              e.stopPropagation();
              if (canActivate || (isManor&&canSecondary)) {
                const rect = e.currentTarget.getBoundingClientRect();
                openFieldAbility({x:rect.left+rect.width/2,y:rect.top+rect.height/2});
                return;
              }
              if (touchFirst) {
                onInspectField?.(inspectPayload);
              }
            }}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
              if (!onHoverCard) {
                setShowRichTooltip(true);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              onHoverCard({
                cardId: field.cardId,
                instanceId: field.instanceId,
                previewSide: rect.left + rect.width / 2 < window.innerWidth / 2 ? 'right' : 'left',
              });
            }}
            onPointerLeave={() => {
              setShowRichTooltip(false);
              onHoverCard?.(null);
            }}
            onFocus={(event) => setShowRichTooltip(event.currentTarget.matches(':focus-visible'))}
            onBlur={() => setShowRichTooltip(false)}
            title={onHoverCard ? undefined : tooltipSummary}
            aria-label={t(`Field ${cardText(locale, cardDef).name} (${t(biomeMeta.labelTh, biomeMeta.label)})${canActivate ? ' — กดเพื่อใช้สกิล' : ''}`, `${cardDef.nameEn} (${biomeMeta.label})${canActivate ? ' — Select to activate' : ''}`)}
            className={`field-zone-hit relative ${slotSize} rounded-lg overflow-hidden border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              canActivate
                ? 'border-sky-300 relic-activatable-glow cursor-pointer hover:-translate-y-0.5'
                : touchFirst
                  ? `border-stone-500/40 cursor-pointer shadow-[0_4px_14px_rgba(0,0,0,0.7)]`
                  : `border-stone-500/40 cursor-default shadow-[0_4px_14px_rgba(0,0,0,0.7)]`
            }`}
          >
            {/* Keep the button and its UI on the tabletop; only the card face follows the arena plane. */}
            <div className={`field-zone-card-plane ${canActivate ? 'border-sky-300' : biomeMeta.borderClass}`} aria-hidden="true">
              <CardArtSvg art={cardDef.art} cardId={cardDef.id} className="w-full h-full" />
            </div>

            {/* Biome Badge Top-Left */}
            <span
              className={`absolute top-0.5 left-0.5 inline-flex items-center gap-0.5 px-1 py-0 rounded border text-[8px] font-bold leading-tight shadow ${biomeMeta.pillClass}`}
            >
              {biomeMeta.icon}
              {!isCompactLandscape && (
                <span className="hidden sm:inline">{biomeMeta.label}</span>
              )}
            </span>

            {/* Activated Ability / Passive Aura Badge Top-Right */}
            {canActivate ? (
              <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-sky-500 border border-white text-white flex items-center justify-center shadow">
                <Zap className="w-2.5 h-2.5" />
              </span>
            ) : fieldAura ? (
              <span
                title={t(`ออร่าติดตัว: ${t(fieldAura.description)}`, `Passive aura: ${t(fieldAura.description)}`)}
                className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-amber-950/90 border border-amber-300/75 text-amber-300 flex items-center justify-center"
              >
                <Sparkles className="w-2 h-2" />
              </span>
            ) : null}

            {timeTax!==undefined&&<span className="absolute bottom-4 left-0.5"><TimeTaxReadout seconds={timeTax} compact/></span>}
            {gardenCharge!==undefined && <span className="absolute bottom-4 left-0.5"><GardenHealingCharge charges={gardenCharge} compact /></span>}
            {blueReserve!==undefined && <span title={t('มานาสำรอง','Blue mana reserve')} className="absolute bottom-1 left-0.5 rounded bg-sky-950 px-1 text-[9px] font-bold text-sky-200">{blueReserve}/10</span>}
            {castleCounters&&<span className="pointer-events-none absolute bottom-0.5 left-0.5 z-20 flex flex-col gap-px text-[8px] font-black leading-tight">
              <span data-midas-molten={castleCounters.midasMoltenGold??0} title={t('ทองหลอมเหลว','Molten gold')} className="rounded bg-amber-950/95 px-1 text-amber-200">✦ {castleCounters.midasMoltenGold??0}/100</span>
              <span data-midas-burn={castleCounters.midasCastleBurn??0} title={t('Burn ปราสาท','Castle Burn')} className="rounded bg-red-950/95 px-1 text-orange-100">🔥 {castleCounters.midasCastleBurn??0}/12</span>
            </span>}
            {solarBurn!==undefined && <span data-solar-burn={solarBurn} title={t("Burn ที่เก็บไว้","Stored Burn")} className="absolute bottom-4 left-0.5 rounded bg-red-950 px-1 text-[9px] font-bold text-orange-100">Burn {solarBurn}/10</span>}
            {grayMeter!==undefined&&<span className="absolute bottom-0.5 left-0.5 rounded bg-slate-950 text-slate-100 px-1 font-bold text-[9px]">{grayMeter}</span>}{heroism!==undefined && <span data-heroism-points={heroism} title={t("แต้มวีรชน", "Heroism points")} className="absolute bottom-4 left-0.5 rounded bg-amber-950 px-1 text-[9px] font-bold text-amber-200">{heroism}</span>}
            {/* Tapped / Used-this-turn indicator */}
            {isUsed && (
              <span
                title={field.tapped ? t("แท็ปแล้ว") : t("ใช้สกิลเทิร์นนี้แล้ว")}
                className="absolute bottom-4 right-0.5 px-1 py-0 rounded bg-stone-950/90 border border-stone-400/70 text-[8px] font-bold text-stone-200 flex items-center"
              >
                <RotateCw className="w-2 h-2" />
              </span>
            )}

            {/* Field Name Strip */}
            <div className="absolute inset-x-0 bottom-0 bg-black/82 px-1 py-0.5 text-center border-t border-amber-400/35">
              <span className="block text-[8px] font-bold text-amber-100 truncate">
                {cardText(locale, cardDef).name}
              </span>
            </div>
          </motion.button>
        </PlacementLanding>

        {/* Compact Passive Aura & Biome Summary Chip on wide screens */}
        {!isCompact && (fieldAura || ability) && (
          <div className="hidden lg:flex flex-col max-w-[140px] text-left">
            <span className="text-[9px] font-bold text-amber-200/90 truncate flex items-center gap-1">
              {biomeMeta.icon}
              {t(biomeMeta.labelTh, biomeMeta.label)}
            </span>
            {fieldAura && (
              <span className="text-[9px] text-emerald-200/85 line-clamp-2 leading-tight">
                {t(fieldAura.description)}
              </span>
            )}
            {!fieldAura && ability && (
              <span className="text-[9px] text-sky-200/85 line-clamp-2 leading-tight">
                {t(ability.name)}: {t(ability.description)}
              </span>
            )}
          </div>
        )}

        {/* Touch Inspect Button */}
        {touchFirst && canActivate && onInspectField && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectField(inspectPayload);
            }}
            aria-label={t(`ดูรายละเอียด Field ${cardText(locale, cardDef).name}`, `View Field details: ${cardText(locale, cardDef).name}`)}
            className="absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full bg-stone-950/95 border border-amber-300/80 text-amber-200 flex items-center justify-center shadow"
          >
            <Eye className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Desktop Hover / Focus Rich Tooltip */}
      {showRichTooltip && !touchFirst && (
        <div
          role="tooltip"
          className={`pointer-events-none absolute left-0 z-40 w-64 rounded-xl border border-amber-400/45 bg-[#120d16]/98 px-3 py-2.5 text-left text-xs text-[#f3e7cf] shadow-[0_12px_30px_rgba(0,0,0,0.88)] ${
            isPlayerSide ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-1 mb-1.5 border-b border-white/10">
            <span className="font-bold text-amber-200 truncate">{cardText(locale, cardDef).name}</span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${biomeMeta.pillClass}`}
            >
              {biomeMeta.icon}
              {t(biomeMeta.labelTh, biomeMeta.label)}
            </span>
          </div>
          {fieldAura && (
            <div className="mb-1.5 rounded-md bg-emerald-950/45 border border-emerald-500/30 px-2 py-1 text-[11px] text-emerald-100">
              <span className="font-semibold text-emerald-300">{t("ออร่าสนาม:") + " "}</span>
              {t(fieldAura.description)}
            </div>
          )}
          {ability && (
            <div className="rounded-md bg-sky-950/45 border border-sky-400/30 px-2 py-1 text-[11px] text-sky-100">
              <span className="font-semibold text-sky-300">{t("สกิล (")}{t(ability.name)}): </span>
              {t(ability.description)}
            </div>
          )}
          {!fieldAura && !ability && (
            <p className="text-[11px] text-stone-300">{cardText(locale, cardDef).description}</p>
          )}
        </div>
      )}
    </div>
  );
};
