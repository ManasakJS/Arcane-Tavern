import React from 'react';
import type { CardColor, CardEffect } from '@/engine/types';
import { getCardDef } from '@/engine/index';
import { resolveCardVfxElement, type VfxElement } from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import './strike-guide.css';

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

function resolveEffectsPalette(
  cardId: string,
  cardColor: CardColor,
  effects: CardEffect[],
): VfxElement {
  if (
    effects.some(
      (ef) =>
        ef.type === 'BUFF_MINION' ||
        ef.type === 'BUFF_ALL_FRIENDLY' ||
        ef.type === 'TEMP_BUFF_MINION',
    )
  ) {
    return cardColor === 'GREEN' ? 'nature' : 'gold';
  }
  if (effects.some((ef) => ef.type === 'HEAL_HERO' || ef.type === 'HEAL_TARGET')) {
    return 'holy';
  }
  if (effects.some((ef) => ef.type === 'GAIN_ARMOR' || ef.type === 'X_GAIN_ARMOR')) {
    return 'iron';
  }
  if (
    effects.some(
      (ef) =>
        ef.type === 'DRAIN_TARGET' ||
        ef.type === 'DESTROY_MINION',
    )
  ) {
    return 'shadow';
  }
  if (effects.some((ef) => ef.type === 'APPLY_STATUS')) {
    return cardColor === 'GREEN' ? 'nature' : 'shadow';
  }
  return resolveCardVfxElement(cardId);
}

function getArrowPalette(mode: 'block' | VfxElement): ArrowPalette {
  switch (mode) {
    case 'block':
      return {
        stroke: '#38bdf8',
        core: '#e0f2fe',
        glow: 'rgba(56, 189, 248, 0.9)',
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
    case 'iron':
      return {
        stroke: '#94a3b8',
        core: '#f1f5f9',
        glow: 'rgba(148, 163, 184, 0.85)',
        jagged: false,
      };
    case 'gold':
    case 'holy':
    case 'divine':
      return {
        stroke: '#facc15',
        core: '#fef9c3',
        glow: 'rgba(250, 204, 21, 0.85)',
        jagged: false,
      };
    case 'temporal':
      return {
        stroke: '#94a3b8',
        core: '#f8fafc',
        glow: 'rgba(148, 163, 184, 0.85)',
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

  let x1 = 0;
  let y1 = 0;
  let x2 = 0;
  let y2 = 0;
  let paletteMode: 'block' | VfxElement = 'arcane';

  if (dragArrow) {
    x1 = dragArrow.origin.x;
    y1 = dragArrow.origin.y;
    x2 = dragArrow.target.x;
    y2 = dragArrow.target.y;
    paletteMode = dragArrow.element;
  } else if (interaction.mode !== 'IDLE' && interaction.mode !== 'SLOT_PICK') {
    x1 = interaction.origin.x;
    y1 = interaction.origin.y;
    x2 = pointerPos.x;
    y2 = pointerPos.y;

    if (interaction.mode === 'BLOCK_TARGET') {
      paletteMode = 'block';
    } else if (interaction.mode === 'CARD_TARGET') {
      const cardDef = getCardDef(interaction.cardId);
      paletteMode = resolveEffectsPalette(cardDef.id, cardDef.color, cardDef.effects);
    } else if (interaction.mode === 'ABILITY_TARGET') {
      const cardDef = getCardDef(interaction.cardId);
      const abilityEffects = cardDef.activatedAbility?.effects ?? [];
      paletteMode = resolveEffectsPalette(cardDef.id, cardDef.color, abilityEffects);
    } else if (interaction.mode === 'RESOURCE_TARGET') {
      paletteMode =
        interaction.color === 'RED'
          ? 'fire'
          : interaction.color === 'BLUE'
          ? 'frost'
          : 'nature';
    }
  } else {
    return null;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return null;

  if (dragArrow) {
    const bend = Math.min(62, dist * 0.18);
    const path = `M ${x1} ${y1} C ${x1+dx*0.26} ${y1+dy*0.22-bend}, ${x1+dx*0.58} ${y1+dy*0.78-bend}, ${x2} ${y2}`;
    return (
      <svg data-tavern-gesture="tether" className="fixed inset-0 h-screen w-screen pointer-events-none z-50" aria-hidden="true">
        <g>
          <path d={path} fill="none" stroke="#48bccb" strokeWidth="5" opacity=".15" strokeLinecap="round" />
          <path d={path} fill="none" stroke="#a2eefb" strokeWidth="2.3" strokeDasharray="5 9" strokeLinecap="round" className="tavern-tether-flow" />
          <circle cx={x2} cy={y2} r="6.5" fill="none" stroke="#baf4fa" strokeWidth="1.4" />
        </g>
      </svg>
    );
  }

  const palette = getArrowPalette(paletteMode);

  const cx1 = x1 + dx * 0.25;
  const cy1 = y1 + dy * 0.65 - Math.min(60, dist * 0.12);
  const cx2 = x1 + dx * 0.75;
  const cy2 = y1 + dy * 0.35 - Math.min(60, dist * 0.12);

  const angle = Math.atan2(y2 - cy2, x2 - cx2);
  const arrowSize = 18;
  const tipX = x2;
  const tipY = y2;
  const leftX = tipX - arrowSize * Math.cos(angle - Math.PI / 6);
  const leftY = tipY - arrowSize * Math.sin(angle - Math.PI / 6);
  const rightX = tipX - arrowSize * Math.cos(angle + Math.PI / 6);
  const rightY = tipY - arrowSize * Math.sin(angle + Math.PI / 6);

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
      <g>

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

      <circle cx={x1} cy={y1} r="7" fill={palette.stroke} stroke={palette.core} strokeWidth="2" />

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
      </g>
    </svg>
  );
};
