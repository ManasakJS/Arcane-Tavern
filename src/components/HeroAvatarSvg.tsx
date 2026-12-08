import React from 'react';
import type { HeroClass } from '@/engine/types';

interface HeroAvatarSvgProps {
  heroClass: HeroClass;
  isAi?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<HeroAvatarSvgProps['size']>, string> = {
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
};

const FRAME_CLASSES: Record<HeroClass, string> = {
  MAGE: 'border-sky-400/85 bg-gradient-to-br from-[#1e1b4b] via-[#3b0764] to-[#7f1d1d] shadow-[0_0_16px_rgba(96,165,250,0.45)]',
  WARRIOR:
    'border-amber-400/90 bg-gradient-to-br from-[#27272a] via-[#7f1d1d] to-[#92400e] shadow-[0_0_16px_rgba(245,158,11,0.45)]',
  PRIEST:
    'border-yellow-300/90 bg-gradient-to-br from-[#422006] via-[#854d0e] to-[#fef08a]/30 shadow-[0_0_16px_rgba(253,224,71,0.45)]',
};

export const HeroAvatarSvg: React.FC<HeroAvatarSvgProps> = ({
  heroClass,
  isAi = false,
  size = 'md',
  className = '',
}) => {
  return (
    <div
      className={`relative rounded-full overflow-hidden border-2 flex-shrink-0 flex items-center justify-center select-none ${
        SIZE_CLASSES[size]
      } ${FRAME_CLASSES[heroClass]} ${
        isAi ? 'ring-2 ring-rose-400/50' : ''
      } ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
        aria-hidden="true"
      >
        {heroClass === 'MAGE' && (
          <g>
            {/* Arcane Rune Ring */}
            <circle
              cx="50"
              cy="50"
              r="41"
              fill="none"
              stroke="#60a5fa"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
            {/* Hooded Pyromancer Silhouette */}
            <path
              d="M22 86 C26 62 34 52 50 50 C66 52 74 62 78 86 Z"
              fill="#312e81"
              stroke="#93c5fd"
              strokeWidth="2"
            />
            <path
              d="M32 54 C30 34 40 18 50 16 C60 18 70 34 68 54 C62 60 38 60 32 54 Z"
              fill="#1e1b4b"
              stroke="#a5b4fc"
              strokeWidth="2"
            />
            {/* Glowing Eyes */}
            <circle cx="43" cy="42" r="2.6" fill="#38bdf8" />
            <circle cx="57" cy="42" r="2.6" fill="#38bdf8" />
            {/* Floating Arcane Flame Orb */}
            <path
              d="M78 24 C83 30 85 37 80 42 C75 45 70 40 72 34 C73 30 76 27 78 24 Z"
              fill="#f97316"
              stroke="#fde047"
              strokeWidth="1.5"
            />
            <circle cx="23" cy="30" r="3" fill="#60a5fa" />
          </g>
        )}

        {heroClass === 'WARRIOR' && (
          <g>
            {/* Crossed Sword Behind */}
            <path d="M22 76 L76 22" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
            <path d="M78 76 L24 22" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
            {/* Horned-Helm Warlord */}
            <path
              d="M28 40 C16 32 18 18 28 16 C28 24 32 28 38 30"
              fill="#e2e8f0"
              stroke="#fbbf24"
              strokeWidth="1.8"
            />
            <path
              d="M72 40 C84 32 82 18 72 16 C72 24 68 28 62 30"
              fill="#e2e8f0"
              stroke="#fbbf24"
              strokeWidth="1.8"
            />
            <path
              d="M34 32 H66 L70 58 L50 76 L30 58 Z"
              fill="#475569"
              stroke="#fbbf24"
              strokeWidth="2.5"
            />
            {/* Helm Crest & Visor */}
            <path d="M50 18 L55 32 H45 Z" fill="#ef4444" stroke="#fde047" strokeWidth="1.5" />
            <rect x="36" y="44" width="28" height="7" rx="2" fill="#0f172a" />
            <circle cx="43" cy="47.5" r="2.2" fill="#f87171" />
            <circle cx="57" cy="47.5" r="2.2" fill="#f87171" />
            {/* Pauldrons */}
            <path d="M18 88 C22 70 36 66 50 66 C64 66 78 70 82 88 Z" fill="#7f1d1d" stroke="#fbbf24" strokeWidth="2" />
          </g>
        )}

        {heroClass === 'PRIEST' && (
          <g>
            {/* Radiant Light Beams */}
            <path
              d="M50 10 L54 24 H46 Z M16 50 L28 46 V54 Z M84 50 L72 46 V54 Z M24 24 L35 31 L31 35 Z M76 24 L69 35 L65 31 Z"
              fill="#fef08a"
              fillOpacity="0.8"
            />
            {/* Golden Halo */}
            <circle
              cx="50"
              cy="34"
              r="18"
              fill="none"
              stroke="#fde047"
              strokeWidth="3"
            />
            {/* Cleric Robe & Head */}
            <path
              d="M22 88 C26 64 36 56 50 56 C64 56 74 64 78 88 Z"
              fill="#fef3c7"
              stroke="#eab308"
              strokeWidth="2"
            />
            <circle cx="50" cy="41" r="11" fill="#fde68a" stroke="#ca8a04" strokeWidth="2" />
            {/* Sun Staff */}
            <line x1="76" y1="26" x2="76" y2="86" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="76" cy="24" r="6" fill="#fef08a" stroke="#ffffff" strokeWidth="1.5" />
          </g>
        )}
      </svg>
    </div>
  );
};
