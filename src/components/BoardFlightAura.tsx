import { useId } from 'react';
import './board-flight-aura.css';

/** Decoration only: its coordinates never become a card hitbox. */
export function BoardFlightAura({ quiet }: { quiet: boolean }) {
  const uid = useId();
  const windId = `${uid}-wind`;
  const plumeId = `${uid}-plume`;
  const featherId = `${uid}-feather`;
  return (
    <svg data-flight-aura="" data-quiet={quiet} aria-hidden="true" focusable="false"
      className="board-flight-aura" viewBox="0 0 120 120" preserveAspectRatio="none">
      <defs>
        <linearGradient id={windId} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#c7efff" stopOpacity="0" />
          <stop offset=".28" stopColor="#e8fbff" stopOpacity=".92" />
          <stop offset=".72" stopColor="#aaddf1" stopOpacity=".71" />
          <stop offset="1" stopColor="#85d1ed" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={plumeId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff8e5" />
          <stop offset=".49" stopColor="#fffdf3" />
          <stop offset="1" stopColor="#a6c6d4" />
        </linearGradient>
        <g id={featherId}>
          <path fill={`url(#${plumeId})`} d="M-9 4C-7 1-5-2-1-3.5L-3-1.1C1-3.8 5-5.4 10-4.4 8-2.7 6-1.6 4-.9l2-.3C4 1.8.6 4.3-3 4.4l1.7-1.6C-4.4 4.4-6.7 4.9-9 4Z" />
          <path className="board-flight-quill" d="M-11 6Q-4 .5 8-3.9m-11 5L1-2.5m-2 3.1 4 1M2-.7l3-2M2.8-1.3l3 .2" />
        </g>
      </defs>
      <g stroke={`url(#${windId})`} className="board-flight-ribbons">
        <path data-flight-ribbon="" className="board-flight-ribbon" pathLength="100"
          d="M25 115C1 107-.5 83 6 58 13 32 2 18 26 5" />
        <path data-flight-ribbon="" className="board-flight-ribbon board-flight-ribbon--far" pathLength="100"
          d="M90 4C117 8 121 32 113 54 104 76 119 97 94 115" />
        {!quiet && <>
          <path data-flight-ribbon="" className="board-flight-ribbon board-flight-ribbon--fine" pathLength="100"
            d="M17 112C-5 99-6 79 1 57 9 32 2 27 12 17" />
          <path data-flight-ribbon="" className="board-flight-ribbon board-flight-ribbon--fine board-flight-ribbon--far" pathLength="100"
            d="M107 11C126 24 125 46 118 59 111 77 120 91 108 103" />
        </>}
      </g>
      <g data-flight-feather="" className="board-flight-drift">
        <use className="board-flight-tumble" href={`#${featherId}`} />
      </g>
      {!quiet && <g data-flight-feather="" className="board-flight-drift board-flight-drift--far">
        <use className="board-flight-tumble" href={`#${featherId}`} />
      </g>}
      <g className="board-flight-still">
        <use href={`#${featherId}`} transform="translate(104 17) rotate(35) scale(.82)" />
        <path fill="none" stroke={`url(#${windId})`} strokeWidth="1.2" d="M4 79Q1 54 12 36" />
      </g>
    </svg>
  );
}
