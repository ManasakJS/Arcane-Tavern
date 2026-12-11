import { act, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VfxCanvas } from '@/components/VfxCanvas';
import { useGameStore } from '@/store/useGameStore';
import { ParticleEngine, vfxBus } from '@/vfx';

afterEach(() => vi.restoreAllMocks());

it('sleeps when no battle effects are queued, wakes on combat effects, and cancels hidden work', () => {
  const initialSettings = useGameStore.getState().settings;
  useGameStore.setState({ settings: { ...initialSettings, fxQuality: 'low' } });
  const ctx = { setTransform: vi.fn(), clearRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  const renderParticle = vi.spyOn(ParticleEngine.prototype, 'render').mockImplementation(() => {});
  const queued = new Map<number, FrameRequestCallback>();
  let seq = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
    queued.set(++seq, cb);
    return seq;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { queued.delete(id); });
  let visible = true;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => !visible);

  const mounted = render(<VfxCanvas/>);
  try {
    expect(queued.size).toBe(0);
    const attack = () => vfxBus.emit({ type: 'BUFF_RING', at: { x: 125, y: 225 }, element: 'gold' });
    act(attack);
    expect(queued.size).toBe(1);
    const step = (time: number) => {
      const callbacks = [...queued.values()];
      queued.clear();
      callbacks.forEach(cb => cb(time));
    };
    let time = performance.now();
    for (let i = 0; i < 50 && queued.size; i++) {
      act(() => step(time += 40));
    }
    expect(renderParticle).toHaveBeenCalled();
    expect(ctx.clearRect).toHaveBeenCalled();
    expect(queued.size).toBe(0);

    act(attack);
    expect(queued.size).toBe(1);
    act(() => {
      visible = false;
      document.dispatchEvent(new Event('visibilitychange'));
      attack();
    });
    expect(queued.size).toBe(0);
    act(() => {
      visible = true;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(queued.size).toBe(0);
    act(attack);
    expect(queued.size).toBe(1);
  } finally {
    mounted.unmount();
    useGameStore.setState({ settings: initialSettings });
  }
  expect(queued.size).toBe(0);
});
