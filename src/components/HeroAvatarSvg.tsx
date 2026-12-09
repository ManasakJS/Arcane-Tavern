import React, { useId } from 'react';
import type { ManaColor } from '@/engine/types';

interface HeroAvatarSvgProps {
  color: ManaColor;
  isAi?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = { sm: 'w-9 h-9', md: 'w-12 h-12', lg: 'w-16 h-16' };

const CRESTS: Record<ManaColor, { bright: string; ink: string; mid: string; glyph: string }> = {
  YELLOW: {
    bright: '#fef08a', ink: '#422006', mid: '#ca8a04',
    glyph: 'M50 22 72 30 69 55 C67 68 50 78 50 78 C50 78 33 68 31 55 L28 30 Z M50 32v34 M37 46h26',
  },
  WHITE: {
    bright: '#fff1bb', ink: '#403018', mid: '#ad7934',
    glyph: 'M50 23 55 38 68 32 62 45 77 50 62 55 68 68 55 62 50 77 45 62 32 68 38 55 23 50 38 45 32 32 45 38Z M50 42a8 8 0 1 0 0 16 8 8 0 1 0 0-16Z',
  },
  BLUE: {
    bright: '#b2eaff', ink: '#0e2b48', mid: '#2d78a7',
    glyph: 'M50 23C56 35 69 46 69 57a19 19 0 0 1-38 0c0-11 13-22 19-34Z M40 55c-2 9 4 15 11 15-3-4-5-8-4-13-3 1-5 0-7-2Z',
  },
  BLACK: {
    bright: '#e7c7ff', ink: '#2c143d', mid: '#75489b',
    glyph: 'M28 46c0-12 10-22 22-22s22 10 22 22c0 8-4 13-10 17v10H38V63c-6-4-10-9-10-17Z M34 46c0 6 10 8 12 1-4-4-9-5-12-1Z M66 46c0 6-10 8-12 1 4-4 9-5 12-1Z M50 53l-4 7h8Z M45 64v9h3v-9Z M52 64v9h3v-9Z',
  },
  RED: {
    bright: '#ffcb9d', ink: '#451b18', mid: '#ab432c',
    glyph: 'M52 22c4 12 17 19 18 33 1 12-8 20-20 20s-21-8-21-19c0-8 5-13 11-20-1 7 1 10 2 11 6-8 10-15 10-25Z M51 47c3 7 10 10 9 16a10 10 0 0 1-20-1c0-4 4-8 5-9 0 3 1 5 2 6 3-5 4-8 4-12Z',
  },
  GREEN: {
    bright: '#c8f5b5', ink: '#183624', mid: '#488757',
    glyph: 'M50 23 66 43h-7l13 15H55v10l10 5H35l10-5V58H28l13-15h-7Z M50 39l-4 8h3v6h2v-6h3Z',
  },
  GRAY: {
    bright: '#e2e8f0', ink: '#0f172a', mid: '#475569',
    glyph: 'M33 24 H67 L52 50 L67 76 H33 L48 50 Z M40 31 H60 L50 46 Z M40 69 H60 L50 56 Z',
  },
};

export const HeroAvatarSvg: React.FC<HeroAvatarSvgProps> = ({
  color,
  isAi = false,
  size = 'md',
  className = '',
}) => {
  const id = useId();
  const { bright, ink, mid, glyph } = CRESTS[color];
  return (
    <span className={`relative block shrink-0 rounded-full select-none ${SIZE_CLASSES[size]} ${className}`}>
      <svg viewBox="0 0 100 100" className="block h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-metal`} x1="0%" y1="0%" x2="70%" y2="100%">
            <stop stopColor="#fff0bd" />
            <stop offset=".35" stopColor="#a1713d" />
            <stop offset=".56" stopColor="#f0d18e" />
            <stop offset="1" stopColor="#563922" />
          </linearGradient>
          <radialGradient id={`${id}-enamel`} cx=".42" cy=".32" r=".71">
            <stop stopColor={mid} />
            <stop offset="1" stopColor={ink} />
          </radialGradient>
          <linearGradient id={`${id}-crest`} x2="24%" y2="100%">
            <stop stopColor="#fff9e8" />
            <stop offset="1" stopColor={bright} />
          </linearGradient>
        </defs>
        <path d="M50 2 75 9 92 27 98 50 91 76 74 92 50 98 26 92 9 76 2 50 8 27 25 9Z" fill="#140f12" stroke={`url(#${id}-metal)`} strokeWidth="3" />
        <circle cx="50" cy="50" r="41" fill={`url(#${id}-enamel)`} stroke={`url(#${id}-metal)`} strokeWidth="2.8" />
        <circle cx="50" cy="50" r="35" fill="none" stroke={bright} strokeOpacity=".5" strokeWidth="1.4" strokeDasharray="1.5 3.3" />
        <path d="M50 6l2.4 2.4L50 11l-2.4-2.6ZM6 50l2.4-2.4L11 50l-2.6 2.4Zm88 0-2.4 2.4L89 50l2.6-2.4ZM50 89l2.4 2.6L50 94l-2.4-2.4Z" fill={isAi ? '#ffd2c4' : bright} />
        <path d={glyph} transform="translate(0 2)" fill={ink} fillRule="evenodd" />
        <path d={glyph} fill={`url(#${id}-crest)`} fillRule="evenodd" />
      </svg>
    </span>
  );
};
