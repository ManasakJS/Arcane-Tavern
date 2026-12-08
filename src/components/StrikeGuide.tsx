import { useId, useLayoutEffect, useState } from 'react';
import { findCardDef } from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import { getTargetCenter, stopAtCardEdge, type Point } from '@/vfx';
import { CardFaceMask } from './CardFaceMask';
import './strike-guide.css';

interface Arc {
  id: string;
  from: Point;
  tip: Point;
  fire: boolean;
}

export function StrikeGuide() {
  const mask = useId();
  const active = useGameStore((s) => s.activeEvent);
  const quality = useGameStore((s) => s.settings.fxQuality);
  const [arc, setArc] = useState<Arc | null>(null);

  useLayoutEffect(() => {
    if (!active || (active.type !== 'COMBAT_STRIKE' && active.type !== 'ATTACK_DECLARED')) return;
    const from = getTargetCenter({kind: 'MINION', instanceId: active.attackerInstanceId});
    const end = getTargetCenter(active.target);
    if (!from || !end || Math.hypot(end.x-from.x,end.y-from.y) < 15) return;
    const tip = stopAtCardEdge(from,end);
    const state = useGameStore.getState().displayState;
    const minion = state && [...state.players.player.board, ...state.players.ai.board]
      .find((m) => m?.instanceId === active.attackerInstanceId);
    const card = minion ? findCardDef(minion.cardId) : undefined;
    const fire = card?.color === 'RED' && (card.rarity === 'LEGENDARY' || (active.type === 'COMBAT_STRIKE' && active.amount >= 5));
    setArc({id:active.id,from,tip,fire});
  }, [active]);

  if (!arc) return null;
  const { from,tip,fire,id } = arc;
  const dx=tip.x-from.x,dy=tip.y-from.y,dist=Math.hypot(dx,dy);
  const bend=Math.min(49,dist*.14)*(dx<0?-1:1);
  const mid={x:from.x+dx*.49-dy/Math.max(1,dist)*bend,y:from.y+dy*.48+dx/Math.max(1,dist)*bend};
  const a=Math.atan2(tip.y-mid.y,tip.x-mid.x);
  const vertex=(back:number,side:number)=>`${tip.x-Math.cos(a)*back-Math.sin(a)*side},${tip.y-Math.sin(a)*back+Math.cos(a)*side}`;
  const d=`M ${from.x} ${from.y} Q ${mid.x} ${mid.y}, ${tip.x} ${tip.y}`;
  return (
    <svg data-tavern-gesture={fire ? 'ember-strike' : 'gold-strike'} className="fixed inset-0 h-screen w-screen pointer-events-none z-[39]" aria-hidden="true">
      <defs><CardFaceMask id={mask} /></defs>
      <g key={id} className="tavern-strike-life" mask={`url(#${mask})`} onAnimationEnd={(event) => { if (event.animationName === "tavern-strike-life") setArc((current) => current?.id === id ? null : current); }}>
        <path d={d} pathLength="1" className="tavern-strike-draw" fill="none" stroke={fire?'#ff713c':'#d4a45c'} strokeWidth={quality==='high'?7:4} opacity=".34" strokeLinecap="round" />
        <path d={d} pathLength="1" className="tavern-strike-draw" fill="none" stroke={fire?'#ffd18b':'#ffecaf'} strokeWidth="2.3" strokeLinecap="round" />
        {fire && quality==='high' && <path d={d} fill="none" stroke="#ff9c56" strokeWidth="3.3" strokeDasharray="1 13 2 23" strokeLinecap="round" className="tavern-ember-flow" />}
        <polygon className="tavern-strike-tip" points={[vertex(0,0),vertex(12,5),vertex(8,0),vertex(12,-5)].join(' ')} fill={fire?'#ffd596':'#fff2bf'} />
      </g>
    </svg>
  );
}
