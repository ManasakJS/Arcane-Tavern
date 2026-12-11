import { describe, expect, it, vi } from 'vitest';
import { startMobileArenaFrames } from './mobileArenaFrames';

function environment() {
  const visibility = new EventTarget();
  const doc = Object.assign(visibility, { hidden: false });
  let next = 0;
  const pending = new Map<number, FrameRequestCallback>();
  const host = {
    requestAnimationFrame: (fn: FrameRequestCallback) => {
      pending.set(++next, fn);
      return next;
    },
    cancelAnimationFrame: (id: number) => { pending.delete(id); },
  };
  const displayFrame = (time: number) => {
    for (const [id, run] of [...pending]) {
      if (pending.delete(id)) run(time);
    }
  };
  const setHidden = (hidden: boolean) => {
    doc.hidden = hidden;
    visibility.dispatchEvent(new Event('visibilitychange'));
  };
  return { doc, host, pending, displayFrame, setHidden };
}

describe('mobile 3D arena frame budget', () => {
  it.each([60, 90, 120])('keeps about 30 3D frames on a %i Hz screen', (hz) => {
    const e = environment();
    const render = vi.fn();
    const stop = startMobileArenaFrames(render, e.host, e.doc);
    for (let i = 0; i < hz; i++) e.displayFrame(i * 1000 / hz);
    expect(render.mock.calls.length).toBeGreaterThanOrEqual(29);
    expect(render.mock.calls.length).toBeLessThanOrEqual(31);
    expect(render.mock.lastCall![0]).toBeLessThan(1);
    stop();
    expect(e.pending.size).toBe(0);
  });

  it('stops when hidden and resumes without animating through time spent away', () => {
    const e = environment();
    const render = vi.fn();
    const stop = startMobileArenaFrames(render, e.host, e.doc);
    e.displayFrame(0);
    e.displayFrame(34);
    e.setHidden(true);
    expect(e.pending.size).toBe(0);
    e.displayFrame(2000);
    expect(render).toHaveBeenCalledTimes(2);
    e.setHidden(false);
    e.displayFrame(5000);
    e.displayFrame(5034);
    expect(render.mock.calls.map(([time]) => time)).toEqual([0, .034, .034, .068]);
    stop();
  });

  it('does not start drawing if mounted in a hidden document', () => {
    const e = environment();
    e.setHidden(true);
    const render = vi.fn();
    const stop = startMobileArenaFrames(render, e.host, e.doc);
    expect(e.pending.size).toBe(0);
    stop();
    e.setHidden(false);
    expect(e.pending.size).toBe(0);
  });
});
