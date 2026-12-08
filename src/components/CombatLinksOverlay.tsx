import React, { useCallback, useEffect, useId, useState } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { CardFaceMask } from './CardFaceMask';
import { StrikeGuide } from './StrikeGuide';

interface Point {
  x: number;
  y: number;
}

interface BlockLink {
  id: string;
  from: Point;
  to: Point;
  order: number;
  total: number;
  isMulti: boolean;
}

interface UnblockedMarker {
  id: string;
  attacker: Point;
  hero: Point | null;
}

function getElementCenter(kind: 'HERO' | 'MINION', id: string): Point | null {
  if (typeof document === 'undefined') return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(id)
      : id.replace(/"/g, '\\"');
  const el = document.querySelector(
    `[data-target-kind="${kind}"][data-target-id="${escaped}"]`,
  );
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (
    !Number.isFinite(rect.left) ||
    !Number.isFinite(rect.top) ||
    (rect.width === 0 && rect.height === 0)
  ) {
    return null;
  }
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export const CombatLinksOverlay: React.FC = () => {
  const maskId = useId();
  const applyingStrike = useGameStore((s) => s.attackingMinionId !== null);
  const displayState = useGameStore((s) => s.displayState);
  const gameState = useGameStore((s) => s.gameState);
  const state = displayState ?? gameState;
  const combat = state?.combat ?? null;

  const boardSignature = state
    ? [...state.players.player.board, ...state.players.ai.board]
        .map((m) => (m ? `${m.instanceId}@${m.slotIndex}` : '_'))
        .join(',')
    : '';

  const [links, setLinks] = useState<BlockLink[]>([]);
  const [unblocked, setUnblocked] = useState<UnblockedMarker[]>([]);

  const recompute = useCallback(() => {
    if (!combat || combat.attackers.length === 0) {
      setLinks([]);
      setUnblocked([]);
      return;
    }

    const nextLinks: BlockLink[] = [];
    const nextUnblocked: UnblockedMarker[] = [];
    const defendingHeroCenter = getElementCenter('HERO', combat.defendingPlayer);

    for (const attackerId of combat.attackers) {
      const attackerCenter = getElementCenter('MINION', attackerId);
      if (!attackerCenter) continue;

      const blockerIds = combat.blockers[attackerId] ?? [];
      if (blockerIds.length === 0) {
        nextUnblocked.push({
          id: attackerId,
          attacker: attackerCenter,
          hero: defendingHeroCenter,
        });
        continue;
      }

      blockerIds.forEach((blockerId, idx) => {
        const blockerCenter = getElementCenter('MINION', blockerId);
        if (!blockerCenter) return;
        nextLinks.push({
          id: `${blockerId}->${attackerId}`,
          from: blockerCenter,
          to: attackerCenter,
          order: idx + 1,
          total: blockerIds.length,
          isMulti: blockerIds.length > 1,
        });
      });
    }

    setLinks(nextLinks);
    setUnblocked(nextUnblocked);
  }, [combat]);

  useEffect(() => {
    recompute();
    if (!combat) return;

    let rafId = window.requestAnimationFrame(recompute);
    const timer = window.setTimeout(recompute, 120);
    const settleTimer = window.setTimeout(recompute, 340);

    const onResize = () => recompute();
    window.addEventListener('resize', onResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && typeof document !== 'undefined') {
      observer = new ResizeObserver(() => {
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(recompute);
      });
      observer.observe(document.body);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [combat, boardSignature, recompute]);

  if (!combat || (links.length === 0 && unblocked.length === 0)) {
    return <StrikeGuide />;
  }

  return (
    <>
    <StrikeGuide />
    {!applyingStrike && <svg
      className="fixed inset-0 w-screen h-screen pointer-events-none z-[25]"
      aria-hidden="true"
    >
      <defs>
        <CardFaceMask id={maskId} />
        <filter id="combat-block-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="rgba(56, 189, 248, 0.85)" />
        </filter>
        <filter id="combat-attack-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="rgba(255, 184, 89, 0.62)" />
        </filter>
      </defs>
      <g mask={`url(#${maskId})`}>

      {/* Unblocked Attackers -> Defending Hero */}
      {unblocked.map((m) => {
        if (!m.hero) return null;
        const dx = m.hero.x - m.attacker.x;
        const dy = m.hero.y - m.attacker.y;
        const cx = m.attacker.x + dx * 0.5;
        const cy = m.attacker.y + dy * 0.5 - 24;

        return (
          <g key={`unblocked-${m.id}`} filter="url(#combat-attack-glow)">
            <path
              d={`M ${m.attacker.x} ${m.attacker.y} Q ${cx} ${cy}, ${m.hero.x} ${m.hero.y}`}
              fill="none"
              stroke="#f4c177"
              strokeWidth="3.5"
              strokeDasharray="8 7"
              strokeLinecap="round"
              opacity="0.7"
            >
              <animate
                attributeName="stroke-dashoffset"
                from="30"
                to="0"
                dur="0.8s"
                repeatCount="indefinite"
              />
            </path>
            <circle
              cx={m.attacker.x}
              cy={m.attacker.y}
              r="7"
              fill="#f4c177"
              stroke="#fef2f2"
              strokeWidth="2"
            />
          </g>
        );
      })}

      {/* Blocker <-> Attacker Shield Lines */}
      {links.map((link) => {
        const dx = link.to.x - link.from.x;
        const dy = link.to.y - link.from.y;
        const offset = (link.order - 1 - (link.total - 1) / 2) * 18;
        const cx = link.from.x + dx * 0.5 + offset;
        const cy = link.from.y + dy * 0.5;
        const midX = 0.25 * link.from.x + 0.5 * cx + 0.25 * link.to.x;
        const midY = 0.25 * link.from.y + 0.5 * cy + 0.25 * link.to.y;

        return (
          <g key={link.id} filter="url(#combat-block-glow)">
            <path
              d={`M ${link.from.x} ${link.from.y} Q ${cx} ${cy}, ${link.to.x} ${link.to.y}`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.9"
            />
            <circle cx={link.from.x} cy={link.from.y} r="5.5" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.5" />
            <circle cx={link.to.x} cy={link.to.y} r="5.5" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.5" />

            {link.isMulti && (
              <g>
                <circle
                  cx={midX}
                  cy={midY}
                  r="11"
                  fill="#0c4a6e"
                  stroke="#7dd3fc"
                  strokeWidth="2"
                />
                <text
                  x={midX}
                  y={midY + 4}
                  textAnchor="middle"
                  fill="#f0f9ff"
                  fontSize="11"
                  fontWeight="800"
                >
                  {link.order}
                </text>
              </g>
            )}
          </g>
        );
      })}
      </g>
    </svg>}
    </>
  );
};
