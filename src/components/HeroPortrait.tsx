import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Shield, Sun, ShieldAlert } from 'lucide-react';
import type { HeroClass, HeroState, PlayerId, TargetRef } from '@/engine/types';
import { getHeroClassDef } from '@/engine/index';
import { vfxBus } from '@/vfx';
import { useGameStore, type FloatingIndicator } from '@/store/useGameStore';
import { HeroAvatarSvg } from './HeroAvatarSvg';

interface HeroPortraitProps {
  playerId: PlayerId;
  hero: HeroState;
  deckCount: number;
  handCount: number;
  isActiveTurn: boolean;
  isTargetable: boolean;
  canUseHeroPower?: boolean;
  isHeroPowerActive?: boolean;
  floatingIndicators: FloatingIndicator[];
  onHeroClick: () => void;
  onHeroPowerClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const HERO_POWER_ICON: Record<HeroClass, React.ReactNode> = {
  MAGE: <Flame className="w-3 h-3 text-orange-300" />,
  WARRIOR: <Shield className="w-3 h-3 text-slate-200" />,
  PRIEST: <Sun className="w-3 h-3 text-yellow-200" />,
};

const HERO_POWER_SUBTITLE: Record<HeroClass, string> = {
  MAGE: 'ยิง 1 ดาเมจ',
  WARRIOR: 'เกราะ +2',
  PRIEST: 'ฟื้นฟู 2 HP',
};

function isTargetRefInList(validTargets: TargetRef[], candidate: TargetRef): boolean {
  return validTargets.some((t) => {
    if (t.kind !== candidate.kind) return false;
    return t.kind === 'HERO' && candidate.kind === 'HERO'
      ? t.playerId === candidate.playerId
      : t.kind === 'MINION' && candidate.kind === 'MINION'
      ? t.instanceId === candidate.instanceId
      : false;
  });
}

export const HeroPortrait: React.FC<HeroPortraitProps> = ({
  playerId,
  hero,
  deckCount,
  handCount,
  isActiveTurn,
  isTargetable,
  canUseHeroPower = false,
  isHeroPowerActive = false,
  floatingIndicators,
  onHeroClick,
  onHeroPowerClick,
}) => {
  const isAi = playerId === 'ai';
  const isDamaged = hero.hp < hero.maxHp;
  const isLowHp = hero.hp <= 10;

  const classDef = getHeroClassDef(hero.heroClass);
  const hpDef = classDef.heroPower;
  const displayTitle = isAi ? classDef.aiTitle : `ผู้ท้าชิง (${classDef.name})`;

  const selectHeroPower = useGameStore((s) => s.selectHeroPower);
  const commitTarget = useGameStore((s) => s.commitTarget);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const setPointerPos = useGameStore((s) => s.setPointerPos);

  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  const handleHeroPowerPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isAi || e.button !== 0 || !canUseHeroPower) return;
    // Targetless Hero Power (e.g. Warrior Armor Up) casts immediately via click
    if (hpDef.targetRequirement === 'NONE') return;

    e.stopPropagation();
    dragCleanupRef.current?.();

    const rect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    const startX = e.clientX;
    const startY = e.clientY;
    let lastX = startX;
    let lastY = startY;
    let lastTrailAt = 0;
    let isDragging = false;

    const handlePointerMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!isDragging && dist >= 10) {
        isDragging = true;
        if (useGameStore.getState().interaction.mode !== 'HERO_POWER_TARGET') {
          selectHeroPower(origin);
        }
      }

      if (isDragging) {
        setPointerPos({ x: ev.clientX, y: ev.clientY });
        const now = performance.now();
        if (now - lastTrailAt >= 30) {
          vfxBus.emit({
            type: 'DRAG_TRAIL',
            at: { x: ev.clientX, y: ev.clientY },
            vx: ev.clientX - lastX,
            vy: ev.clientY - lastY,
            element: hpDef.vfxElement,
          });
          lastTrailAt = now;
        }
      }

      lastX = ev.clientX;
      lastY = ev.clientY;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      cleanup();
      if (!isDragging) return;

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);

      const currentInteraction = useGameStore.getState().interaction;
      const targets =
        currentInteraction.mode === 'HERO_POWER_TARGET'
          ? currentInteraction.validTargets
          : [];
      const elements = document.elementsFromPoint(ev.clientX, ev.clientY);

      let matchedTarget: TargetRef | null = null;
      for (const el of elements) {
        const kind = el.getAttribute('data-target-kind');
        const targetId = el.getAttribute('data-target-id');
        if (kind === 'HERO' && (targetId === 'player' || targetId === 'ai')) {
          const candidate: TargetRef = { kind: 'HERO', playerId: targetId };
          if (isTargetRefInList(targets, candidate)) {
            matchedTarget = candidate;
            break;
          }
        } else if (kind === 'MINION' && targetId) {
          const candidate: TargetRef = { kind: 'MINION', instanceId: targetId };
          if (isTargetRefInList(targets, candidate)) {
            matchedTarget = candidate;
            break;
          }
        }
      }

      if (matchedTarget) {
        commitTarget(matchedTarget);
      } else {
        cancelInteraction();
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  return (
    <div className="relative flex items-center gap-3">
      {/* Hero Crest Button */}
      <button
        type="button"
        data-target-kind="HERO"
        data-target-id={playerId}
        onClick={onHeroClick}
        aria-label={`${displayTitle} HP ${hero.hp}/${hero.maxHp}${
          hero.armor > 0 ? ` เกราะ ${hero.armor}` : ''
        }`}
        className={`relative flex items-center gap-2.5 px-3 py-1.5 rounded-2xl border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright ${
          isTargetable
            ? 'border-red-400 bg-red-950/60 targetable-glow cursor-pointer hover:scale-105'
            : isActiveTurn
            ? 'border-tavern-gold-bright bg-tavern-wood-light/90 shadow-tavern-glow'
            : 'border-tavern-gold/55 bg-tavern-wood/90'
        } ${!isTargetable ? 'cursor-default' : ''}`}
      >
        {/* Illustrated Class Avatar */}
        <HeroAvatarSvg heroClass={hero.heroClass} isAi={isAi} size="md" />

        {/* Name & Meta */}
        <div className="text-left min-w-[116px]">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-tavern-parchment leading-none">
              {displayTitle}
            </span>
            {isActiveTurn && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[10px] text-tavern-parchment/70">
            <span>มือ: {handCount}</span>
            <span>•</span>
            <span className={deckCount === 0 ? 'text-rose-400 font-bold flex items-center gap-0.5' : ''}>
              {deckCount === 0 && <ShieldAlert className="w-3 h-3 inline" />}
              เด็ค: {deckCount}
            </span>
          </div>
        </div>

        {/* Blood-Drop HP Badge + Silver Shield Armor Badge */}
        <div className="ml-1 flex items-center gap-1.5">
          <div
            className={`w-10 h-10 rounded-full border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-base shadow-lg ${
              isLowHp
                ? 'bg-gradient-to-br from-red-500 to-red-900 text-white animate-pulse'
                : isDamaged
                ? 'bg-gradient-to-br from-rose-600 to-red-950 text-rose-100'
                : 'bg-gradient-to-br from-rose-700 to-red-950 text-white'
            }`}
          >
            {hero.hp}
          </div>

          <AnimatePresence>
            {hero.armor > 0 && (
              <motion.div
                key={hero.armor}
                initial={{ scale: 0.55, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                title={`เกราะป้องกัน (Armor): ${hero.armor}`}
                aria-label={`เกราะ ${hero.armor}`}
                className="relative w-9 h-10 flex items-center justify-center"
              >
                <div
                  className="absolute inset-0 bg-gradient-to-b from-slate-200 via-slate-400 to-slate-700 border border-white/80 shadow-[0_2px_10px_rgba(148,163,184,0.75)]"
                  style={{
                    clipPath:
                      'polygon(50% 0%, 96% 16%, 90% 72%, 50% 100%, 10% 72%, 4% 16%)',
                  }}
                />
                <span className="relative z-10 font-display font-extrabold text-sm text-slate-950 drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                  {hero.armor}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Floating Damage / Heal / Armor Numbers */}
        <AnimatePresence>
          {floatingIndicators.map((ind) => (
            <motion.div
              key={ind.id}
              initial={{ opacity: 1, y: 0, scale: 0.75 }}
              animate={{ opacity: 0, y: -32, scale: 1.25 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8 }}
              className={`pointer-events-none absolute right-2 -top-2 z-40 px-2.5 py-0.5 rounded-full font-display font-extrabold text-sm shadow-lg border ${
                ind.kind === 'damage'
                  ? 'bg-red-700/95 text-white border-red-300'
                  : ind.kind === 'armor'
                  ? 'bg-slate-600/95 text-sky-100 border-slate-200'
                  : 'bg-emerald-700/95 text-white border-emerald-300'
              }`}
            >
              {ind.kind === 'damage'
                ? `-${ind.amount}`
                : ind.kind === 'armor'
                ? `+${ind.amount} เกราะ`
                : `+${ind.amount}`}
            </motion.div>
          ))}
        </AnimatePresence>
      </button>

      {/* Hero Power Button */}
      {!isAi ? (
        <button
          type="button"
          data-hero-power-owner={playerId}
          disabled={!canUseHeroPower && !isHeroPowerActive}
          onPointerDown={handleHeroPowerPointerDown}
          onClick={(e) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            onHeroPowerClick?.(e);
          }}
          title={`${hpDef.name} (${hpDef.cost} มานา): ${hpDef.description}`}
          aria-label={`${hpDef.name}: ใช้ ${hpDef.cost} มานา ${hpDef.description}`}
          className={`relative flex items-center gap-2 px-2.5 py-1.5 rounded-xl border-2 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright ${
            isHeroPowerActive
              ? 'border-sky-300 bg-sky-900/80 ring-2 ring-sky-400 shadow-arcane-glow'
              : canUseHeroPower
              ? `border-emerald-400 bg-gradient-to-b from-[#2b344d] to-[#181f33] playable-glow ${
                  hpDef.targetRequirement === 'NONE'
                    ? 'cursor-pointer'
                    : 'cursor-grab active:cursor-grabbing'
                } hover:brightness-110`
              : 'border-tavern-gold/35 bg-tavern-wood/70 opacity-60 cursor-not-allowed'
          }`}
        >
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-indigo-700 border border-tavern-gold-bright flex items-center justify-center text-white font-display font-bold text-xs shadow">
            {hpDef.cost}
          </div>
          <div className="leading-tight">
            <div className="text-[11px] font-bold text-tavern-parchment flex items-center gap-1">
              {HERO_POWER_ICON[hero.heroClass]}
              <span>{hpDef.name}</span>
            </div>
            <div className="text-[10px] text-sky-200/80">
              {hero.heroPowerUsed ? 'ใช้แล้วเทิร์นนี้' : HERO_POWER_SUBTITLE[hero.heroClass]}
            </div>
          </div>
        </button>
      ) : (
        <div
          data-hero-power-owner={playerId}
          className={`px-2.5 py-1.5 rounded-xl border border-tavern-gold/30 bg-tavern-wood/60 text-[10px] text-tavern-parchment/70 ${
            hero.heroPowerUsed ? 'opacity-50' : ''
          }`}
          title={`${hpDef.name} (${hpDef.cost} มานา): ${hpDef.description}`}
        >
          {hpDef.name}: {hero.heroPowerUsed ? 'ใช้แล้ว' : 'พร้อม'}
        </div>
      )}
    </div>
  );
};
