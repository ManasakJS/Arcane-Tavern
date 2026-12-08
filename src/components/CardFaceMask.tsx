import { useLayoutEffect, useRef } from 'react';
import { forEachCardFace } from '@/vfx/domCoords';

/** Paint holes in targeting guides so they never pass across card faces. */
export function CardFaceMask({ id }: { id: string }) {
  const cutout = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    const path = cutout.current;
    const svg = path?.ownerSVGElement;
    if (!path || !svg) return;
    let frame = 0;
    let last = -Infinity;
    const tick = (time: number) => {
      if (time - last >= 26) {
        const segments: string[] = [];
        forEachCardFace(svg.getBoundingClientRect(), (x, y, w, h) => {
          segments.push(`M${x.toFixed(1)},${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`);
        });
        path.setAttribute('d', segments.join(' '));
        last = time;
      }
      frame = window.requestAnimationFrame(tick);
    };
    tick(performance.now());
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <mask id={id} maskUnits="userSpaceOnUse" x="0%" y="0%" width="100%" height="100%">
      <rect width="100%" height="100%" fill="white" />
      <path ref={cutout} fill="black" />
    </mask>
  );
}
