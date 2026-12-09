import React, { useEffect, useRef } from 'react';
import {
  Cog,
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
  getValidTargetsForRequirement,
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

const RESOURCE_STYLE: Record<ManaColor, string> = {
  YELLOW: 'border-yellow-400/70 bg-yellow-950/80 text-yellow-200',
  WHITE: 'border-amber-200/70 bg-slate-800/85 text-amber-100',
  BLUE: 'border-sky-400/70 bg-sky-950/80 text-sky-200',
  BLACK: 'border-purple-400/70 bg-purple-950/80 text-purple-200',
  RED: 'border-red-400/70 bg-red-950/80 text-red-200',
  GREEN: 'border-emerald-400/70 bg-emerald-950/80 text-emerald-200',
  GRAY: 'border-slate-400/70 bg-slate-900/85 text-slate-200',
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

      const meta = getResourceMeta(curr.color);
      const validTargets = getValidTargetsForRequirement(
        useGameStore.getState().gameState ?? gameState,
        'player',
        meta.targetRequirement,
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

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      aria-label="แถบทรัพยากรจากสุสาน (Graveyard Resources)"
      className={`tavern-counter items-center rounded-xl bg-slate-950/85 border border-purple-400/35 backdrop-blur-md shadow-md ${
        inSideRail ? 'grid grid-cols-4 gap-0.5 px-0.5 py-0.5' : compact ? 'flex flex-wrap gap-1 px-1.5 py-0.5' : 'flex flex-wrap gap-1 px-2 py-1'
      }`}
    >
      {!inSideRail && (
        <span className="hidden xl:inline-block text-[9px] font-bold uppercase tracking-wider text-purple-200/75 pr-1.5 border-r border-purple-400/25">
          สุสาน+
        </span>
      )}

      {MANA_COLOR_ORDER.map((color) => {
        const meta = getResourceMeta(color);
        const count = player.resources[color] ?? 0;
        const usesUsed = player.resourceUsesThisTurn[color] ?? 0;
        const check = canUseGraveyardResource(gameState, 'player', color);
        const remainingUses = Math.max(0, check.effectiveMaxUses - usesUsed);
        const canActivate =
          isHumanPriority &&
          !isAnimating &&
          interaction.mode === 'IDLE' &&
          check.valid;
        const isSelectedTarget =
          interaction.mode === 'RESOURCE_TARGET' && interaction.color === color;

        const tooltip = [
          `${meta.name} (${meta.nameEn}) — มี ${count} หน่วย`,
          meta.description,
          `ใช้ ${check.effectiveCost} หน่วย | เหลือสิทธิ์เทิร์นนี้ ${remainingUses}/${check.effectiveMaxUses}`,
          !check.valid && check.reason ? `สถานะ: ${check.reason}` : null,
        ]
          .filter(Boolean)
          .join('\n');

        return (
          <button
            key={color}
            type="button"
            disabled={!canActivate && !isSelectedTarget}
            title={tooltip}
            aria-label={`${meta.name} (${meta.nameEn}) มี ${count} ใช้ ${check.effectiveCost} เหลือ ${remainingUses}/${check.effectiveMaxUses}`}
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
            className={`group relative flex items-center rounded-lg border transition-all tabular-nums ${
              inSideRail ? 'min-h-[22px] justify-center gap-0.5 text-[9px]' : compact ? 'gap-1 px-1.5 py-0.5 text-[9px]' : 'gap-1 px-2 py-0.5 text-[10px]'
            } ${
              isSelectedTarget
                ? 'border-cyan-300 bg-cyan-950/90 text-cyan-100 ring-2 ring-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.85)] cursor-pointer'
                : canActivate
                ? `${RESOURCE_STYLE[color]} ring-1 ring-amber-300/75 shadow-[0_0_10px_rgba(251,191,36,0.35)] hover:-translate-y-0.5 hover:brightness-110 cursor-pointer`
                : count > 0
                ? `${RESOURCE_STYLE[color]} opacity-70 cursor-not-allowed`
                : 'border-stone-700/60 bg-stone-900/65 text-stone-400/70 opacity-60 cursor-not-allowed'
            }`}
          >
            <span className={inSideRail ? 'flex-shrink-0 [&>svg]:size-2.5' : 'flex-shrink-0'}>{RESOURCE_ICON[color]}</span>
            {!inSideRail && <span className="font-bold hidden md:inline">{meta.name}</span>}
            <span className="font-display font-black">{count}</span>
            {!inSideRail && (
              <span className="text-[8px] opacity-80 hidden sm:inline">/{check.effectiveCost}</span>
            )}
            {canActivate && !inSideRail && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};
