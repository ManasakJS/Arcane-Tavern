import React from 'react';
import desktopArt from '@/assets/tavern/arcane-sanctum.webp';
import portraitArt from '@/assets/tavern/arcane-sanctum-portrait.webp';
import './LobbyIdleScene.css';

const embers = [
  { x: 918, y: 611, r: 2.8, delay: -7, drift: 29, lift: 96 },
  { x: 959, y: 516, r: 2.2, delay: -3, drift: -21, lift: 87 },
  { x: 1024, y: 691, r: 2.6, delay: -10, drift: 47, lift: 160 },
  { x: 1090, y: 638, r: 2.0, delay: -4, drift: -31, lift: 118 },
  { x: 1153, y: 510, r: 2.6, delay: -9, drift: 38, lift: 93 },
  { x: 1207, y: 574, r: 2.1, delay: -2, drift: -22, lift: 136 },
  { x: 1250, y: 704, r: 2.5, delay: -6, drift: 23, lift: 170 },
  { x: 1482, y: 577, r: 2.3, delay: -1, drift: 28, lift: 134 },
  { x: 1510, y: 696, r: 2.8, delay: -9, drift: 36, lift: 170 },
  { x: 1610, y: 651, r: 3.0, delay: -8, drift: -33, lift: 117 },
  { x: 1685, y: 518, r: 2.6, delay: -6, drift: 34, lift: 97 },
  { x: 1759, y: 639, r: 2.2, delay: -2, drift: -32, lift: 163 },
] as const;

/** Overlay coordinates match the original 1942×809 art and the same portrait crop.
 *  Entirely CSS timed: no canvas loop, video, layout-driven motion, or input listeners. */
function ArcaneLight({ portrait }: { portrait?: boolean }) {
  return (
    <svg
      className={`lobby-idle__fx lobby-idle__motion lobby-idle__fx--${portrait ? 'portrait' : 'wide'}`}
      viewBox={portrait ? '1025 0 760 809' : '0 0 1942 809'}
      focusable="false"
    >
      <g transform="translate(1409 290)">
        <g className="lobby-idle__outer">
          <circle className="lobby-idle__halo" r="193" pathLength="360" strokeDasharray="82 161 21 96" />
          <circle className="lobby-idle__gold" r="193" pathLength="360" strokeDasharray="53 191 14 102" />
          <path className="lobby-idle__diamond" d="M193-8l3 5 5 3-5 3-3 5-3-5-5-3 5-3Z" />
        </g>
        <g className="lobby-idle__inner">
          <ellipse className="lobby-idle__violet" rx="127" ry="120" pathLength="360" strokeDasharray="67 98 41 154" />
          <path className="lobby-idle__rune" d="M0-121l4 8 7 4-7 4-4 8-4-8-7-4 7-4z M0 106l5 8-5 8-5-8z" />
        </g>
        <path className="lobby-idle__axis" d="M-107 0Q0-75 107 0Q0 75-107 0Z" />
      </g>
      <g aria-hidden="true">
        {embers.map((e) => (
          <circle key={e.x} cx={e.x} cy={e.y} r={e.r}
            className="lobby-idle__ember"
            style={{
              '--delay': `${e.delay}s`,
              '--drift': `${e.drift}px`,
              '--lift': `-${e.lift}px`,
            } as React.CSSProperties}
          />
        ))}
      </g>
    </svg>
  );
}

export function LobbyIdleScene({ animate }: { animate: boolean }) {
  return (
    <div className={`lobby-idle${animate ? ' lobby-idle--animated' : ''}`} aria-hidden="true">
      <div className="lobby-idle__stage">
        <picture>
          <source media="(max-width: 680px)" srcSet={portraitArt} />
          <img className="lobby-idle__art" src={desktopArt} alt="" draggable={false} fetchPriority="high" />
        </picture>
        {animate && <>
          <div className="lobby-idle__mist lobby-idle__motion" />
          <div className="lobby-idle__candlelight lobby-idle__motion" />
          <ArcaneLight />
          <ArcaneLight portrait />
        </>}
      </div>
      <div className="lobby-idle__scrim" />
      {animate && <div className="lobby-idle__foil lobby-idle__motion" />}
    </div>
  );
}
