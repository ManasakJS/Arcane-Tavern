import React from 'react';
import { motion } from 'framer-motion';
import { RotateCw, Sparkles, Shield, Flame, Zap, Eye } from 'lucide-react';
import type { GameState, PlayerId, RelicInstance } from '@/engine/types';
import { canActivateAbility, findCardDef, MAX_RELIC_SLOTS } from '@/engine';
import { useGameStore, type HoveredCardInfo, type InspectedCardInfo } from '@/store/useGameStore';
import { useViewportMode } from '@/hooks/useViewportMode';
import type { Point } from '@/vfx';
import { CardArtSvg } from './CardArtSvg';
import { PlacementLanding } from './PlacementLanding';

export interface RelicZoneProps {
  playerId: PlayerId;
  relics: (RelicInstance | null)[];
  gameState: GameState;
  isHumanPriority: boolean;
  validSlotPicks?: number[];
  onPickRelicSlot?: (slotIndex: number) => void;
  onActivateRelic?: (relic: RelicInstance, origin: Point) => void;
  onHoverCard?: (info: HoveredCardInfo | null) => void;
  onInspectRelic?: (info: InspectedCardInfo) => void;
  compact?: boolean;
}

export const RelicZone: React.FC<RelicZoneProps> = ({
  playerId,
  relics,
  gameState,
  isHumanPriority,
  validSlotPicks = [],
  onPickRelicSlot,
  onActivateRelic,
  onHoverCard,
  onInspectRelic,
  compact = false,
}) => {
  const isPlayerSide = playerId === 'player';
  const landingId = useGameStore((s) =>
    s.activeEvent?.type === 'RELIC_PLAYED' ? s.activeEvent.instanceId : null,
  );
  const { isTouch, isMobile, isCompactLandscape } = useViewportMode();
  const touchFirst = isTouch || isMobile;
  const isCompact = compact || isCompactLandscape;
  const slotSize = isCompactLandscape ? 'w-8 h-8' : isCompact ? 'w-10 h-11' : 'w-12 h-14';

  return (
    <div
      data-board-side={playerId}
      data-drop-zone={isPlayerSide ? 'player-relics' : undefined}
      className={`tavern-counter flex items-center rounded-xl bg-black/35 border border-amber-500/25 backdrop-blur-sm ${
        isCompactLandscape ? 'gap-1 px-1 py-0.5' : 'gap-1.5 px-2 py-1'
      }`}
      aria-label={isPlayerSide ? 'โซน Relic ของคุณ' : 'โซน Relic ของคู่ต่อสู้'}
    >
      <span className="hidden xl:inline-block text-[9px] font-bold uppercase tracking-wider text-amber-300/65 pr-1 border-r border-amber-500/20">
        Relics
      </span>

      {Array.from({ length: MAX_RELIC_SLOTS }).map((_, slotIndex) => {
        const relic = relics[slotIndex] ?? null;
        const isPickableEmpty =
          isPlayerSide && relic === null && validSlotPicks.includes(slotIndex);

        if (!relic) {
          if (isPickableEmpty) {
            return (
              <button
                key={`relic-slot-${slotIndex}`}
                type="button"
                data-board-side={playerId}
                data-slot-kind="RELIC"
                data-slot-index={slotIndex}
                onClick={(e) => {
                  e.stopPropagation();
                  onPickRelicSlot?.(slotIndex);
                }}
                aria-label={`ติดตั้ง Relic ช่องที่ ${slotIndex + 1}`}
                className={`${slotSize} tavern-placement-available relative rounded-lg border-2 border-dashed border-emerald-300 bg-emerald-950/55 flex flex-col items-center justify-center text-emerald-100 cursor-pointer`}
              >
                <Sparkles className="w-3.5 h-3.5 mb-0.5 text-emerald-300" />
                <span className="text-[8px] font-bold leading-none">ลงช่อง {slotIndex + 1}</span>
              </button>
            );
          }

          return (
            <div
              key={`relic-slot-${slotIndex}`}
              data-board-side={playerId}
              data-slot-kind="RELIC"
              data-slot-index={slotIndex}
              title={`ช่อง Relic ${slotIndex + 1} (ว่าง)`}
              className={`${slotSize} rounded-lg border border-stone-600/45 bg-stone-950/55 shadow-inner flex flex-col items-center justify-center text-stone-600`}
            >
              <Shield className="w-3.5 h-3.5 opacity-35" />
              <span className="text-[8px] font-semibold opacity-45 mt-0.5">R{slotIndex + 1}</span>
            </div>
          );
        }

        const cardDef = findCardDef(relic.cardId);
        if (!cardDef) return null;
        const ability = cardDef.activatedAbility;
        const canActivate =
          isPlayerSide &&
          isHumanPriority &&
          Boolean(ability) &&
          canActivateAbility(
            gameState,
            playerId,
            'RELIC',
            relic.instanceId,
            ability!.id,
          ).valid;

        const isUsed = relic.tapped || relic.activatedUsedThisTurn;
        const hasAura = Boolean(cardDef.relicAura);
        const inspectPayload: InspectedCardInfo = {
          source: 'RELIC',
          instanceId: relic.instanceId,
          cardId: relic.cardId,
          ownerId: playerId,
        };

        return (
          <div key={relic.instanceId} className="relative">
            <PlacementLanding animate={landingId === relic.instanceId}>
              <motion.button
                type="button"
                layout
                initial={false}
                animate={{
                  scale: 1,
                  opacity: relic.tapped ? 0.8 : 1,
                  rotate: relic.tapped ? 10 : 0,
                }}
                data-board-side={playerId}
                data-slot-kind="RELIC"
                data-slot-index={slotIndex}
                data-relic-id={relic.instanceId}
                data-target-kind="RELIC"
                data-target-id={relic.instanceId}
                onClick={(e) => {
                  e.stopPropagation();
                  if (canActivate) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onActivateRelic?.(relic, {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2,
                    });
                    return;
                  }
                  if (touchFirst) {
                    onInspectRelic?.(inspectPayload);
                  }
                }}
                onMouseEnter={() => {
                  if (!touchFirst) {
                    onHoverCard?.({ cardId: relic.cardId, instanceId: relic.instanceId });
                  }
                }}
                onMouseLeave={() => {
                  if (!touchFirst) {
                    onHoverCard?.(null);
                  }
                }}
                title={`${cardDef.name} (${cardDef.nameEn}) — ${cardDef.description}`}
                aria-label={`Relic ${cardDef.name}${canActivate ? ' (กดเพื่อใช้สกิล)' : ''}`}
                className={`relative ${slotSize} rounded-lg overflow-hidden border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  canActivate
                    ? 'border-sky-300 relic-activatable-glow cursor-pointer hover:-translate-y-0.5'
                    : touchFirst
                    ? 'border-amber-500/75 cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.65)]'
                    : 'border-amber-500/75 cursor-default shadow-[0_4px_12px_rgba(0,0,0,0.65)]'
                }`}
              >
                <CardArtSvg art={cardDef.art} cardId={cardDef.id} className="w-full h-full" />

                {/* Metallic Relic Frame Rim */}
                <div className="pointer-events-none absolute inset-0 border border-white/15 rounded-md" />

                {/* Aura / Activated badge */}
                {canActivate ? (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-sky-500 border border-white text-white flex items-center justify-center shadow">
                    <Zap className="w-2.5 h-2.5" />
                  </span>
                ) : hasAura ? (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-amber-950/90 border border-amber-300/70 text-amber-300 flex items-center justify-center">
                    <Flame className="w-2 h-2" />
                  </span>
                ) : null}

                {/* Tapped / Used indicator */}
                {isUsed && (
                  <span
                    title={relic.tapped ? 'แท็ปแล้ว' : 'ใช้สกิลเทิร์นนี้แล้ว'}
                    className="absolute top-0.5 left-0.5 px-1 py-0 rounded bg-stone-950/90 border border-stone-400/70 text-[8px] font-bold text-stone-200 flex items-center gap-0.5"
                  >
                    <RotateCw className="w-2 h-2" />
                  </span>
                )}

                {/* Relic Name Strip */}
                <div className="absolute inset-x-0 bottom-0 bg-black/80 px-0.5 py-0.5 text-center border-t border-amber-400/35">
                  <span className="block text-[8px] font-bold text-amber-100 truncate">
                    {cardDef.name}
                  </span>
                </div>
              </motion.button>
            </PlacementLanding>

            {touchFirst && canActivate && onInspectRelic && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectRelic(inspectPayload);
                }}
                aria-label={`ดูรายละเอียด Relic ${cardDef.name}`}
                className="absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full bg-stone-950/95 border border-amber-300/80 text-amber-200 flex items-center justify-center shadow"
              >
                <Eye className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
