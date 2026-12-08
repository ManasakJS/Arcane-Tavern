import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert } from 'lucide-react';
import type { HeroState, PlayerId } from '@/engine/types';
import { getColorDef } from '@/engine/index';
import type { FloatingIndicator } from '@/store/useGameStore';
import { HeroAvatarSvg } from './HeroAvatarSvg';

interface HeroPortraitProps {
  playerId: PlayerId;
  hero: HeroState;
  deckCount: number;
  handCount: number;
  isActiveTurn: boolean;
  isTargetable: boolean;
  floatingIndicators: FloatingIndicator[];
  onHeroClick: () => void;
}

export const HeroPortrait: React.FC<HeroPortraitProps> = ({
  playerId,
  hero,
  deckCount,
  handCount,
  isActiveTurn,
  isTargetable,
  floatingIndicators,
  onHeroClick,
}) => {
  const isAi = playerId === 'ai';
  const isDamaged = hero.hp < hero.maxHp;
  const isLowHp = hero.hp <= 7;

  const colorDef = getColorDef(hero.color);
  const displayTitle = isAi ? colorDef.aiTitle : `ผู้ท้าชิง (${colorDef.name})`;

  return (
    <div className="relative flex items-center gap-3">
      {/* Hero Crest Button */}
      <button
        type="button"
        data-target-kind="HERO"
        data-target-id={playerId}
        onClick={onHeroClick}
        aria-label={`${displayTitle} Life ${hero.hp}/${hero.maxHp}`}
        className={`relative flex items-center gap-2.5 px-3 py-1.5 rounded-2xl border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright ${
          isTargetable
            ? 'border-red-400 bg-red-950/60 targetable-glow cursor-pointer hover:scale-105'
            : isActiveTurn
            ? 'border-tavern-gold-bright bg-tavern-wood-light/90 shadow-tavern-glow'
            : 'border-tavern-gold/55 bg-tavern-wood/90'
        } ${!isTargetable ? 'cursor-default' : ''}`}
      >
        {/* Illustrated 5-Color Avatar */}
        <HeroAvatarSvg color={hero.color} isAi={isAi} size="md" />

        {/* Name & Meta */}
        <div className="text-left min-w-[120px]">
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

        {/* Life Badge (20+ Life) */}
        <div
          className={`ml-1 w-10 h-10 rounded-full border-2 border-tavern-gold-bright flex items-center justify-center font-display font-extrabold text-base shadow-lg ${
            isLowHp
              ? 'bg-gradient-to-br from-red-500 to-red-900 text-white animate-pulse'
              : isDamaged
              ? 'bg-gradient-to-br from-rose-600 to-red-950 text-rose-100'
              : 'bg-gradient-to-br from-rose-700 to-red-950 text-white'
          }`}
        >
          {hero.hp}
        </div>

        {/* Floating Damage / Heal Numbers */}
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
                  : 'bg-emerald-700/95 text-white border-emerald-300'
              }`}
            >
              {ind.kind === 'damage' ? `-${ind.amount}` : `+${ind.amount}`}
            </motion.div>
          ))}
        </AnimatePresence>
      </button>
    </div>
  );
};
