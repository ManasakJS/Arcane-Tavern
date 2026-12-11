import React, { useState } from 'react';
import { useGameStore } from '@/store/useGameStore';
import './placement-landing.css';

interface PlacementLandingProps {
  animate: boolean;
  fillContainer?: boolean;
  fitToSlot?: boolean;
  children: React.ReactNode;
}

function PlacementGlyph({ onComplete }: { onComplete: () => void }) {
  const detailed = useGameStore((s) => s.settings.fxQuality === 'high');
  return (
    <svg
      aria-hidden="true"
      className={`tavern-placement-rune${detailed ? ' tavern-placement-rune-detailed' : ''}`}
      viewBox="0 0 100 100"
      fill="none"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onComplete();
      }}
    >
      {detailed && <circle cx="50" cy="50" r="43" className="tavern-placement-halo" />}
      <circle cx="50" cy="50" r="41" pathLength="1" className="tavern-placement-rune-trace" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M50 16 84 50 50 84 16 50ZM50 5v11m34 34h11M50 84v11M5 50h11"
        pathLength="1"
        className="tavern-placement-rune-trace tavern-placement-rune-sigil"
        stroke="#ffe8ab"
        strokeWidth="1.4"
      />
      {detailed && (
        <g className="tavern-placement-detail">
          <circle cx="50" cy="50" r="35.5" stroke="currentColor" strokeWidth=".75" strokeDasharray="1 3" opacity=".85" />
          <path d="M13 31 9 40m51-30 9 4m20 46-4 9m-44 20-9-4" stroke="#fff4c6" strokeWidth="1.4" strokeLinecap="round" />
          <path className="tavern-placement-glint" d="M2 50 6 46 10 50 6 54ZM92 50 96 46 100 50 96 54Z" fill="#fff4cf" />
          <path className="tavern-placement-glint tavern-placement-glint-second" d="M10 66 12.5 62 15 66 12.5 70ZM81 24 83.5 20 86 24 83.5 28ZM67 90 69.5 86 72 90 69.5 94Z" fill="#efd08c" />
        </g>
      )}
    </svg>
  );
}

/** The keyed wrapper keeps the entrance visible after the next game event arrives. */
export function PlacementLanding({ animate, fillContainer = false, fitToSlot = false, children }: PlacementLandingProps) {
  const [landing, setLanding] = useState(animate);
  const sizeClass = fillContainer ? ' w-full h-full' : '';
  return (
    <>
      {landing && (
        <div aria-hidden="true" className="tavern-placement-plane">
          <PlacementGlyph onComplete={() => setLanding(false)} />
        </div>
      )}
      <div className={`${landing ? 'tavern-placement-landing' : 'relative'}${sizeClass}${fitToSlot ? ' mobile-board-card-frame' : ''}`}>
        {children}
      </div>
    </>
  );
}
