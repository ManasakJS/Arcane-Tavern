import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCardFaces, getGuardAnchor, reactToCardHit } from '@/vfx/domCoords';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('local card hit feedback', () => {
  const target = { kind: 'MINION', instanceId: 'target-1' } as const;
  const setup = (reduce: boolean) => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reduce }));
    const card = document.createElement('button');
    card.dataset.targetKind = 'MINION';
    card.dataset.targetId = target.instanceId;
    const cancel = vi.fn();
    const animate = vi.fn().mockReturnValue({ cancel });
    card.animate = animate;
    document.body.append(card);
    return { animate, cancel };
  };

  it('animates only the struck card with a capped movement, cancelling overlapping recoil', () => {
    const { animate, cancel } = setup(false);
    reactToCardHit(target, 99);
    expect(animate).toHaveBeenCalledWith(
      expect.arrayContaining([{ translate: '5px 1px', offset: 0.21 }]),
      expect.objectContaining({ duration: 172 }),
    );
    reactToCardHit(target, 2);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('does not move cards for fully absorbed damage, missing targets, or reduced motion', () => {
    const { animate } = setup(false);
    reactToCardHit(target, 0);
    reactToCardHit({ kind: 'MINION', instanceId: 'missing' }, 4);
    expect(animate).not.toHaveBeenCalled();
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    reactToCardHit(target, 4);
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('combat effects leave cards uncovered', () => {
  it('clears both overlapping card rectangles in canvas coordinates', () => {
    const board = document.createElement('button');
    board.dataset.targetKind = 'MINION';
    board.dataset.targetId = 'board';
    const hand = document.createElement('div');
    hand.dataset.vfxCardFace = '';
    document.body.append(board, hand);
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
      left: 100, top: 110, right: 180, bottom: 210, width: 80, height: 100,
    } as DOMRect);
    vi.spyOn(hand, 'getBoundingClientRect').mockReturnValue({
      left: 142, top: 150, right: 222, bottom: 250, width: 80, height: 100,
    } as DOMRect);
    const clearRect = vi.fn();
    clearCardFaces({ clearRect } as unknown as CanvasRenderingContext2D, {
      left: 5, top: 8, width: 600, height: 500,
    });
    expect(clearRect.mock.calls).toEqual([[94, 101, 82, 102], [136, 141, 82, 102]]);
    expect(getGuardAnchor({ kind: 'MINION', instanceId: 'board' })).toEqual({ x: 193, y: 134 });
  });
});
