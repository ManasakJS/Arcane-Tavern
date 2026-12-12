import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './DeckDoorTransition.css';

const base = import.meta.env.BASE_URL;
const left = `${base}ui/ancient-deck-door-left.webp`;
const right = `${base}ui/ancient-deck-door-right.webp`;
const riseDurationMs = 800;
const openDurationMs = 1200;
const animationGraceMs = 150;
const surface = {
  '--deck-door-rise-ms': `${riseDurationMs}ms`,
  '--deck-door-open-ms': `${openDurationMs}ms`,
  '--deck-door-art-left': `url("${left}")`,
  '--deck-door-art-right': `url("${right}")`,
} as CSSProperties;

export function preloadDeckDoor() {
  if (typeof Image === 'undefined') return;
  for (const path of [left, right]) {
    const image = new Image();
    image.src = path;
  }
}

type Destination = () => void;
type Prepare = () => Promise<unknown>;
const immediate = (destination: Destination) => destination();
const ignore = () => {};
const DeckDoorContext = createContext<{ start: (destination: Destination, prepare?: Prepare) => void; cancel: () => void }>({ start: immediate, cancel: ignore });

export const useDeckDoor = () => useContext(DeckDoorContext);

export function DeckDoorProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const current = useRef<{ destination: Destination; ready?: Promise<unknown> } | null>(null);
  const cancel = useCallback(() => {
    current.current = null;
    setActive(false);
  }, []);
  const start = useCallback((destination: Destination, prepare?: Prepare) => {
    if (current.current) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      destination();
      return;
    }
    current.current = { destination, ready: prepare?.().catch(() => undefined) };
    setActive(true);
  }, []);
  const reveal = useCallback(() => {
    const request = current.current;
    if (request?.ready) {
      return request.ready.then(() => {
        if (request === current.current) request.destination();
      });
    }
    request?.destination();
  }, []);
  useEffect(() => {
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) preloadDeckDoor();
  }, []);
  return <DeckDoorContext.Provider value={{ start, cancel }}>
    {children}
    {active && <DeckDoorTransition onCovered={reveal} onFinish={cancel} />}
  </DeckDoorContext.Provider>;
}

function DeckDoorTransition({ onCovered, onFinish }: { onCovered: () => void | Promise<void>; onFinish: () => void }) {
  const [opening, setOpening] = useState(false);
  const handedOff = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const reveal = useCallback(() => {
    if (handedOff.current) return;
    handedOff.current = true;
    const ready = onCovered();
    if (ready) void ready.then(() => { if (mounted.current) setOpening(true); });
    else setOpening(true);
  }, [onCovered]);

  useEffect(() => {
    // Recover even if a browser drops a CSS animationend event.
    const timer = window.setTimeout(opening ? onFinish : reveal,
      (opening ? openDurationMs : riseDurationMs) + animationGraceMs);
    return () => window.clearTimeout(timer);
  }, [onFinish, opening, reveal]);

  return createPortal(
    <div className="deck-door-transition" style={surface} aria-hidden="true" data-deck-door=""
      data-phase={opening ? 'opening' : 'covering'}>
      <div className="deck-door-stage" onAnimationEnd={(event) => {
        if (!opening && event.target === event.currentTarget) reveal();
      }}>
        <div className="deck-door-seam" />
        <div className="deck-door-leaf deck-door-leaf--left" onAnimationEnd={opening ? onFinish : undefined} />
        <div className="deck-door-leaf deck-door-leaf--right" />
      </div>
    </div>,
    document.body,
  );
}
