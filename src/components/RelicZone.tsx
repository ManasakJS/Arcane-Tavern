import React from 'react';
import { motion } from 'framer-motion';
import { RotateCw, Sparkles, Shield, Flame, Zap } from 'lucide-react';
import type { GameState, PlayerId, RelicInstance } from '@/engine/types';
import { canActivateAbility, getCardDef, MAX_RELIC_SLOTS } from '@/engine';
import type { HoveredCardInfo } from '@/store/useGameStore';
import type { Point } from '@/vfx';
import { CardArtSvg } from './CardArtSvg';

export interface RelicZoneProps {
  playerId: PlayerId;
  relics: (RelicInstance | null)[];
  gameState: GameState;
  isHumanPriority: boolean;
  validSlotPicks?: number[];
  onPickRelicSlot?: (slotIndex: number) => void;
  onActivateRelic?: (relic: RelicInstance, origin: Point) => void;
  onHoverCard?: (info: HoveredCardInfo | null) => void;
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
}) => {
  const isPlayerSide = playerId === 'player';

  return (
    <div
      data-board-side={playerId}
      className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-black/35 border border-amber-500/25 backdrop-blur-sm"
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
                className="w-12 h-14 rounded-lg border-2 border-dashed border-emerald-300 bg-emerald-950/55 slot-pick-glow flex flex-col items-center justify-center text-emerald-100 hover:scale-105 transition-transform cursor-pointer"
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
              className="w-12 h-14 rounded-lg border border-stone-600/45 bg-stone-950/55 shadow-inner flex flex-col items-center justify-center text-stone-600"
            >
              <Shield className="w-3.5 h-3.5 opacity-35" />
              <span className="text-[8px] font-semibold opacity-45 mt-0.5">R{slotIndex + 1}</span>
            </div>
          );
        }

        const cardDef = getCardDef(relic.cardId);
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

        return (
          <motion.button
            key={relic.instanceId}
            type="button"
            layout
            initial={{ scale: 0.7, opacity: 0 }}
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
              if (!canActivate) return;
              const rect = e.currentTarget.getBoundingClientRect();
              onActivateRelic?.(relic, {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              });
            }}
            onMouseEnter={() =>
              onHoverCard?.({ cardId: relic.cardId, instanceId: relic.instanceId })
            }
            onMouseLeave={() => onHoverCard?.(null)}
            title={`${cardDef.name} (${cardDef.nameEn}) — ${cardDef.description}`}
            aria-label={`Relic ${cardDef.name}${canActivate ? ' (กดเพื่อใช้สกิล)' : ''}`}
            className={`relative w-12 h-14 rounded-lg overflow-hidden border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              canActivate
                ? 'border-sky-300 relic-activatable-glow cursor-pointer hover:-translate-y-0.5'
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
        );
      })}
    </div>
  );
};
