// The 3D scenery has its own display budget; game input, timers and 2D VFX do not.
const FRAME_MS = 1000 / 30;

export function startMobileArenaFrames(
  render: (elapsedSeconds: number) => void,
  host: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> = window,
  doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> = document,
): () => void {
  let frame: number | null = null;
  let previousTick: number | null = null;
  let nextRender = 0;
  let elapsed = 0;

  const tick = (now: number) => {
    frame = null;
    if (doc.hidden) return;
    if (previousTick === null) nextRender = now;
    else elapsed += now - previousTick;
    previousTick = now;

    if (now >= nextRender - 0.75) {
      nextRender = Math.max(nextRender + FRAME_MS, now + FRAME_MS / 2);
      render(elapsed / 1000);
    }
    frame = host.requestAnimationFrame(tick);
  };

  const sync = () => {
    if (doc.hidden) {
      if (frame !== null) host.cancelAnimationFrame(frame);
      frame = null;
      previousTick = null;
    } else if (frame === null) {
      frame = host.requestAnimationFrame(tick);
    }
  };

  doc.addEventListener('visibilitychange', sync);
  sync();
  return () => {
    doc.removeEventListener('visibilitychange', sync);
    if (frame !== null) host.cancelAnimationFrame(frame);
  };
}
