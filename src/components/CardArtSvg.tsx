import React from 'react';
import type { ArtMeta } from '@/engine/types';
import { getCardIllustrationUrl } from './cardArtRegistry';
import { getCardIllustrationFocusY } from './cardIllustrationFocus';

interface CardArtSvgProps {
  art: ArtMeta;
  cardId?: string;
  className?: string;
  framed?: boolean;
}

const THEME_GLOW: Record<ArtMeta['theme'], string> = {
  fire: 'rgba(249, 115, 22, 0.45)',
  frost: 'rgba(56, 189, 248, 0.45)',
  arcane: 'rgba(99, 102, 241, 0.5)',
  nature: 'rgba(52, 211, 153, 0.42)',
  iron: 'rgba(148, 163, 184, 0.35)',
  holy: 'rgba(250, 204, 21, 0.48)',
  shadow: 'rgba(168, 85, 247, 0.48)',
  gold: 'rgba(244, 207, 117, 0.48)',
  divine: 'rgba(254, 240, 138, 0.52)',
  temporal: 'rgba(148, 163, 184, 0.52)',
};

function renderEmblemPath(emblem: string, accent: string): React.ReactNode {
  switch (emblem) {
    case 'coin':
      return (
        <g>
          <circle cx="50" cy="50" r="26" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="3.5" />
          <circle cx="50" cy="50" r="19" fill="none" stroke="#fef3c7" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d="M50 34 L55 44 L66 45 L58 53 L60 64 L50 58 L40 64 L42 53 L34 45 L45 44 Z" fill="#fef08a" />
        </g>
      );
    case 'squire':
      return (
        <g>
          <path d="M50 22 L66 32 L66 56 L50 78 L34 56 L34 32 Z" fill="#334155" stroke={accent} strokeWidth="2.5" />
          <path d="M50 28 L50 70 M38 46 L62 46" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
          <circle cx="50" cy="46" r="5" fill={accent} />
        </g>
      );
    case 'wolf_pup':
      return (
        <g>
          <path d="M32 36 L38 22 L46 34 L54 34 L62 22 L68 36 L66 60 L50 74 L34 60 Z" fill="#065f46" stroke={accent} strokeWidth="2.5" />
          <circle cx="42" cy="48" r="3" fill="#fde047" />
          <circle cx="58" cy="48" r="3" fill="#fde047" />
          <path d="M46 58 L50 63 L54 58 Z" fill="#ecfdf5" />
        </g>
      );
    case 'imp':
      return (
        <g>
          <path d="M30 28 L42 40 L58 40 L70 28 L66 56 L50 76 L34 56 Z" fill="#7c2d12" stroke={accent} strokeWidth="2.5" />
          <path d="M38 46 L46 50 L39 53 Z M62 46 L54 50 L61 53 Z" fill="#fef08a" />
          <path d="M42 62 Q50 68 58 62" stroke="#fdba74" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M26 52 Q20 38 30 34 M74 52 Q80 38 70 34" stroke={accent} strokeWidth="2" fill="none" />
        </g>
      );
    case 'shield':
      return (
        <g>
          <path d="M28 26 L50 20 L72 26 L70 54 C68 68 50 79 50 79 C50 79 32 68 30 54 Z" fill="#1e293b" stroke={accent} strokeWidth="3" />
          <path d="M50 26 L50 72 M34 46 L66 46" stroke="#94a3b8" strokeWidth="3" />
          <circle cx="50" cy="46" r="7" fill={accent} />
        </g>
      );
    case 'spark':
      return (
        <g>
          <circle cx="50" cy="50" r="24" fill="none" stroke={accent} strokeWidth="1.8" strokeDasharray="4 4" />
          <path d="M50 18 L57 42 L82 50 L57 58 L50 82 L43 58 L18 50 L43 42 Z" fill={accent} fillOpacity="0.85" stroke="#eff6ff" strokeWidth="2" />
          <circle cx="50" cy="50" r="6" fill="#ffffff" />
        </g>
      );
    case 'healer':
      return (
        <g>
          <circle cx="50" cy="50" r="25" fill="#713f12" fillOpacity="0.45" stroke={accent} strokeWidth="2.2" />
          <path d="M44 26 H56 V44 H74 V56 H56 V74 H44 V56 H26 V44 H44 Z" fill={accent} stroke="#fef9c3" strokeWidth="2" />
          <circle cx="50" cy="50" r="4" fill="#ffffff" />
        </g>
      );
    case 'wolf_leader':
      return (
        <g>
          <path d="M26 34 L34 18 L45 32 L55 32 L66 18 L74 34 L70 62 L50 80 L30 62 Z" fill="#14532d" stroke={accent} strokeWidth="2.8" />
          <path d="M36 46 L45 50 L37 54 Z M64 46 L55 50 L63 54 Z" fill="#fef08a" />
          <path d="M43 62 L50 68 L57 62" stroke="#d1fae5" strokeWidth="2.5" fill="none" />
          <path d="M38 26 L50 20 L62 26" stroke="#fde047" strokeWidth="2" fill="none" />
        </g>
      );
    case 'frost':
      return (
        <g>
          <path d="M50 16 L50 84 M20 33 L80 67 M80 33 L20 67" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M42 24 L50 32 L58 24 M42 76 L50 68 L58 76 M26 42 L34 38 L30 30 M74 58 L66 62 L70 70" stroke="#e0f2fe" strokeWidth="2" fill="none" />
          <polygon points="50,36 62,50 50,64 38,50" fill="#bae6fd" fillOpacity="0.7" stroke="#ffffff" strokeWidth="1.5" />
        </g>
      );
    case 'sentinel':
      return (
        <g>
          <path d="M32 24 H68 L72 48 L60 76 H40 L28 48 Z" fill="#334155" stroke={accent} strokeWidth="3" />
          <rect x="36" y="40" width="28" height="8" rx="3" fill="#0f172a" stroke={accent} strokeWidth="1.5" />
          <circle cx="43" cy="44" r="2" fill="#38bdf8" />
          <circle cx="57" cy="44" r="2" fill="#38bdf8" />
          <path d="M42 56 V68 M50 56 V70 M58 56 V68" stroke={accent} strokeWidth="2" />
        </g>
      );
    case 'smith':
      return (
        <g>
          <path d="M22 64 H78 L70 76 H30 Z" fill="#334155" stroke={accent} strokeWidth="2.5" />
          <path d="M34 64 L40 50 H64 L74 56 L62 64 Z" fill="#475569" stroke="#cbd5e1" strokeWidth="1.8" />
          <path d="M36 22 L54 40 L48 46 L30 28 Z" fill={accent} stroke="#fef3c7" strokeWidth="1.8" />
          <path d="M46 38 L66 58" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="58" cy="34" r="2.2" fill="#fde047" />
          <circle cx="64" cy="26" r="1.6" fill="#fb923c" />
        </g>
      );
    case 'horn':
      return (
        <g>
          <path d="M24 56 C38 56 54 44 68 24 L78 36 C60 56 44 70 28 74 Z" fill="#b45309" stroke={accent} strokeWidth="2.5" />
          <ellipse cx="73" cy="30" rx="6" ry="10" transform="rotate(-38 73 30)" fill="#fde68a" stroke="#fffbeb" strokeWidth="1.8" />
          <path d="M22 36 Q32 28 40 34 M18 46 Q28 40 34 46" stroke="#fef08a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'raider':
      return (
        <g>
          <path d="M22 66 L54 24 L68 22 L62 36 L34 74 Z" fill={accent} stroke="#ffe4e6" strokeWidth="2" />
          <path d="M24 38 Q48 26 76 34" stroke="#fda4af" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M28 52 Q52 42 78 50" stroke="#fda4af" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'book':
      return (
        <g>
          <path d="M24 28 C34 24 44 26 50 32 C56 26 66 24 76 28 V70 C66 66 56 68 50 74 C44 68 34 66 24 70 Z" fill="#312e81" stroke={accent} strokeWidth="2.5" />
          <line x1="50" y1="32" x2="50" y2="74" stroke="#c7d2fe" strokeWidth="2" />
          <circle cx="50" cy="22" r="5" fill="#a5b4fc" />
          <path d="M32 42 H43 M32 50 H43 M57 42 H68 M57 50 H68" stroke="#e0e7ff" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'archer':
      return (
        <g>
          <path d="M36 20 C64 30 64 70 36 80" fill="none" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="36" y1="20" x2="36" y2="80" stroke="#fecaca" strokeWidth="1.5" />
          <line x1="26" y1="50" x2="76" y2="50" stroke="#fef08a" strokeWidth="3" />
          <polygon points="78,50 66,43 69,50 66,57" fill="#fb923c" />
        </g>
      );
    case 'golem':
      return (
        <g>
          <polygon points="34,24 66,24 76,48 64,76 36,76 24,48" fill="#44403c" stroke={accent} strokeWidth="3" />
          <path d="M34 24 L50 42 L66 24 M24 48 L50 42 L76 48 M50 42 L50 76" stroke="#292524" strokeWidth="2" fill="none" />
          <circle cx="41" cy="40" r="3" fill="#f59e0b" />
          <circle cx="59" cy="40" r="3" fill="#f59e0b" />
        </g>
      );
    case 'banner':
      return (
        <g>
          <line x1="34" y1="18" x2="34" y2="82" stroke="#fef3c7" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M36 22 H72 L64 40 L72 58 H36 Z" fill="#b45309" stroke={accent} strokeWidth="2.5" />
          <polygon points="52,29 56,37 64,38 58,44 60,52 52,48 44,52 46,44 40,38 48,37" fill="#fde047" />
        </g>
      );
    case 'charger':
      return (
        <g>
          <path d="M26 70 L36 32 L58 22 L72 34 L60 44 L66 56 L48 70 Z" fill="#7f1d1d" stroke={accent} strokeWidth="2.8" />
          <path d="M46 30 L64 26 L56 40" fill="#fca5a5" />
          <circle cx="55" cy="33" r="2.5" fill="#fef08a" />
          <path d="M22 50 H36 M18 60 H32" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    case 'fireball':
      return (
        <g>
          <path d="M50 18 C64 30 74 44 70 60 C66 74 56 80 50 80 C44 80 34 74 30 60 C26 44 38 30 50 18 Z" fill="#ea580c" stroke={accent} strokeWidth="2.5" />
          <circle cx="50" cy="56" r="14" fill="#fde047" />
          <circle cx="50" cy="56" r="7" fill="#ffffff" />
        </g>
      );
    case 'knight':
    case 'clockwork':
      return (
        <g>
          <path d="M32 24 H68 V54 C68 68 50 78 50 78 C50 78 32 68 32 54 Z" fill="#1e293b" stroke={accent} strokeWidth="3" />
          <path d="M42 28 L50 18 L58 28" fill={accent} />
          <circle cx="50" cy="48" r="9" fill="none" stroke="#cbd5e1" strokeWidth="2.5" strokeDasharray="4 3" />
          <circle cx="50" cy="48" r="3" fill="#fbbf24" />
        </g>
      );
    case 'tempest':
      return (
        <g>
          <path d="M26 36 C36 22 64 22 72 38 C76 48 64 58 50 56 C38 54 36 42 48 38" fill="none" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M22 56 C34 70 66 72 76 56" fill="none" stroke="#ddd6fe" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M54 44 L44 60 H54 L46 78" stroke="#fef08a" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case 'captain':
      return (
        <g>
          <circle cx="50" cy="50" r="24" fill="#78350f" stroke={accent} strokeWidth="3" />
          <path d="M34 38 L50 24 L66 38 L62 56 H38 Z" fill="#b45309" stroke="#fef3c7" strokeWidth="2" />
          <path d="M50 34 L54 44 L64 45 L56 52 L58 62 L50 57 L42 62 L44 52 L36 45 L46 44 Z" fill="#fde047" />
        </g>
      );
    case 'holy':
      return (
        <g>
          <circle cx="50" cy="50" r="22" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="2.5" />
          <path d="M50 16 V84 M16 50 H84 M26 26 L74 74 M74 26 L26 74" stroke="#fef9c3" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="50" cy="50" r="10" fill="#fef08a" stroke="#ffffff" strokeWidth="2" />
        </g>
      );
    case 'lancer':
      return (
        <g>
          <path d="M22 78 L66 24 L76 20 L72 32 L28 80 Z" fill="#0891b2" stroke="#cffafe" strokeWidth="2" />
          <path d="M36 32 L50 44 L40 52 L56 66" stroke="#fde047" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'sun':
      return (
        <g>
          <circle cx="50" cy="50" r="16" fill={accent} stroke="#fef9c3" strokeWidth="2.5" />
          <path d="M50 18 L54 30 H46 Z M50 82 L54 70 H46 Z M18 50 L30 46 V54 Z M82 50 L70 46 V54 Z M27 27 L38 33 L33 38 Z M73 73 L62 67 L67 62 Z M73 27 L67 38 L62 33 Z M27 73 L33 62 L38 67 Z" fill="#fde047" />
        </g>
      );
    case 'flamewave':
      return (
        <g>
          <path d="M18 68 Q34 26 50 52 Q64 20 82 68 Z" fill="#ea580c" stroke={accent} strokeWidth="2.5" />
          <path d="M28 70 Q42 42 50 60 Q60 36 72 70 Z" fill="#fde047" />
        </g>
      );
    case 'archmage':
      return (
        <g>
          <path d="M28 62 L50 20 L72 62 Z" fill="#1e3a8a" stroke={accent} strokeWidth="2.5" />
          <ellipse cx="50" cy="64" rx="28" ry="8" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2" />
          <circle cx="50" cy="40" r="6" fill="#fef08a" />
          <path d="M50 28 V32 M50 48 V52 M38 40 H42 M58 40 H62" stroke="#bfdbfe" strokeWidth="2" />
        </g>
      );
    case 'titan':
      return (
        <g>
          <polygon points="50,16 74,34 68,74 32,74 26,34" fill="#3b0764" stroke={accent} strokeWidth="3" />
          <polygon points="50,24 64,42 50,66 36,42" fill="#7e22ce" stroke="#e9d5ff" strokeWidth="1.5" />
          <circle cx="42" cy="40" r="3" fill="#f0abfc" />
          <circle cx="58" cy="40" r="3" fill="#f0abfc" />
        </g>
      );
    case 'dragon':
      return (
        <g>
          <path d="M22 46 Q34 24 46 36 L50 22 L54 36 Q66 24 78 46 Q68 60 56 54 L50 78 L44 54 Q32 60 22 46 Z" fill="#991b1b" stroke={accent} strokeWidth="2.5" />
          <circle cx="44" cy="42" r="2.8" fill="#fde047" />
          <circle cx="56" cy="42" r="2.8" fill="#fde047" />
          <path d="M44 64 L50 74 L56 64" fill="#fb923c" />
        </g>
      );
    case 'warlord_strike':
      return (
        <g>
          <path d="M22 76 L76 22" stroke="#e2e8f0" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M56 18 L82 44 L68 50 L50 32 Z" fill={accent} stroke="#fef2f2" strokeWidth="2" />
          <path d="M28 28 L46 46" stroke="#f87171" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="50" r="8" fill="#991b1b" stroke="#fde047" strokeWidth="2" />
        </g>
      );
    case 'blessing':
      return (
        <g>
          <circle cx="50" cy="50" r="24" fill={accent} fillOpacity="0.22" stroke={accent} strokeWidth="2" />
          <path d="M50 22 C64 30 74 44 74 60 C62 56 54 50 50 40 C46 50 38 56 26 60 C26 44 36 30 50 22 Z" fill="#fef08a" stroke="#ffffff" strokeWidth="1.8" />
          <circle cx="50" cy="64" r="6" fill="#fde047" />
        </g>
      );
    case 'solaris':
      return (
        <g>
          <circle cx="50" cy="50" r="28" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="50" cy="50" r="16" fill="#1d4ed8" stroke="#fef08a" strokeWidth="2.5" />
          <path d="M50 14 L56 32 L74 28 L60 44 L82 50 L60 56 L74 72 L56 68 L50 86 L44 68 L26 72 L40 56 L18 50 L40 44 L26 28 L44 32 Z" fill="#38bdf8" fillOpacity="0.55" stroke="#e0f2fe" strokeWidth="1.6" />
          <circle cx="50" cy="50" r="7" fill="#ffffff" />
        </g>
      );
    case 'seraphina':
      return (
        <g>
          <path d="M50 20 C70 22 84 34 84 52 C70 48 60 44 50 36 C40 44 30 48 16 52 C16 34 30 22 50 20 Z" fill="#fde68a" stroke={accent} strokeWidth="2" />
          <path d="M50 36 L58 54 L76 56 L62 66 L66 82 L50 74 L34 82 L38 66 L24 56 L42 54 Z" fill="#fef08a" stroke="#ffffff" strokeWidth="1.8" />
          <circle cx="50" cy="54" r="6" fill="#ffffff" />
        </g>
      );
    case 'griffin':
      return (
        <g>
          <path d="M18 46 Q34 22 50 34 Q66 22 82 46 Q68 54 56 48 L50 74 L44 48 Q32 54 18 46 Z" fill="#b45309" stroke={accent} strokeWidth="2.2" />
          <polygon points="44,34 50,20 56,34" fill="#fef3c7" />
          <circle cx="46" cy="36" r="2" fill="#0f172a" />
          <circle cx="54" cy="36" r="2" fill="#0f172a" />
        </g>
      );
    case 'hawk':
      return (
        <g>
          <path d="M16 48 Q32 24 50 40 Q68 24 84 48 Q66 56 50 72 Q34 56 16 48 Z" fill="#0369a1" stroke={accent} strokeWidth="2.4" />
          <path d="M44 34 L50 20 L56 34" fill="#bae6fd" />
          <circle cx="50" cy="46" r="4" fill="#ffffff" />
        </g>
      );
    case 'drake':
      return (
        <g>
          <path d="M16 34 Q36 22 48 42 L54 20 L62 38 Q78 24 86 44 Q72 58 58 54 L50 80 L40 56 Q26 60 16 34 Z" fill="#0c4a6e" stroke={accent} strokeWidth="2.5" />
          <path d="M45 34 L52 24 L59 34 L52 46 Z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.5" />
          <circle cx="48" cy="36" r="2" fill="#fef08a" />
          <circle cx="56" cy="36" r="2" fill="#fef08a" />
        </g>
      );
    case 'viper':
      return (
        <g>
          <path d="M30 74 C24 54 38 42 52 46 C66 50 68 32 54 24 C42 20 34 28 38 38" fill="none" stroke={accent} strokeWidth="4.5" strokeLinecap="round" />
          <polygon points="38,38 30,30 44,28" fill="#c084fc" />
          <circle cx="37" cy="31" r="2" fill="#fde047" />
        </g>
      );
    case 'vampire':
      return (
        <g>
          <path d="M22 36 C34 46 42 42 50 28 C58 42 66 46 78 36 C74 58 62 74 50 78 C38 74 26 58 22 36 Z" fill="#581c87" stroke={accent} strokeWidth="2.4" />
          <circle cx="43" cy="48" r="2.5" fill="#f87171" />
          <circle cx="57" cy="48" r="2.5" fill="#f87171" />
          <path d="M44 60 L47 68 L50 60 L53 68 L56 60" fill="#ffffff" />
        </g>
      );
    case 'drain':
      return (
        <g>
          <circle cx="50" cy="50" r="22" fill="#4c1d95" fillOpacity="0.6" stroke={accent} strokeWidth="2.4" />
          <path d="M50 24 C60 38 66 48 60 60 C56 68 44 68 40 60 C34 48 40 38 50 24 Z" fill="#a855f7" stroke="#f3e8ff" strokeWidth="1.8" />
          <circle cx="50" cy="52" r="5" fill="#f43f5e" />
        </g>
      );
    case 'assassin':
      return (
        <g>
          <path d="M28 74 L52 22 L72 74 C60 66 40 66 28 74 Z" fill="#2e1065" stroke={accent} strokeWidth="2.5" />
          <path d="M36 52 L66 26" stroke="#a855f7" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="45" cy="44" r="2.3" fill="#e879f9" />
          <circle cx="55" cy="44" r="2.3" fill="#e879f9" />
        </g>
      );
    case 'reaper':
      return (
        <g>
          <path d="M34 76 L50 28 L66 76 C56 68 44 68 34 76 Z" fill="#1e1b4b" stroke={accent} strokeWidth="2.4" />
          <path d="M20 34 Q52 12 82 32 C72 24 54 24 38 34 Z" fill="#e2e8f0" stroke="#c084fc" strokeWidth="1.6" />
          <line x1="68" y1="26" x2="40" y2="80" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
          <circle cx="46" cy="44" r="2.4" fill="#f43f5e" />
          <circle cx="54" cy="44" r="2.4" fill="#f43f5e" />
        </g>
      );
    case 'growth':
      return (
        <g>
          <path d="M50 78 V24 M50 24 L36 38 M50 24 L64 38" stroke="#bbf7d0" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="50" cy="52" r="20" fill="none" stroke={accent} strokeWidth="2.4" strokeDasharray="5 4" />
        </g>
      );
    case 'scout':
      return (
        <g>
          <path d="M28 66 C34 40 48 24 70 22 C68 44 52 58 28 66 Z" fill="#15803d" stroke={accent} strokeWidth="2.5" />
          <path d="M26 74 L62 32" stroke="#dcfce7" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'rhino':
      return (
        <g>
          <path d="M24 66 L32 38 L58 34 L76 44 L66 54 L78 30 L64 68 Z" fill="#14532d" stroke={accent} strokeWidth="2.6" />
          <circle cx="58" cy="46" r="2.5" fill="#fef08a" />
        </g>
      );
    case 'behemoth':
      return (
        <g>
          <polygon points="50,14 76,34 72,76 28,76 24,34" fill="#14532d" stroke={accent} strokeWidth="3" />
          <path d="M36 42 L50 26 L64 42 L56 68 H44 Z" fill="#16a34a" stroke="#bbf7d0" strokeWidth="1.8" />
          <circle cx="42" cy="42" r="3" fill="#fde047" />
          <circle cx="58" cy="42" r="3" fill="#fde047" />
        </g>
      );
    case 'divine':
    case 'angel':
      return (
        <g>
          <circle cx="50" cy="44" r="18" fill="none" stroke="#fef08a" strokeWidth="2.5" strokeDasharray="3 2" />
          <path d="M18 46 Q34 22 50 38 Q66 22 82 46 Q68 58 56 52 L50 78 L44 52 Q32 58 18 46 Z" fill={accent} fillOpacity="0.82" stroke="#ffffff" strokeWidth="2" />
          <circle cx="50" cy="44" r="6" fill="#ffffff" />
        </g>
      );
    case 'temporal':
    case 'hourglass':
      return (
        <g>
          <circle cx="50" cy="50" r="27" fill="none" stroke={accent} strokeWidth="2.2" strokeDasharray="4 3" />
          <path d="M34 24 H66 L52 50 L66 76 H34 L48 50 Z" fill="#1e293b" stroke="#cbd5e1" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M40 30 H60 L50 45 Z" fill="#38bdf8" fillOpacity="0.7" />
          <path d="M40 70 H60 L50 57 Z" fill={accent} fillOpacity="0.85" />
        </g>
      );
    default:
      return (
        <g>
          <circle cx="50" cy="50" r="22" fill={accent} fillOpacity="0.3" stroke={accent} strokeWidth="2.5" />
          <polygon points="50,28 57,44 74,46 61,57 65,74 50,65 35,74 39,57 26,46 43,44" fill={accent} />
        </g>
      );
  }
}

const CardArtSvgInner: React.FC<CardArtSvgProps> = ({ art, cardId, className = '', framed = false }) => {
  const originalSrc = cardId ? getCardIllustrationUrl(cardId) : undefined;
  const fittedSrc = framed && cardId ? getCardIllustrationUrl(cardId, { fitted: true }) : undefined;
  const [failedSources, setFailedSources] = React.useState<ReadonlySet<string>>(() => new Set());
  const src = [fittedSrc, originalSrc].find((candidate) => candidate && !failedSources.has(candidate));
  const [panoramicSrc, setPanoramicSrc] = React.useState<string>();
  const [squareSrc, setSquareSrc] = React.useState<string>();
  const fullBleed = framed && /^(?:(?:glo-echo-)?dec12-gray-|pve-unit-|ccr-(?:yellow|green|blue|black)-|glo-grn-028$|emerald_canopy_field$|glo-ctl-grn-08$|dec12-black-038$|dec12-black-020$|dec12-black-011$|dec13-green-006$|dec13-purple-032$|glo-ctl-yel-(?:03|05|06|11)$|glo-yel-030$|dec11-blue-038$|dec13-frost-020$|dec12-black-006$|dec11-blue-054$|dec12-black-012$|core-refresh-blk-(?:020|077)$|dec13-purple-00[12]$)/.test(cardId ?? '');
  const focusY = getCardIllustrationFocusY(cardId);
  const objectPosition = focusY === undefined ? (cardId === 'core-refresh-blk-020' ? '50% 9%' : undefined) : `50% ${Math.round(focusY*100)}%`;
  if (src) {
    return (
      <div className={`relative overflow-hidden select-none ${framed ? 'framed-illustration' : ''} ${className}`} data-art-fill={fullBleed ? 'cover-full' : framed && squareSrc === src ? 'cover-square' : undefined} style={{ background: art.bgGradient }}>
        {framed && !fullBleed && (
          <img src={src} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false}
            className="art-edge-fill" />
        )}
        {framed && !fullBleed && panoramicSrc === src && (
          <>
            <img src={src} alt="" aria-hidden="true" decoding="async" draggable={false} className="art-edge-reflection art-edge-reflection--top" />
            <img src={src} alt="" aria-hidden="true" decoding="async" draggable={false} className="art-edge-reflection art-edge-reflection--bottom" />
          </>
        )}
        <img
          src={src}
          alt=""
          className={framed ? "art-foreground" : "block w-full h-full object-cover pointer-events-none"}
          style={objectPosition ? {objectPosition} : undefined}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={framed && !fullBleed ? ({ currentTarget: image }) => {
            const ratio = image.naturalWidth / image.naturalHeight;
            if (ratio > 1.7) setPanoramicSrc(src);
            if (ratio > 0 && ratio < 1.18) setSquareSrc(src);
          } : undefined}
          onError={() => setFailedSources((previous) => new Set(previous).add(src))}
        />
      </div>
    );
  }

  const glow = THEME_GLOW[art.theme] ?? 'rgba(212, 168, 79, 0.4)';

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{ background: art.bgGradient }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${glow} 0%, transparent 70%)`,
        }}
      />
      <svg
        viewBox="0 0 100 100"
        className="relative z-10 w-full h-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
        aria-hidden="true"
      >
        <circle cx="16" cy="20" r="1.4" fill="#ffffff" fillOpacity="0.55" />
        <circle cx="84" cy="22" r="1.8" fill={art.accentColor} fillOpacity="0.8" />
        <circle cx="20" cy="78" r="1.5" fill={art.accentColor} fillOpacity="0.65" />
        <circle cx="82" cy="76" r="1.2" fill="#ffffff" fillOpacity="0.5" />
        {renderEmblemPath(art.emblem, art.accentColor)}
      </svg>
    </div>
  );
};

export const CardArtSvg = React.memo(CardArtSvgInner);
