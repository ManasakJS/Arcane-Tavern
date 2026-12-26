import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import { createEmptyStatuses, type MinionInstance } from '@/engine';
import { fitGroundCamera } from '../arena3d/ArenaGroundLayout';
import {
  areAnchorsClose,
  BACK_ROW_Z,
  BACK_SLOT_COUNT,
  BACK_SLOT_SIZE,
  BACK_SLOT_X,
  FIELD_SIZE,
  getBackSlotWorldPos,
  getCreatureSlotWorldPos,
  projectArenaAnchors,
} from '../arena3d/arenaSlotCoords';
import { SunMoonDial } from '../arena3d/SunMoonDial';
import { BoardMinionToken } from '../CardView';

function makeTestMinion(): MinionInstance {
  return {
    instanceId: 'test-minion-1',
    cardId: 'dawn_squire',
    ownerId: 'player',
    slotIndex: 0,
    attack: 2,
    health: 3,
    maxHealth: 3,
    baseAttack: 1,
    baseHealth: 2,
    armor: 1,
    keywords: ['VIGILANCE'],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    statuses: {
      ...createEmptyStatuses(),
      burn: 1,
      burnRemainingMs: 10000,
    },
  };
}

describe('arenaSlotCoords & 3D projected anchors', () => {
  it.each([
    [1280, 800, 80, 120, 1120, 406],
    [1100, 650, 28, 116, 1044, 213],
    [1920, 1080, 120, 140, 1680, 560],
  ])(
    'projects ordered, non-overlapping 3D anchors within stage bounds at %i × %i',
    (vw, vh, left, top, boardWidth, boardHeight) => {
      const camera = new PerspectiveCamera(36, vw / vh, 0.5, 80);
      fitGroundCamera(
        camera,
        { width: vw, height: vh },
        { left, top, width: boardWidth, height: boardHeight },
      );

      const anchors = projectArenaAnchors(
        camera,
        { width: vw, height: vh },
        { left: 0, top: top - 20 },
        { width: vw, height: boardHeight + 40 },
      );

      expect(anchors.creatures.ai).toHaveLength(7);
      expect(anchors.creatures.player).toHaveLength(7);
      expect(anchors.backSlots.ai).toHaveLength(BACK_SLOT_COUNT);
      expect(anchors.backSlots.player).toHaveLength(BACK_SLOT_COUNT);

      const allRects = [
        anchors.boardRect,
        anchors.aiRowRect,
        anchors.playerRowRect,
        ...anchors.creatures.ai,
        ...anchors.creatures.player,
        ...anchors.backSlots.ai,
        ...anchors.backSlots.player,
        anchors.fields.ai,
        anchors.fields.player,
        anchors.decks.ai,
        anchors.decks.player,
        anchors.graveyards.ai,
        anchors.graveyards.player,
      ];

      for (const rect of allRects) {
        expect(Number.isFinite(rect.left)).toBe(true);
        expect(Number.isFinite(rect.top)).toBe(true);
        expect(rect.width).toBeGreaterThan(10);
        expect(rect.height).toBeGreaterThan(10);
        expect(rect.left).toBeGreaterThanOrEqual(0);
        expect(rect.left + rect.width).toBeLessThanOrEqual(vw + 0.5);
      }

      // Monotonic X ordering and zero overlap between adjacent creature slots
      for (let i = 0; i < 6; i += 1) {
        const aiCurr = anchors.creatures.ai[i];
        const aiNext = anchors.creatures.ai[i + 1];
        expect(aiCurr.left + aiCurr.width).toBeLessThan(aiNext.left);

        const plCurr = anchors.creatures.player[i];
        const plNext = anchors.creatures.player[i + 1];
        expect(plCurr.left + plCurr.width).toBeLessThan(plNext.left);
      }

      // Monotonic X ordering and zero overlap between adjacent back-row slots and Field
      for (let i = 0; i < BACK_SLOT_COUNT - 1; i += 1) {
        const aiBackCurr = anchors.backSlots.ai[i];
        const aiBackNext = anchors.backSlots.ai[i + 1];
        expect(aiBackCurr.left + aiBackCurr.width).toBeLessThan(aiBackNext.left);

        const plBackCurr = anchors.backSlots.player[i];
        const plBackNext = anchors.backSlots.player[i + 1];
        expect(plBackCurr.left + plBackCurr.width).toBeLessThan(plBackNext.left);
      }
      expect(
        anchors.backSlots.ai[BACK_SLOT_COUNT - 1].left +
          anchors.backSlots.ai[BACK_SLOT_COUNT - 1].width,
      ).toBeLessThan(anchors.fields.ai.left);
      expect(
        anchors.backSlots.player[BACK_SLOT_COUNT - 1].left +
          anchors.backSlots.player[BACK_SLOT_COUNT - 1].width,
      ).toBeLessThan(anchors.fields.player.left);

      // Back-row slots sit on the same horizontal plane as the Field slot with matching Field dimensions
      for (const side of ['ai', 'player'] as const) {
        const fieldRect = anchors.fields[side];
        for (let i = 0; i < BACK_SLOT_COUNT; i += 1) {
          const slotRect = anchors.backSlots[side][i];
          expect(Math.abs(slotRect.cy - fieldRect.cy)).toBeLessThan(1.5);
          expect(Math.abs(slotRect.height - fieldRect.height)).toBeLessThan(1.5);
        }
      }

      // AI row strictly above Player row
      expect(anchors.aiRowRect.top + anchors.aiRowRect.height).toBeLessThan(
        anchors.playerRowRect.top,
      );

      // Back-row piles remain separated vertically from creature rows
      expect(anchors.decks.ai.top + anchors.decks.ai.height).toBeLessThan(
        anchors.aiRowRect.top + 8,
      );
      expect(anchors.decks.player.top).toBeGreaterThan(
        anchors.playerRowRect.top + anchors.playerRowRect.height - 8,
      );

      // Perspective depth: far AI row is narrower than near Player row
      expect(anchors.creatures.ai[3].width).toBeLessThan(
        anchors.creatures.player[3].width,
      );

      expect(areAnchorsClose(anchors, anchors)).toBe(true);

      const shiftedBack = {
        ...anchors,
        backSlots: {
          ...anchors.backSlots,
          player: anchors.backSlots.player.map((r, i) =>
            i === 1 ? { ...r, left: r.left + 3 } : r,
          ),
        },
      };
      expect(areAnchorsClose(anchors, shiftedBack)).toBe(false);
    },
  );

  it('aligns the 3 back-row slots cleanly beneath creature slots 1–3 with exact Field dimensions', () => {
    expect(BACK_SLOT_COUNT).toBe(3);
    expect(BACK_SLOT_SIZE).toEqual(FIELD_SIZE);
    for (let i = 0; i < BACK_SLOT_COUNT; i += 1) {
      const [aiCreatureX] = getCreatureSlotWorldPos('ai', i);
      const [aiBackX, , aiBackZ] = getBackSlotWorldPos('ai', i);
      const [plBackX, , plBackZ] = getBackSlotWorldPos('player', i);

      expect(aiBackX).toBeCloseTo(aiCreatureX, 5);
      expect(plBackX).toBeCloseTo(BACK_SLOT_X[i], 5);
      expect(aiBackZ).toBeCloseTo(BACK_ROW_Z.ai, 5);
      expect(plBackZ).toBeCloseTo(BACK_ROW_Z.player, 5);
    }
  });

  it('renders BoardMinionToken in render3DOverlay mode with crisp 2D badges and without 2D card frame/name strip', () => {
    const minion = makeTestMinion();
    const { container } = render(
      <BoardMinionToken
        minion={minion}
        isPlayerMinion
        isAttackable={false}
        isTargetable={false}
        isAttacking={false}
        isTakingDamage={false}
        isBuffed={false}
        floatingIndicators={[]}
        onClick={vi.fn()}
        isFlank
        render3DOverlay
      />,
    );

    const btn = screen.getByRole('button');
    expect(btn.getAttribute('data-target-kind')).toBe('MINION');
    expect(btn.getAttribute('data-target-id')).toBe('test-minion-1');

    // Crisp 2D stats, armor, burn, and flank badge remain
    expect(screen.getByText('2/3')).toBeTruthy();
    expect(screen.getByTitle('Armor 1')).toBeTruthy();
    expect(screen.getByTitle(/Burn 1/)).toBeTruthy();
    expect(screen.getByText('FLANK')).toBeTruthy();

    // 2D card frame, ground shadow, and truncated Thai name strip are omitted in 3D overlay mode
    expect(container.querySelector('.rarity-board')).toBeNull();
    expect(container.querySelector('.board-card-ground-shadow')).toBeNull();
    expect(container.querySelector('.board-card-depth-face')).toBeNull();
  });

  it('renders SunMoonDial celestial filigree pendant for DAY and NIGHT and toggles tooltip', () => {
    const { rerender } = render(
      <SunMoonDial
        anchored
        timeOfDay="DAY"
        turnsUntilShift={7}
        cycleProgress={0.3}
      />,
    );

    const dayBtn = screen.getByRole('button', {
      name: /กลางวัน \(DAY\).*7 เทิร์น/,
    });
    expect(dayBtn).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();

    fireEvent.click(dayBtn);
    expect(screen.getByRole('tooltip')).toBeTruthy();

    rerender(
      <SunMoonDial
        anchored
        timeOfDay="NIGHT"
        turnsUntilShift={2}
        cycleProgress={0.8}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: /กลางคืน \(NIGHT\).*2 เทิร์น/,
      }),
    ).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });
});
