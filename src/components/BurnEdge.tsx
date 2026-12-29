import React from 'react';
import './burn-edge.css';

export function BurnEdge({ strength, hand = false }: { strength: number; hand?: boolean }) {
  const level = Math.min(6, Math.max(1, strength));
  return (
    <span aria-hidden="true" className={hand ? 'arcane-burn arcane-burn-hand' : 'arcane-burn'}
      style={{ opacity: 0.58 + level * 0.065 }}>
      {[false, true].map(right => (
        <span key={String(right)} className="arcane-burn-side"
          style={{ height: (hand ? 20 + level * 5 : 30 + level * 9) + '%' }}>
          <i /><i /><i /><b />
        </span>
      ))}
    </span>
  );
}
