import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameEvent } from '@/engine/events';
import type { FieldBiome, PlayerId } from '@/engine/types';
import { getFieldCenter, getSlotCenter } from '@/vfx/domCoords';
import { FIELD_ASSEMBLY_MS } from './fieldAssemblyMotion';
import type { FieldHalves } from './FieldBiomeTerrain3D';
import './field-transition.css';

type FieldCue = Extract<GameEvent, { type: 'FIELD_PLAYED' }>;
type Scene = { player: FieldBiome; ai: FieldBiome };
export type FieldShift = {
  id: string;
  biome: FieldBiome;
  side: PlayerId;
  from: Scene;
  x: number;
  y: number;
};
export const FIELD_REVEAL_MS = 25;

type Input = Scene & {
  cue: FieldCue | null;
  match: string | null;
  frameRef?: React.RefObject<HTMLDivElement>;
};

const clampPercent = (n: number) => Math.max(5, Math.min(95, n));

function getOrigin(cue: FieldCue, frame: HTMLDivElement | null | undefined) {
  const fallback = { x: 86, y: cue.playerId === 'player' ? 82 : 18 };
  const rect = frame?.getBoundingClientRect();
  const center = getFieldCenter(cue.instanceId) ?? getSlotCenter(cue.playerId, 0, 'FIELD');
  if (!rect || !center || rect.width <= 0 || rect.height <= 0) return fallback;
  return {
    x: clampPercent(100 * center.x / window.innerWidth),
    y: clampPercent(100 * center.y / window.innerHeight),
  };
}

/** Delays only the decorative backdrop, never the displayed Field card or game state. */
export function useFieldTransition({ player, ai, cue, match, frameRef }: Input) {
  const [scene, setScene] = useState<Scene>({ player, ai });
  const [shift, setShift] = useState<FieldShift | null>(null);
  const prev = useRef({ player, ai, match, cueId: cue?.id });
  const reveal = useRef<number>();
  const finish = useRef<number>();
  const clearTimers = () => {
    window.clearTimeout(reveal.current);
    window.clearTimeout(finish.current);
  };

  useLayoutEffect(() => {
    const last = prev.current;
    const matchChanged = last.match !== match;
    prev.current = { player, ai, match, cueId: matchChanged ? cue?.id : cue?.id ?? last.cueId };
    const changed = last.player !== player || last.ai !== ai;
    const playIsNew = Boolean(match && cue && cue.id !== last.cueId &&
      (cue.playerId === 'player' ? player : ai) === cue.biome);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (matchChanged || (changed && (!playIsNew || reduced))) {
      clearTimers();
      setScene({ player, ai });
      setShift(null);
      return;
    }
    if (!cue || !playIsNew || reduced) return;

    clearTimers();
    setShift({
      id: cue.id,
      biome: cue.biome,
      side: cue.playerId,
      from: { player: last.player, ai: last.ai },
      ...getOrigin(cue, frameRef?.current),
    });
    reveal.current = window.setTimeout(() => setScene({ player, ai }), FIELD_REVEAL_MS);
    // Allow slower displays to finish assembling even after compiling a new map shader.
    finish.current = window.setTimeout(() => setShift(null), FIELD_ASSEMBLY_MS + 4500);
  }, [player, ai, cue, match, frameRef]);

  useEffect(() => clearTimers, []);
  const complete = useCallback((id: string) => {
    setShift((current) => current?.id === id ? null : current);
  }, []);
  return { scene, shift, complete };
}

// The CSS-only arena uses two light backgrounds, not two WebGL scenes.
export function FieldTransitionFallback({ shift, previous, current, onFinish, halves }: {
  shift: FieldShift; previous: ReactNode; current: ReactNode; halves?: FieldHalves; onFinish?: (id: string) => void;
}) {
  const style = {
    '--field-shift-x': `${shift.x}%`,
    '--field-shift-y': `${shift.y}%`,
    '--field-shift-duration': `${FIELD_ASSEMBLY_MS}ms`,
  } as CSSProperties;
  return (
    <div key={shift.id} className="arcane-field-css-assembly" style={style} aria-hidden="true">
      <div className="arcane-field-css-past">{previous}</div>
      <div className="arcane-field-css-next" data-flow-half={halves?.top && halves.bottom ? 'both' : halves?.top ? 'top' : 'bottom'}
        onAnimationEnd={() => onFinish?.(shift.id)}>{current}</div>
    </div>
  );
}
