import React from 'react';
import type { ManaColor } from '@/engine/types';

interface HeroAvatarSvgProps {
  color: ManaColor;
  isAi?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<HeroAvatarSvgProps['size']>, string> = {
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
};

const FRAME_CLASSES: Record<ManaColor, string> = {
  WHITE:
    'border-amber-200/90 bg-gradient-to-br from-[#422006] via-[#a16207] to-[#fef3c7]/35 shadow-[0_0_16px_rgba(253,230,138,0.45)]',
  BLUE:
    'border-sky-400/90 bg-gradient-to-br from-[#082f49] via-[#1d4ed8] to-[#38bdf8]/40 shadow-[0_0_16px_rgba(56,189,248,0.45)]',
  BLACK:
    'border-purple-400/85 bg-gradient-to-br from-[#181024] via-[#581c87] to-[#7e22ce]/45 shadow-[0_0_16px_rgba(168,85,247,0.45)]',
  RED:
    'border-red-400/90 bg-gradient-to-br from-[#450a0a] via-[#991b1b] to-[#ea580c]/45 shadow-[0_0_16px_rgba(239,68,68,0.45)]',
  GREEN:
    'border-emerald-400/90 bg-gradient-to-br from-[#052e16] via-[#15803d] to-[#22c55e]/40 shadow-[0_0_16px_rgba(34,197,94,0.45)]',
};

export const HeroAvatarSvg: React.FC<HeroAvatarSvgProps> = ({
  color,
  isAi = false,
  size = 'md',
  className = '',
}) => {
  return (
    <div
      className={`relative rounded-full overflow-hidden border-2 flex-shrink-0 flex items-center justify-center select-none ${
        SIZE_CLASSES[size]
      } ${FRAME_CLASSES[color]} ${isAi ? 'ring-2 ring-rose-400/55' : ''} ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
        aria-hidden="true"
      >
        {color === 'WHITE' && (
          <g>
            <circle cx="50" cy="50" r="20" fill="#fef08a" stroke="#fffbeb" strokeWidth="2.5" />
            <path
              d="M50 12 L55 27 H45 Z M50 88 L55 73 H45 Z M12 50 L27 45 V55 Z M88 50 L73 45 V55 Z M23 23 L35 31 L31 35 Z M77 77 L65 69 L69 65 Z M77 23 L69 35 L65 31 Z M23 77 L31 65 L35 69 Z"
              fill="#fde047"
            />
            <circle cx="50" cy="50" r="9" fill="#ffffff" />
          </g>
        )}

        {color === 'BLUE' && (
          <g>
            <circle
              cx="50"
              cy="50"
              r="38"
              fill="none"
              stroke="#7dd3fc"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
            <path
              d="M50 16 C66 36 74 50 70 64 C66 76 58 82 50 82 C42 82 34 76 30 64 C26 50 34 36 50 16 Z"
              fill="#0284c7"
              stroke="#bae6fd"
              strokeWidth="2.5"
            />
            <path
              d="M42 54 Q50 66 58 54"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {color === 'BLACK' && (
          <g>
            <circle cx="50" cy="50" r="36" fill="none" stroke="#c084fc" strokeOpacity="0.4" strokeWidth="2" />
            <path
              d="M32 46 C32 28 42 20 50 20 C58 20 68 28 68 46 C68 56 62 62 58 66 V76 H42 V66 C38 62 32 56 32 46 Z"
              fill="#3b0764"
              stroke="#d8b4fe"
              strokeWidth="2.2"
            />
            <circle cx="42" cy="46" r="4.5" fill="#e879f9" />
            <circle cx="58" cy="46" r="4.5" fill="#e879f9" />
            <path d="M46 68 V76 M50 68 V76 M54 68 V76" stroke="#f3e8ff" strokeWidth="2" />
          </g>
        )}

        {color === 'RED' && (
          <g>
            <path
              d="M50 16 C64 30 76 44 70 64 C65 76 56 82 50 82 C44 82 35 76 30 64 C24 44 38 30 50 16 Z"
              fill="#dc2626"
              stroke="#fde047"
              strokeWidth="2.5"
            />
            <path
              d="M50 34 C58 44 62 54 57 64 C54 70 46 70 43 64 C38 54 42 44 50 34 Z"
              fill="#f97316"
            />
            <circle cx="50" cy="58" r="6" fill="#fef08a" />
          </g>
        )}

        {color === 'GREEN' && (
          <g>
            <path
              d="M50 18 C68 20 78 36 74 52 C70 62 58 64 54 64 V82 H46 V64 C42 64 30 62 26 52 C22 36 32 20 50 18 Z"
              fill="#15803d"
              stroke="#86efac"
              strokeWidth="2.5"
            />
            <circle cx="50" cy="44" r="10" fill="#4ade80" fillOpacity="0.65" />
            <path d="M36 42 L50 30 L64 42" fill="none" stroke="#ecfdf5" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
};
