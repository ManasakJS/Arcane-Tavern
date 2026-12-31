import {hasHydraQueenAura} from '@/engine/greenHydraQueen';
import { useLocale } from '../i18n/Locale';
import React, { useEffect, useRef } from 'react';
import './GraveyardResourceBar.css';
import {
  Cog,
  Crosshair,
  Droplet,
  Flame,
  Hourglass,
  Leaf,
  Skull,
  Sparkles,
} from '@/components/ArcaneIcons';
import type { GameState, ManaColor, TargetRef } from '@/engine/types';
import {
  canUseGraveyardResource,
  getResourceMeta,
  waterDropAppliesWet,
  flameAppliesBurn,
  getValidGraveyardResourceTargets,
  MANA_COLOR_ORDER,
} from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import { vfxBus, type Point } from '@/vfx';

export interface GraveyardResourceBarProps {
  gameState: GameState;
  isHumanPriority: boolean;
  compact?: boolean;
  inSideRail?: boolean;
}

const RESOURCE_ICON: Record<ManaColor, React.ReactNode> = {
  YELLOW: <Cog className="w-3.5 h-3.5" />,
  WHITE: <Sparkles className="w-3.5 h-3.5" />,
  BLUE: <Droplet className="w-3.5 h-3.5" />,
  BLACK: <Skull className="w-3.5 h-3.5" />,
  RED: <Flame className="w-3.5 h-3.5" />,
  GREEN: <Leaf className="w-3.5 h-3.5" />,
  GRAY: <Hourglass className="w-3.5 h-3.5" />,
};

interface ResourceDragState {
  color: ManaColor;
  startX: number;
  startY: number;
  origin: Point;
  isDragging: boolean;
}

function isTargetRefInList(list: TargetRef[], candidate: TargetRef): boolean {
  return list.some((t) => {
    if (t.kind !== candidate.kind) return false;
    return t.kind === 'HERO' && candidate.kind === 'HERO'
      ? t.playerId === candidate.playerId
      : t.kind === 'MINION' && candidate.kind === 'MINION'
      ? t.instanceId === candidate.instanceId
      : false;
  });
}

export const GraveyardResourceBar: React.FC<GraveyardResourceBarProps> = ({
  gameState,
  isHumanPriority,
  compact = false,
  inSideRail = false,
}) => {
  const { t } = useLocale();
  const isAnimating = useGameStore((s) => s.isAnimating);
  const interaction = useGameStore((s) => s.interaction);
  const useGraveyardResource = useGameStore((s) => s.useGraveyardResource);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const setPointerPos = useGameStore((s) => s.setPointerPos);

  const dragRef = useRef<ResourceDragState | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const player = gameState.players.player;

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    color: ManaColor,
    canActivate: boolean,
    requiresTarget: boolean,
  ) => {
    if (e.button !== 0 || !canActivate || !requiresTarget) return;
    e.stopPropagation();
    cleanupRef.current?.();

    const rect = e.currentTarget.getBoundingClientRect();
    const origin: Point = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };

    dragRef.current = {
      color,
      startX: e.clientX,
      startY: e.clientY,
      origin,
      isDragging: false,
    };

    const onMove = (ev: PointerEvent) => {
      const curr = dragRef.current;
      if (!curr) return;
      const dist = Math.hypot(ev.clientX - curr.startX, ev.clientY - curr.startY);
      if (!curr.isDragging && dist >= 10) {
        curr.isDragging = true;
        useGraveyardResource(curr.color, { origin: curr.origin });
      }
      if (curr.isDragging) {
        setPointerPos({ x: ev.clientX, y: ev.clientY });
        vfxBus.emit({
          type: 'DRAG_TRAIL',
          at: { x: ev.clientX, y: ev.clientY },
          vx: 0,
          vy: 0,
          element: color === 'RED' ? 'fire' : color === 'BLUE' ? 'frost' : 'nature',
        });
      }
    };

    const onUp = (ev: PointerEvent) => {
      const curr = dragRef.current;
      dragRef.current = null;
      cleanup();

      if (!curr || !curr.isDragging) return;

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      const validTargets = getValidGraveyardResourceTargets(
        useGameStore.getState().gameState ?? gameState,
        'player',
        curr.color,
      );

      const elements = document.elementsFromPoint(ev.clientX, ev.clientY);
      let matched: TargetRef | null = null;
      for (const el of elements) {
        const kind = el.getAttribute('data-target-kind');
        const targetId = el.getAttribute('data-target-id');
        if (kind === 'MINION' && targetId) {
          const cand: TargetRef = { kind: 'MINION', instanceId: targetId };
          if (isTargetRefInList(validTargets, cand)) {
            matched = cand;
            break;
          }
        } else if (kind === 'HERO' && (targetId === 'player' || targetId === 'ai')) {
          const cand: TargetRef = { kind: 'HERO', playerId: targetId };
          if (isTargetRefInList(validTargets, cand)) {
            matched = cand;
            break;
          }
        }
      }

      if (matched) {
        commitTarget(matched);
      } else {
        cancelInteraction();
      }
    };

    const onCancel = () => {
      const curr = dragRef.current;
      dragRef.current = null;
      cleanup();
      if (curr?.isDragging) {
        cancelInteraction();
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      cleanupRef.current = null;
    };

    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const slots = MANA_COLOR_ORDER.map((color) => {
    const meta = color==='BLACK'&&player.manorBloodContract?{...getResourceMeta(color),name:'เลือด',nameEn:'Blood',description:'จ่ายเลือด 2 มอบ Blood Mark 1 ให้ศัตรู 1 เป้าหมาย ใช้ได้ 2 ครั้งต่อเทิร์น',accentColor:'#dc2626'}:getResourceMeta(color);
    const count = player.resources[color] ?? 0;
    const usesUsed = player.resourceUsesThisTurn[color] ?? 0;
    const check = canUseGraveyardResource(gameState, 'player', color);
    const remainingUses = Math.max(0, check.effectiveMaxUses - usesUsed);
    const canActivate = isHumanPriority && !isAnimating && interaction.mode === 'IDLE' && check.valid;
    const isSelectedTarget = interaction.mode === 'RESOURCE_TARGET' && interaction.color === color;
    return { color, meta, count, check, remainingUses, canActivate, isSelectedTarget };
  });
  const selecting = slots.some((slot) => slot.isSelectedTarget);
  const available = slots.some((slot) => slot.canActivate);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      role="group"
      aria-label={t("แถบทรัพยากรจากสุสาน (Graveyard Resources)")}
      className={`grave-resource tavern-counter ${inSideRail ? 'grave-resource--rail' : ''} ${compact ? 'grave-resource--compact' : ''}`}
      data-tray-state={selecting ? 'aiming' : available ? 'ready' : 'quiet'}
    >
      <div className="grave-resource__head">
        <span className="grave-resource__title"><Skull aria-hidden="true" />{t("ทรัพยากรสุสาน")}</span>
        <span className="grave-resource__hint" role="status">
          {selecting ? t("เลือกเป้าหมายบนสนาม") : available ? t("แตะตราที่สว่าง") : t("ยังใช้ไม่ได้")}
        </span>
      </div>
      <div className="grave-resource__keys">
      {!slots.some(slot=>slot.count>0)&&<span className="text-xs opacity-65">{t('ยังไม่มีทรัพยากร','No resources')}</span>}
      {slots.filter(slot=>slot.count>0||slot.isSelectedTarget).map(({ color, meta, count, check, remainingUses, canActivate, isSelectedTarget }) => {
        const resourceReason = check.reason
          ? t(check.reason, check.reason.startsWith('ใช้ทรัพยากร ')
            ? `No ${meta.nameEn} uses left this turn.`
            : check.reason.startsWith('ทรัพยากร ')
              ? `Not enough ${meta.nameEn} (requires ${check.effectiveCost}).`
              : t(check.reason))
          : '';
        const tooltip = [
          t(`${meta.name} (${meta.nameEn}) — มี ${count} หน่วย`, `${meta.nameEn} — ${count} available`),
          color === 'RED' && player.flameUpgradedForMatch
            ? t(
                'อัปเกรด Flame: มอบ Burn 1 Stack แทนดาเมจ ใช้ได้ 3 ครั้งต่อเทิร์น เล็งฮีโร่ฝ่ายตรงข้ามได้ทุกครั้ง',
                'Upgraded Flame: Apply 1 Burn instead of damage. Use up to three times per turn, with no separate enemy hero limit.',
              )
            : color === 'BLUE' && waterDropAppliesWet(gameState,'player')
              ? t('มอบ Wet 1 ให้ครีเชอร์ศัตรู 1 ตัว', 'Apply 1 Wet to an enemy creature.')
              : color==='GREEN' && hasHydraQueenAura(gameState,'player')
                ? t('ปุ๋ย 2 หน่วยเรียกไฮดร้าหนึ่งหัว 1/1 หรือเมื่อสนามเต็มมอบ +1/+1 แก่ไฮดร้าแบบสุ่ม ใช้ได้ 3 ครั้งต่อเทิร์น', 'Spend 2 Fertilizer to summon a 1/1 Hydra, or buff a random allied Hydra +1/+1 if full, up to three times per turn.')
                : t(meta.description),
          color === 'RED' && !player.flameUpgradedForMatch && flameAppliesBurn(gameState, 'player') ? t('จอมเวทเพลิงไฟ: ให้ Burn 1 Stack แทนดาเมจ', 'Flame Wizard: Apply one Burn stack instead of damage.') : null,
          t(`ใช้ ${check.effectiveCost} หน่วย | เหลือสิทธิ์เทิร์นนี้ ${remainingUses}/${check.effectiveMaxUses}`, `Cost: ${check.effectiveCost}. Uses left this turn: ${remainingUses}/${check.effectiveMaxUses}`),
          !check.valid && check.reason ? t(`สถานะ: ${check.reason}`, `Status: ${resourceReason}`) : null,
        ]
          .filter(Boolean)
          .join('\n');

        return (
          <button
            key={color}
            type="button"
            disabled={!canActivate && !isSelectedTarget}
            title={tooltip}
            aria-label={t(`${isSelectedTarget ? 'ยกเลิกเลือกเป้าหมาย: ' : canActivate ? 'ใช้ ' : ''}${meta.name} (${meta.nameEn}) มี ${count} ใช้ ${check.effectiveCost} เหลือ ${remainingUses}/${check.effectiveMaxUses} ครั้ง`, `${isSelectedTarget ? 'Cancel targeting: ' : canActivate ? 'Use ' : ''}${meta.nameEn}. Available: ${count}. Cost: ${check.effectiveCost}. Uses left: ${remainingUses}/${check.effectiveMaxUses}.`)}
            aria-pressed={isSelectedTarget}
            onPointerDown={(e) =>
              handlePointerDown(e, color, canActivate, check.requiresTarget)
            }
            onClick={(e) => {
              e.stopPropagation();
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              if (isSelectedTarget) {
                cancelInteraction();
                return;
              }
              if (!canActivate) return;
              const rect = e.currentTarget.getBoundingClientRect();
              useGraveyardResource(color, {
                origin: {
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                },
              });
            }}
            className="grave-resource__key"
            data-resource-color={color}
            data-resource-state={isSelectedTarget ? 'aiming' : canActivate ? 'ready' : 'quiet'}
          >
            <span className="grave-resource__seal" aria-hidden="true">{RESOURCE_ICON[color]}</span>
            <span className="grave-resource__label" aria-hidden="true">
              <span className="grave-resource__name">{t(meta.name, meta.nameEn)}</span>
              <span className="grave-resource__amount"><b>{count}</b><span>/{check.effectiveCost}</span></span>
            </span>
            {(canActivate || isSelectedTarget) && (
              <span className="grave-resource__action" aria-hidden="true">
                {isSelectedTarget ? <Crosshair /> : t("ใช้")}
              </span>
            )}
          </button>
        );
      })}
      </div>
    </div>
  );
};
