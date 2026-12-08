import React from 'react';
import { getCardDef, getHeroClassDef } from '@/engine/index';
import { resolveCardVfxElement, type VfxElement } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';

export interface DragArrowOverride {
  origin: { x: number; y: number };
  target: { x: number; y: number };
  element: VfxElement;
}

interface TargetingArrowProps {
  dragArrow?: DragArrowOverride | null;
}

interface ArrowPalette {
  stroke: string;
  core: string;
  glow: string;
  jagged: boolean;
}

function getArrowPalette(mode: 'attack' | VfxElement): ArrowPalette {
  switch (mode) {
    case 'attack':
      return {
        stroke: '#ef4444',
        core: '#fbbf24',
        glow: 'rgba(239, 68, 68, 0.85)',
        jagged: false,
      };
    case 'fire':
      return {
        stroke: '#f97316',
        core: '#fde047',
        glow: 'rgba(249, 115, 22, 0.85)',
        jagged: false,
      };
    case 'lightning':
      return {
        stroke: '#38bdf8',
        core: '#e0f2fe',
        glow: 'rgba(56, 189, 248, 0.9)',
        jagged: true,
      };
    case 'frost':
      return {
        stroke: '#38bdf8',
        core: '#f0f9ff',
        glow: 'rgba(125, 211, 252, 0.85)',
        jagged: false,
      };
    case 'gold':
    case 'holy':
      return {
        stroke: '#facc15',
        core: '#fef9c3',
        glow: 'rgba(250, 204, 21, 0.85)',
        jagged: false,
      };
    case 'nature':
      return {
        stroke: '#34d399',
        core: '#d1fae5',
        glow: 'rgba(52, 211, 153, 0.8)',
        jagged: false,
      };
    case 'shadow':
      return {
        stroke: '#a855f7',
        core: '#f3e8ff',
        glow: 'rgba(168, 85, 247, 0.85)',
        jagged: true,
      };
    default:
      return {
        stroke: '#60a5fa',
        core: '#e0e7ff',
        glow: 'rgba(96, 165, 250, 0.85)',
        jagged: false,
      };
  }
}

export const TargetingArrow: React.FC<TargetingArrowProps> = ({ dragArrow }) => {
  const interaction = useGameStore((s) => s.interaction);
  const pointerPos = useGameStore((s) => s.pointerPos);
  const displayState = useGameStore((s) => s.displayState);

  let x1 = 0;
  let y1 = 0;
  let x2 = 0;
  let y2 = 0;
  let paletteMode: 'attack' | VfxElement = 'arcane';

  if (dragArrow) {
    x1 = dragArrow.origin.x;
    y1 = dragArrow.origin.y;
    x2 = dragArrow.target.x;
    y2 = dragArrow.target.y;
    paletteMode = dragArrow.element;
  } else if (interaction.mode !== 'IDLE') {
    x1 = interaction.origin.x;
    y1 = interaction.origin.y;
    x2 = pointerPos.x;
    y2 = pointerPos.y;

    if (interaction.mode === 'HERO_POWER_TARGET') {
      const playerHeroClass = displayState?.players.player.hero.heroClass ?? 'MAGE';
      paletteMode = getHeroClassDef(playerHeroClass).heroPower.vfxElement;
    } else if (interaction.mode === 'CARD_TARGET') {
      const cardDef = getCardDef(interaction.cardId);
      if (
        cardDef.effects.some(
          (ef) => ef.type === 'BUFF_MINION' || ef.type === 'BUFF_ALL_FRIENDLY',
        )
      ) {
        paletteMode = 'gold';
      } else if (
        cardDef.effects.some(
          (ef) => ef.type === 'HEAL_HERO' || ef.type === 'HEAL_TARGET',
        )
      ) {
        paletteMode = 'holy';
      } else {
        paletteMode = resolveCardVfxElement(interaction.cardId);
      }
    } else if (interaction.mode === 'ATTACK_TARGET') {
      const attacker = displayState?.players.player.board.find(
        (m) => m.instanceId === interaction.attackerInstanceId,
      );
      const elem = attacker ? resolveCardVfxElement(attacker.cardId) : 'fire';
      paletteMode = elem === 'lightning' ? 'lightning' : 'attack';
    }
  } else {
    return null;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return null;

  const palette = getArrowPalette(paletteMode);

  // Curve control points for smooth Fantasy arc
  const cx1 = x1 + dx * 0.25;
  const cy1 = y1 + dy * 0.65 - Math.min(60, dist * 0.12);
  const cx2 = x1 + dx * 0.75;
  const cy2 = y1 + dy * 0.35 - Math.min(60, dist * 0.12);

  // Tangent near endpoint for arrowhead angle
  const angle = Math.atan2(y2 - cy2, x2 - cx2);
  const arrowSize = 18;
  const tipX = x2;
  const tipY = y2;
  const leftX = tipX - arrowSize * Math.cos(angle - Math.PI / 6);
  const leftY = tipY - arrowSize * Math.sin(angle - Math.PI / 6);
  const rightX = tipX - arrowSize * Math.cos(angle + Math.PI / 6);
  const rightY = tipY - arrowSize * Math.sin(angle + Math.PI / 6);

  // Jagged lightning path overlay for electric spells / Hero Power
  const jaggedPoints: string[] = [];
  if (palette.jagged) {
    const steps = 7;
    const nx = -dy / dist;
    const ny = dx / dist;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      const bx =
        omt * omt * omt * x1 +
        3 * omt * omt * t * cx1 +
        3 * omt * t * t * cx2 +
        t * t * t * x2;
      const by =
        omt * omt * omt * y1 +
        3 * omt * omt * t * cy1 +
        3 * omt * t * t * cy2 +
        t * t * t * y2;
      const offset = i === 0 || i === steps ? 0 : (i % 2 === 0 ? 1 : -1) * 9;
      jaggedPoints.push(`${(bx + nx * offset).toFixed(1)},${(by + ny * offset).toFixed(1)}`);
    }
  }

  return (
    <svg
      className="fixed inset-0 w-screen h-screen pointer-events-none z-50"
      aria-hidden="true"
    >
      <defs>
        <filter id="target-arrow-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={palette.glow} />
        </filter>
      </defs>

      {/* Outer flowing dashed aura */}
      <path
        d={`M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`}
        fill="none"
        stroke={palette.stroke}
        strokeWidth="6"
        strokeDasharray="10 8"
        strokeLinecap="round"
        opacity="0.88"
        filter="url(#target-arrow-glow)"
      >
        <animate
          attributeName="stroke-dashoffset"
          from="36"
          to="0"
          dur="0.65s"
          repeatCount="indefinite"
        />
      </path>

      {/* Inner bright core or jagged lightning bolt */}
      {palette.jagged ? (
        <polyline
          points={jaggedPoints.join(' ')}
          fill="none"
          stroke={palette.core}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
          filter="url(#target-arrow-glow)"
        />
      ) : (
        <path
          d={`M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`}
          fill="none"
          stroke={palette.core}
          strokeWidth="2"
          strokeDasharray="6 12"
          strokeLinecap="round"
          opacity="0.75"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="36"
            to="0"
            dur="0.65s"
            repeatCount="indefinite"
          />
        </path>
      )}

      {/* Origin anchor */}
      <circle cx={x1} cy={y1} r="7" fill={palette.stroke} stroke={palette.core} strokeWidth="2" />

      {/* Pulsing Target Reticle & Arrowhead */}
      <g filter="url(#target-arrow-glow)">
        <circle
          cx={tipX}
          cy={tipY}
          r="14"
          fill="none"
          stroke={palette.stroke}
          strokeWidth="2"
          opacity="0.75"
        />
        <polygon
          points={`${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`}
          fill={palette.stroke}
          stroke={palette.core}
          strokeWidth="1.5"
        />
      </g>
    </svg>
  );
};
