import { creatureSleepStacks } from '@/engine/greenHydraQueen';
import { isFrozen } from '@/engine/types';
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  FieldInstance,
  GameState,
  MinionInstance,
  PlayerId,
  TargetRef,
} from '@/engine/types';
import {
  canActivateAbility,
  canAttackCreature,
  findCardDef,
  getValidBlockTargets,
  getEffectiveCreatureStats,
  isCenterSlot,
  isFlankSlot,
  MAX_CREATURE_SLOTS,
} from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';
import {
  ALTAR_SLOT_SIZE,
  ALTAR_SLOT_X,
  ARENA_SURFACE_Y,
  BACK_ROW_Z,
  CARD_DEPTH,
  CARD_THICKNESS,
  CARD_WIDTH,
  DECK_X,
  FIELD_SIZE,
  FIELD_X,
  getCreatureSlotWorldPos,
  getDeckWorldPos,
  getFieldWorldPos,
  getGraveyardWorldPos,
  getHeroWorldPos,
  GRAVEYARD_X,
  PILE_SIZE,
} from './arenaSlotCoords';
import {
  getCardBackTexture,
  getCardFrontTexture,
  getDeckEdgeTexture,
  RARITY_TRIM_PALETTES,
} from './cardTextureCache';
import { CardFrostShell3D } from './FreezeVfx3D';
import { CardWetShell3D } from './WetVfx3D';
import { CardBurnShell3D } from './BurnVfx3D';

export interface ArenaCards3DProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex: number | null;
  fxQuality: ArenaFxQuality;
  timeOfDay?: 'DAY' | 'NIGHT';
  compactCreatureCards?: boolean;
  compactGpu?: boolean;
}

const WHITE_COLOR = new THREE.Color('#ffffff');
const TAPPED_TINT = new THREE.Color('#b6c0cf');
const GRAVE_TINT = new THREE.Color('#c4bcd0');
const FREEZE_EMISSIVE = new THREE.Color('#38bdf8');
const BURN_EMISSIVE = new THREE.Color('#f97316');
const SLEEP_EMISSIVE = new THREE.Color('#6366f1');
const NO_EMISSIVE = new THREE.Color('#000000');

const CARD_NIGHT_FILL = 0.64;

/** Adds neutral, art-shaped fill after the normal lighting and status emissive.
 * It follows the face tint (including tapped/graveyard states), not the table's shadows.
 */
/** Matte tabletop card-art surface parameters preventing harsh moonlight glare while keeping metallic rims crisp. */
export const BOARD_CARD_FACE_MATERIAL_TUNING = {
  roughness: 0.78,
  metalness: 0.0,
  envMapIntensity: 0.36,
} as const;

function addCardFaceFill(material: THREE.MeshStandardMaterial, fill: THREE.IUniform<number>) {
  material.customProgramCacheKey = () => 'readable-tabletop-card-face';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tabletopCardNightFill = fill;
    shader.fragmentShader = 'uniform float tabletopCardNightFill;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * tabletopCardNightFill;',
      );
  };
}


function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

type CarvedSlotVariant =
  | 'normal_day'
  | 'normal_night'
  | 'flank'
  | 'center'
  | 'pick'
  | 'drag'
  | 'aura'
  | 'field'
  | 'deck'
  | 'graveyard';

const CARVED_SLOT_PALETTES: Record<
  CarvedSlotVariant,
  {
    border: string;
    innerBevel: string;
    recessTop: string;
    recessBottom: string;
    accents: boolean;
    dashed?: boolean;
  }
> = {
  normal_day: {
    border: 'rgba(134, 102, 56, 0.58)',
    innerBevel: 'rgba(255, 248, 226, 0.52)',
    recessTop: 'rgba(58, 40, 20, 0.34)',
    recessBottom: 'rgba(36, 24, 12, 0.16)',
    accents: false,
  },
  normal_night: {
    border: 'rgba(142, 168, 216, 0.44)',
    innerBevel: 'rgba(191, 219, 254, 0.18)',
    recessTop: 'rgba(6, 10, 24, 0.36)',
    recessBottom: 'rgba(15, 23, 46, 0.20)',
    accents: false,
  },
  flank: {
    border: 'rgba(198, 146, 56, 0.84)',
    innerBevel: 'rgba(254, 243, 199, 0.42)',
    recessTop: 'rgba(42, 26, 10, 0.38)',
    recessBottom: 'rgba(54, 34, 14, 0.18)',
    accents: true,
  },
  center: {
    border: 'rgba(56, 178, 226, 0.82)',
    innerBevel: 'rgba(224, 242, 254, 0.36)',
    recessTop: 'rgba(8, 24, 38, 0.36)',
    recessBottom: 'rgba(14, 38, 56, 0.18)',
    accents: true,
  },
  pick: {
    border: 'rgba(110, 231, 183, 0.92)',
    innerBevel: 'rgba(167, 243, 208, 0.32)',
    recessTop: 'rgba(6, 78, 59, 0.38)',
    recessBottom: 'rgba(16, 185, 129, 0.22)',
    accents: true,
    dashed: true,
  },
  drag: {
    border: 'rgba(167, 243, 208, 0.98)',
    innerBevel: 'rgba(209, 250, 229, 0.38)',
    recessTop: 'rgba(5, 150, 105, 0.45)',
    recessBottom: 'rgba(16, 185, 129, 0.28)',
    accents: true,
    dashed: true,
  },
  aura: {
    border: 'rgba(251, 191, 36, 0.84)',
    innerBevel: 'rgba(254, 240, 138, 0.28)',
    recessTop: 'rgba(120, 53, 15, 0.30)',
    recessBottom: 'rgba(180, 83, 9, 0.18)',
    accents: true,
  },
  field: {
    border: 'rgba(168, 126, 62, 0.72)',
    innerBevel: 'rgba(254, 243, 199, 0.34)',
    recessTop: 'rgba(34, 22, 12, 0.40)',
    recessBottom: 'rgba(44, 30, 18, 0.22)',
    accents: true,
  },
  deck: {
    border: 'rgba(184, 118, 34, 0.66)',
    innerBevel: 'rgba(253, 230, 138, 0.28)',
    recessTop: 'rgba(32, 20, 10, 0.38)',
    recessBottom: 'rgba(42, 28, 16, 0.22)',
    accents: false,
  },
  graveyard: {
    border: 'rgba(147, 82, 216, 0.64)',
    innerBevel: 'rgba(233, 213, 255, 0.24)',
    recessTop: 'rgba(24, 14, 36, 0.40)',
    recessBottom: 'rgba(34, 18, 48, 0.22)',
    accents: false,
  },
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createCarvedSlotTexture(variant: CarvedSlotVariant): THREE.CanvasTexture {
  const w = 256;
  const h = 332;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const pal = CARVED_SLOT_PALETTES[variant];
    const pad = 10;
    const radius = 22;

    // Subtle recessed carved interior
    const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, pal.recessTop);
    grad.addColorStop(0.55, pal.recessBottom);
    grad.addColorStop(1, pal.recessBottom);
    drawRoundedRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.fillStyle = grad;
    ctx.fill();

    // Directional sunken stone shadow (top & right edges cast by upper-right sunlight)
    ctx.save();
    drawRoundedRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.clip();
    const topLip = ctx.createLinearGradient(0, pad, 0, pad + 26);
    topLip.addColorStop(0, 'rgba(18, 11, 5, 0.42)');
    topLip.addColorStop(1, 'rgba(18, 11, 5, 0)');
    ctx.fillStyle = topLip;
    ctx.fillRect(pad, pad, w - pad * 2, 28);

    const rightLip = ctx.createLinearGradient(w - pad, 0, w - pad - 24, 0);
    rightLip.addColorStop(0, 'rgba(18, 11, 5, 0.32)');
    rightLip.addColorStop(1, 'rgba(18, 11, 5, 0)');
    ctx.fillStyle = rightLip;
    ctx.fillRect(w - pad - 26, pad, 26, h - pad * 2);

    // Subtle chiselled catchlight along bottom & left interior step
    const botCatch = ctx.createLinearGradient(0, h - pad, 0, h - pad - 18);
    botCatch.addColorStop(0, pal.innerBevel);
    botCatch.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = botCatch;
    ctx.fillRect(pad, h - pad - 18, w - pad * 2, 18);

    // Subtle inner engraved stone frame & temple diamond watermark at slot center
    drawRoundedRectPath(ctx, pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2, radius - 6);
    ctx.strokeStyle = pal.border;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.globalAlpha = 0.16;
    ctx.fillStyle = pal.border;
    const mx = w * 0.5;
    const my = h * 0.5;
    ctx.beginPath();
    ctx.moveTo(mx, my - 15);
    ctx.lineTo(mx + 11, my);
    ctx.lineTo(mx, my + 15);
    ctx.lineTo(mx - 11, my);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Inner stone bevel catchlight
    drawRoundedRectPath(ctx, pad + 3, pad + 3, w - (pad + 3) * 2, h - (pad + 3) * 2, radius - 3);
    ctx.strokeStyle = pal.innerBevel;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main hairline engraved stone border
    ctx.save();
    if (pal.dashed) {
      ctx.setLineDash([14, 9]);
    }
    drawRoundedRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = pal.accents ? 3.5 : 2.5;
    ctx.stroke();
    ctx.restore();

    // Engraved corner L-brackets for focal slots
    if (pal.accents) {
      const cLen = 22;
      const cOff = pad + 7;
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const corners: [number, number, number, number][] = [
        [cOff, cOff, 1, 1],
        [w - cOff, cOff, -1, 1],
        [cOff, h - cOff, 1, -1],
        [w - cOff, h - cOff, -1, -1],
      ];
      corners.forEach(([cx, cy, sx, sy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + sx * cLen, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * cLen);
        ctx.stroke();
      });
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface SlotOutlineProps {
  x: number;
  z: number;
  width: number;
  depth: number;
  color: string;
  opacity: number;
  thickness?: number;
  fillOpacity?: number;
  fillColor?: string;
}

const SlotOutline: React.FC<SlotOutlineProps> = ({
  x,
  z,
  width,
  depth,
  color,
  opacity,
  thickness = 0.03,
  fillOpacity = 0,
  fillColor,
}) => {
  const y = ARENA_SURFACE_Y + 0.004;
  const hw = width / 2;
  const hd = depth / 2;

  return (
    <group position={[x, y, z]}>
      {fillOpacity > 0 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
          <planeGeometry args={[width, depth]} />
          <meshBasicMaterial
            color={fillColor ?? color}
            transparent
            opacity={fillOpacity}
            depthWrite={false}
          />
        </mesh>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -hd]}>
        <planeGeometry args={[width + thickness, thickness]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, hd]}>
        <planeGeometry args={[width + thickness, thickness]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-hw, 0, 0]}>
        <planeGeometry args={[thickness, depth]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[hw, 0, 0]}>
        <planeGeometry args={[thickness, depth]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
      </mesh>
    </group>
  );
};

interface SlotPlate3DProps {
  x: number;
  z: number;
  width: number;
  depth: number;
  texture: THREE.CanvasTexture;
  opacity?: number;
}

const SlotPlate3D: React.FC<SlotPlate3DProps> = ({
  x,
  z,
  width,
  depth,
  texture,
  opacity = 1,
}) => (
  <mesh
    position={[x, ARENA_SURFACE_Y - 0.002, z]}
    rotation={[-Math.PI / 2, 0, 0]}
    renderOrder={1}
  >
    <planeGeometry args={[width, depth]} />
    <meshBasicMaterial
      map={texture}
      transparent
      opacity={opacity}
      depthWrite={false}
      polygonOffset
      polygonOffsetFactor={-1}
    />
  </mesh>
);

interface ArenaSlotFrames3DProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex: number | null;
  timeOfDay: 'DAY' | 'NIGHT';
  isHumanPriority: boolean;
}

const ArenaSlotFrames3D: React.FC<ArenaSlotFrames3DProps> = ({
  gameState,
  isDraggingCard,
  dragInsertIndex,
  timeOfDay,
  isHumanPriority,
}) => {
  const interaction = useGameStore((s) => s.interaction);
  const isCreatureSlotPick =
    interaction.mode === 'SLOT_PICK' && interaction.slotKind === 'CREATURE';
  const validSlotPicks = isCreatureSlotPick ? interaction.validSlots : [];
  const pickSide = isCreatureSlotPick ? interaction.moveDestinationOwner ?? 'player' : null;
  const pickingCardDef = isCreatureSlotPick ? findCardDef(interaction.cardId) : undefined;
  const isPickingAdjacentAura = pickingCardDef?.positionRule?.kind === 'ADJACENT_AURA';

  const slotTextures = useMemo<Record<CarvedSlotVariant, THREE.CanvasTexture>>(
    () => ({
      normal_day: createCarvedSlotTexture('normal_day'),
      normal_night: createCarvedSlotTexture('normal_night'),
      flank: createCarvedSlotTexture('flank'),
      center: createCarvedSlotTexture('center'),
      pick: createCarvedSlotTexture('pick'),
      drag: createCarvedSlotTexture('drag'),
      aura: createCarvedSlotTexture('aura'),
      field: createCarvedSlotTexture('field'),
      deck: createCarvedSlotTexture('deck'),
      graveyard: createCarvedSlotTexture('graveyard'),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(slotTextures).forEach((tex) => tex.dispose());
    };
  }, [slotTextures]);

  const sides: PlayerId[] = ['ai', 'player'];

  return (
    <group>
      {sides.map((side) =>
        Array.from({ length: MAX_CREATURE_SLOTS }, (_, idx) => {
          const [wx, , wz] = getCreatureSlotWorldPos(side, idx);
          const isPlayer = side === 'player';
          const occupant = gameState.players[side].board[idx];
          const isPickable = side === pickSide && validSlotPicks.includes(idx);
          const isDragHover = isPlayer && !occupant && isDraggingCard && dragInsertIndex === idx;
          const isFlank = isFlankSlot(idx);
          const isCenter = isCenterSlot(idx);

          const board = gameState.players[side].board;
          const neighbors = [board[idx - 1], board[idx + 1]];
          const hasNeighborAura = neighbors.some(
            (n) => n && findCardDef(n.cardId)?.positionRule?.kind === 'ADJACENT_AURA',
          );
          const showAuraShimmer =
            hasNeighborAura || (isPlayer && !occupant && isPickingAdjacentAura && isPickable);

          let variant: CarvedSlotVariant = timeOfDay === 'NIGHT' ? 'normal_night' : 'normal_day';
          let opacity = occupant ? 0.65 : 0.88;

          if (isDragHover) {
            variant = 'drag';
            opacity = 0.98;
          } else if (isPickable) {
            variant = 'pick';
            opacity = 0.96;
          } else if (showAuraShimmer) {
            variant = 'aura';
            opacity = 0.92;
          } else if (isFlank) {
            variant = 'flank';
            opacity = occupant ? 0.72 : 0.90;
          } else if (isCenter) {
            variant = 'center';
            opacity = occupant ? 0.74 : 0.92;
          }

          return (
            <SlotPlate3D
              key={`slot-frame-${side}-${idx}`}
              x={wx}
              z={wz}
              width={CARD_WIDTH + 0.08}
              depth={CARD_DEPTH + 0.08}
              texture={slotTextures[variant]}
              opacity={opacity}
            />
          );
        }),
      )}

      {/* Back-row Altar, Field, Deck & Graveyard floor inlays */}
      {sides.map((side) => {
        const z = BACK_ROW_Z[side];
        const fieldInst = gameState.players[side].field;
        const fieldDef = fieldInst ? findCardDef(fieldInst.cardId) : undefined;
        const fieldAbility = fieldDef?.activatedAbility;
        const isFieldActivatable = Boolean(
          side === 'player' &&
            isHumanPriority &&
            fieldInst &&
            fieldAbility &&
            canActivateAbility(gameState, 'player', 'FIELD', fieldInst.instanceId, fieldAbility.id)
              .valid,
        );

        const fieldTexture = isFieldActivatable ? slotTextures.center : slotTextures.field;
        const fieldW = isFieldActivatable ? FIELD_SIZE.width + 0.14 : FIELD_SIZE.width + 0.08;
        const fieldD = isFieldActivatable ? FIELD_SIZE.depth + 0.14 : FIELD_SIZE.depth + 0.08;
        const fieldOpacity = isFieldActivatable ? 0.96 : 0.86;

        return (
          <group key={`back-frames-${side}`}>
            {ALTAR_SLOT_X.map((ax, idx) => (
              <SlotPlate3D
                key={`altar-slot-${side}-${idx}`}
                x={ax}
                z={z}
                width={ALTAR_SLOT_SIZE.width + 0.08}
                depth={ALTAR_SLOT_SIZE.depth + 0.08}
                texture={slotTextures.field}
                opacity={0.86}
              />
            ))}
            <SlotPlate3D
              x={FIELD_X}
              z={z}
              width={fieldW}
              depth={fieldD}
              texture={fieldTexture}
              opacity={fieldOpacity}
            />
            <SlotPlate3D
              x={DECK_X}
              z={z}
              width={PILE_SIZE.width + 0.06}
              depth={PILE_SIZE.depth + 0.06}
              texture={slotTextures.deck}
              opacity={0.84}
            />
            <SlotPlate3D
              x={GRAVEYARD_X}
              z={z}
              width={PILE_SIZE.width + 0.06}
              depth={PILE_SIZE.depth + 0.06}
              texture={slotTextures.graveyard}
              opacity={0.84}
            />
          </group>
        );
      })}
    </group>
  );
};

interface CreatureCardMesh3DProps {
  minion: MinionInstance;
  side: PlayerId;
  slotIndex: number;
  geometry: THREE.BoxGeometry;
  maxAnisotropy: number;
  gameState: GameState;
  isAttackable: boolean;
  isBlockable: boolean;
  isDeclaredAttacker: boolean;
  isAssignedBlocker: boolean;
  isSelectedBlocker: boolean;
  isTargetable: boolean;
  targetIntent: 'hostile' | 'friendly' | null;
  canActivateAbility: boolean;
  isHovered: boolean;
  isAttacking: boolean;
  attackTargetRef: TargetRef | null;
  isTakingDamage: boolean;
  isBuffed: boolean;
  fxQuality: ArenaFxQuality;
  faceFill: THREE.IUniform<number>;
  compact: boolean;
  compactGpu: boolean;
}

function resolveTargetWorldPos(
  gameState: GameState,
  target: TargetRef | null,
  fallbackSide: PlayerId,
): [number, number] {
  if (!target) {
    const [hx, , hz] = getHeroWorldPos(fallbackSide === 'player' ? 'ai' : 'player');
    return [hx, hz];
  }
  if (target.kind === 'HERO') {
    const [hx, , hz] = getHeroWorldPos(target.playerId);
    return [hx, hz];
  }
  for (const s of ['ai', 'player'] as const) {
    const idx = gameState.players[s].board.findIndex((m) => m?.instanceId === target.instanceId);
    if (idx >= 0) {
      const [mx, , mz] = getCreatureSlotWorldPos(s, idx);
      return [mx, mz];
    }
  }
  const [hx, , hz] = getHeroWorldPos(fallbackSide === 'player' ? 'ai' : 'player');
  return [hx, hz];
}

const CreatureCardMesh3D: React.FC<CreatureCardMesh3DProps> = ({
  minion,
  side,
  slotIndex,
  geometry,
  maxAnisotropy,
  gameState,
  isAttackable,
  isBlockable,
  isDeclaredAttacker,
  isAssignedBlocker,
  isSelectedBlocker,
  isTargetable,
  targetIntent,
  canActivateAbility,
  isHovered,
  isAttacking,
  attackTargetRef,
  isTakingDamage,
  isBuffed,
  fxQuality,
  faceFill,
  compact,
  compactGpu,
}) => {
  const { invalidate } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const attackTimeRef = useRef(0);
  const hitTimeRef = useRef(0);
  const prevDamagedRef = useRef(false);

  const cardDef = findCardDef(minion.cardId);
  const [targetX, , targetZ] = getCreatureSlotWorldPos(side, slotIndex);
  const restY = ARENA_SURFACE_Y + CARD_THICKNESS / 2;
  const restingScale = compact ? 0.82 : 1;
  const flying = useMemo(
    () => getEffectiveCreatureStats(gameState, minion).keywords.includes('FLYING'),
    [gameState, minion],
  );

  const frontTexture = useMemo(() => {
    if (!cardDef) return null;
    return getCardFrontTexture(cardDef, maxAnisotropy, () => invalidate(), compactGpu);
  }, [cardDef, maxAnisotropy, invalidate, compactGpu]);

  const backTexture = useMemo(
    () => getCardBackTexture(maxAnisotropy, () => invalidate(), compactGpu),
    [maxAnisotropy, invalidate, compactGpu],
  );

  const materials = useMemo(() => {
    const palette = RARITY_TRIM_PALETTES[cardDef?.rarity ?? 'COMMON'];
    const edgeMat = new THREE.MeshStandardMaterial({
      color: palette.edgeHex,
      roughness: 0.4,
      metalness: 0.65,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: frontTexture ?? null,
      color: '#ffffff',
      roughness: BOARD_CARD_FACE_MATERIAL_TUNING.roughness,
      metalness: BOARD_CARD_FACE_MATERIAL_TUNING.metalness,
      envMapIntensity: BOARD_CARD_FACE_MATERIAL_TUNING.envMapIntensity,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      map: backTexture ?? null,
      color: '#ffffff',
      roughness: 0.55,
      metalness: 0.12,
    });
    addCardFaceFill(topMat, faceFill);
    return [edgeMat, edgeMat, topMat, bottomMat, edgeMat, edgeMat];
  }, [cardDef?.rarity, frontTexture, backTexture, faceFill]);

  useEffect(() => {
    return () => {
      const unique = new Set(materials);
      for (const m of unique) m.dispose();
    };
  }, [materials]);

  // Update visual tint & status emissive on the top card face
  useEffect(() => {
    const topMat = materials[2] as THREE.MeshStandardMaterial;
    topMat.color.copy(minion.tapped ? TAPPED_TINT : WHITE_COLOR);
    if (isFrozen(minion.statuses)) {
      topMat.emissive.copy(FREEZE_EMISSIVE);
      topMat.emissiveIntensity = 0.24;
    } else if (minion.statuses.burn > 0) {
      topMat.emissive.copy(BURN_EMISSIVE);
      topMat.emissiveIntensity = 0.2;
    } else if (creatureSleepStacks(minion) > 0) {
      topMat.emissive.copy(SLEEP_EMISSIVE);
      topMat.emissiveIntensity = 0.18;
    } else {
      topMat.emissive.copy(NO_EMISSIVE);
      topMat.emissiveIntensity = 0;
    }
  }, [
    materials,
    minion.tapped,
    minion.statuses.freeze,
    minion.statuses.prisonFreezeThroughTurn,
    minion.statuses.innateFreeze,
    minion.statuses.burn,
    creatureSleepStacks(minion),
  ]);

  const isRaised =
    isHovered || isSelectedBlocker || isDeclaredAttacker || isAssignedBlocker;

  const auraState = useMemo(() => {
    if (isTargetable && targetIntent === 'friendly') {
      return { color: '#34d399', baseOpacity: 0.88, pulse: true };
    }
    if (isTargetable) {
      return { color: '#ef4444', baseOpacity: 0.92, pulse: true };
    }
    if (isDeclaredAttacker) {
      return { color: '#fb7185', baseOpacity: 0.85, pulse: false };
    }
    if (isAssignedBlocker) {
      return { color: '#38bdf8', baseOpacity: 0.85, pulse: false };
    }
    if (isSelectedBlocker) {
      return { color: '#fde047', baseOpacity: 0.9, pulse: true };
    }
    if (isAttackable || isBlockable || canActivateAbility) {
      return { color: '#22d3ee', baseOpacity: 0.78, pulse: true };
    }
    if (isBuffed) {
      return { color: '#fbbf24', baseOpacity: 0.72, pulse: false };
    }
    return null;
  }, [
    isTargetable,
    targetIntent,
    isDeclaredAttacker,
    isAssignedBlocker,
    isSelectedBlocker,
    isAttackable,
    isBlockable,
    canActivateAbility,
    isBuffed,
  ]);

  const attackEndpoint = useMemo(
    () => (isAttacking ? resolveTargetWorldPos(gameState, attackTargetRef, side) : null),
    [isAttacking, attackTargetRef, gameState, side],
  );

  // Spawn slightly elevated for smooth summon drop-in
  const initialY = prefersReducedMotion() ? restY : ARENA_SURFACE_Y + 0.95;
  const initializedRef = useRef(false);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    if (!initializedRef.current) {
      group.position.set(targetX, initialY, targetZ);
      initializedRef.current = true;
    }

    const reduced = prefersReducedMotion();
    const dt = Math.min(delta, 0.08);

    if (isTakingDamage && !prevDamagedRef.current) {
      hitTimeRef.current = 0.24;
    }
    prevDamagedRef.current = isTakingDamage;

    let goalX = targetX;
    let goalY = restY + (isRaised ? (isHovered ? 0.24 : 0.16) : 0);
    if (flying && !reduced) {
      goalY += 0.13 + 0.04 * Math.sin(state.clock.elapsedTime * 2 + slotIndex);
    }
    let goalZ = targetZ;
    let goalRotX = isRaised && !reduced ? 0.19 : 0;
    const goalRotY = minion.tapped ? (compact ? -0.10 : -0.25) : 0;
    const goalScale = restingScale * (isRaised && !compact ? 1.06 : 1);

    if (isAttacking && attackEndpoint && !reduced) {
      attackTimeRef.current = Math.min(0.35, attackTimeRef.current + dt);
      const t = attackTimeRef.current / 0.35;
      // Wind-up back slightly, strike forward ~65% to target, then snap back
      const lunge =
        t < 0.2
          ? -0.1 * (t / 0.2)
          : t < 0.56
          ? -0.1 + 0.78 * ((t - 0.2) / 0.36)
          : 0.68 * (1 - (t - 0.56) / 0.44);
      const lift = Math.sin(Math.min(1, t) * Math.PI) * 0.52;
      goalX = targetX + (attackEndpoint[0] - targetX) * lunge;
      goalZ = targetZ + (attackEndpoint[1] - targetZ) * lunge;
      goalY = restY + lift;
      goalRotX = 0.26 * Math.max(0, lunge);
    } else {
      attackTimeRef.current = 0;
    }

    if (hitTimeRef.current > 0 && !reduced) {
      hitTimeRef.current = Math.max(0, hitTimeRef.current - dt);
      const shake = Math.sin(hitTimeRef.current * 65) * 0.12 * (hitTimeRef.current / 0.24);
      goalX += shake;
    }

    if (reduced) {
      group.position.set(goalX, goalY, goalZ);
      group.rotation.set(goalRotX, goalRotY, 0);
      group.scale.setScalar(goalScale);
    } else {
      group.position.x = THREE.MathUtils.damp(group.position.x, goalX, 14, dt);
      group.position.y = THREE.MathUtils.damp(group.position.y, goalY, 14, dt);
      group.position.z = THREE.MathUtils.damp(group.position.z, goalZ, 14, dt);
      group.rotation.x = THREE.MathUtils.damp(group.rotation.x, goalRotX, 14, dt);
      group.rotation.y = THREE.MathUtils.damp(group.rotation.y, goalRotY, 12, dt);
      const nextScale = THREE.MathUtils.damp(group.scale.x, goalScale, 14, dt);
      group.scale.setScalar(nextScale);
    }

    if (ringMatRef.current && auraState) {
      ringMatRef.current.opacity =
        auraState.pulse && !reduced
          ? auraState.baseOpacity * (0.68 + 0.32 * Math.sin(state.clock.elapsedTime * 5.2))
          : auraState.baseOpacity;
    }
  });

  if (!cardDef) return null;

  return (
    <>
      {auraState && (
        <SlotOutline
          x={targetX}
          z={targetZ}
          width={CARD_WIDTH + 0.14}
          depth={CARD_DEPTH + 0.14}
          color={auraState.color}
          opacity={auraState.baseOpacity}
          thickness={0.05}
          fillOpacity={0.14}
          fillColor={auraState.color}
        />
      )}
      <group ref={groupRef} scale={restingScale}>
        <mesh
          ref={meshRef}
          geometry={geometry}
          material={materials}
          castShadow={fxQuality === 'high'}
          receiveShadow
        />
        <CardFrostShell3D
          instanceId={minion.instanceId}
          frozen={isFrozen(minion.statuses)}
        />
        <CardWetShell3D
          instanceId={minion.instanceId}
          wet={minion.statuses.wet > 0}
        />
        <CardBurnShell3D
          instanceId={minion.instanceId}
          burnStacks={minion.statuses.burn}
        />
        {auraState && (
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -CARD_THICKNESS / 2 + 0.002, 0]}
          >
            <planeGeometry args={[CARD_WIDTH + 0.12, CARD_DEPTH + 0.12]} />
            <meshBasicMaterial
              ref={ringMatRef}
              color={auraState.color}
              transparent
              opacity={auraState.baseOpacity * 0.25}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>
    </>
  );
};

interface DeckStack3DProps {
  side: PlayerId;
  deckCount: number;
  maxAnisotropy: number;
  fxQuality: ArenaFxQuality;
  faceFill: THREE.IUniform<number>;
  compactGpu: boolean;
}

const DeckStack3D: React.FC<DeckStack3DProps> = ({
  side,
  deckCount,
  maxAnisotropy,
  fxQuality,
  faceFill,
  compactGpu,
}) => {
  const { invalidate } = useThree();
  const [x, , z] = getDeckWorldPos(side);
  const stackHeight = deckCount > 0 ? Math.max(0.035, Math.min(0.42, deckCount * 0.013)) : 0;

  const backTexture = useMemo(
    () => getCardBackTexture(maxAnisotropy, () => invalidate(), compactGpu),
    [maxAnisotropy, invalidate, compactGpu],
  );
  const edgeTexture = useMemo(
    () => getDeckEdgeTexture(maxAnisotropy),
    [maxAnisotropy],
  );

  const materials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      map: edgeTexture ?? null,
      color: '#d4b483',
      roughness: 0.72,
      metalness: 0.08,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: backTexture ?? null,
      color: '#ffffff',
      roughness: BOARD_CARD_FACE_MATERIAL_TUNING.roughness,
      metalness: BOARD_CARD_FACE_MATERIAL_TUNING.metalness,
      envMapIntensity: BOARD_CARD_FACE_MATERIAL_TUNING.envMapIntensity,
    });
    addCardFaceFill(topMat, faceFill);
    return [sideMat, sideMat, topMat, topMat, sideMat, sideMat];
  }, [backTexture, edgeTexture, faceFill]);

  useEffect(() => {
    return () => {
      const unique = new Set(materials);
      for (const m of unique) m.dispose();
    };
  }, [materials]);

  if (deckCount <= 0) return null;

  return (
    <mesh
      position={[x, ARENA_SURFACE_Y + stackHeight / 2, z]}
      material={materials}
      castShadow={fxQuality === 'high'}
      receiveShadow
    >
      <boxGeometry args={[PILE_SIZE.width, stackHeight, PILE_SIZE.depth]} />
    </mesh>
  );
};

interface GraveyardPile3DProps {
  side: PlayerId;
  graveyard: GameState['players']['player']['graveyard'];
  maxAnisotropy: number;
  fxQuality: ArenaFxQuality;
  faceFill: THREE.IUniform<number>;
  compactGpu: boolean;
}

const GraveyardPile3D: React.FC<GraveyardPile3DProps> = ({
  side,
  graveyard,
  maxAnisotropy,
  fxQuality,
  faceFill,
  compactGpu,
}) => {
  const { invalidate } = useThree();
  const [x, , z] = getGraveyardWorldPos(side);
  const count = graveyard.length;
  const topCard = count > 0 ? graveyard[count - 1] : null;
  const topDef = topCard ? findCardDef(topCard.cardId) : null;
  const stackHeight = count > 0 ? Math.max(0.03, Math.min(0.32, count * 0.012)) : 0;

  const topTexture = useMemo(() => {
    if (!topDef) return null;
    return getCardFrontTexture(topDef, maxAnisotropy, () => invalidate(), compactGpu);
  }, [topDef, maxAnisotropy, invalidate, compactGpu]);

  const edgeTexture = useMemo(
    () => getDeckEdgeTexture(maxAnisotropy),
    [maxAnisotropy],
  );

  const materials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      map: edgeTexture ?? null,
      color: '#7c6b8a',
      roughness: 0.78,
      metalness: 0.08,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: topTexture ?? null,
      color: GRAVE_TINT,
      roughness: 0.80,
      metalness: BOARD_CARD_FACE_MATERIAL_TUNING.metalness,
      envMapIntensity: BOARD_CARD_FACE_MATERIAL_TUNING.envMapIntensity,
    });
    addCardFaceFill(topMat, faceFill);
    return [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
  }, [topTexture, edgeTexture, faceFill]);

  useEffect(() => {
    return () => {
      const unique = new Set(materials);
      for (const m of unique) m.dispose();
    };
  }, [materials]);

  if (count <= 0) return null;

  return (
    <mesh
      position={[x, ARENA_SURFACE_Y + stackHeight / 2, z]}
      rotation={[0, 0.05, 0]}
      material={materials}
      castShadow={fxQuality === 'high'}
      receiveShadow
    >
      <boxGeometry args={[PILE_SIZE.width, stackHeight, PILE_SIZE.depth]} />
    </mesh>
  );
};

interface FieldCard3DProps {
  side: PlayerId;
  field: FieldInstance;
  isHovered: boolean;
  maxAnisotropy: number;
  fxQuality: ArenaFxQuality;
  faceFill: THREE.IUniform<number>;
  compactGpu: boolean;
}

const FieldCard3D: React.FC<FieldCard3DProps> = ({
  side,
  field,
  isHovered,
  maxAnisotropy,
  fxQuality,
  faceFill,
  compactGpu,
}) => {
  const { invalidate } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const [x, , z] = getFieldWorldPos(side);
  const cardDef = findCardDef(field.cardId);

  const isUsed = field.tapped || field.activatedUsedThisTurn;

  const frontTexture = useMemo(() => {
    if (!cardDef) return null;
    return getCardFrontTexture(cardDef, maxAnisotropy, () => invalidate(), compactGpu);
  }, [cardDef, maxAnisotropy, invalidate, compactGpu]);

  const materials = useMemo(() => {
    const palette = RARITY_TRIM_PALETTES[cardDef?.rarity ?? 'RARE'];
    const edgeMat = new THREE.MeshStandardMaterial({
      color: palette.edgeHex,
      roughness: 0.42,
      metalness: 0.6,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: frontTexture ?? null,
      color: isUsed ? '#c0c6d4' : '#ffffff',
      roughness: BOARD_CARD_FACE_MATERIAL_TUNING.roughness,
      metalness: BOARD_CARD_FACE_MATERIAL_TUNING.metalness,
      envMapIntensity: BOARD_CARD_FACE_MATERIAL_TUNING.envMapIntensity,
    });
    addCardFaceFill(topMat, faceFill);
    return [edgeMat, edgeMat, topMat, edgeMat, edgeMat, edgeMat];
  }, [cardDef?.rarity, frontTexture, isUsed, faceFill]);

  useEffect(() => {
    return () => {
      const unique = new Set(materials);
      for (const m of unique) m.dispose();
    };
  }, [materials]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.08);
    const restY = ARENA_SURFACE_Y + CARD_THICKNESS / 2;
    const goalY = restY + (isHovered ? 0.14 : 0);
    const goalRotY = field.tapped ? -0.14 : 0;
    if (prefersReducedMotion()) {
      mesh.position.y = goalY;
      mesh.rotation.y = goalRotY;
    } else {
      mesh.position.y = THREE.MathUtils.damp(mesh.position.y, goalY, 14, dt);
      mesh.rotation.y = THREE.MathUtils.damp(mesh.rotation.y, goalRotY, 12, dt);
    }
  });

  if (!cardDef) return null;

  return (
    <mesh
      ref={meshRef}
      position={[x, ARENA_SURFACE_Y + CARD_THICKNESS / 2, z]}
      material={materials}
      castShadow={fxQuality === 'high'}
      receiveShadow
    >
      <boxGeometry args={[FIELD_SIZE.width, CARD_THICKNESS, FIELD_SIZE.depth]} />
    </mesh>
  );
};

/**
 * Renders 3D tabletop card meshes, deck stacks, graveyard piles, field cards, and slot frames
 * aligned to the arena floor coordinate system.
 */
export const ArenaCards3D: React.FC<ArenaCards3DProps> = ({
  gameState,
  isDraggingCard,
  dragInsertIndex,
  fxQuality,
  timeOfDay = 'DAY',
  compactCreatureCards = false,
  compactGpu = false,
}) => {
  const { gl } = useThree();
  const maxAnisotropy = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);
  const faceFill = useRef({ value: gameState.timeOfDay === 'NIGHT' ? CARD_NIGHT_FILL : 0 }).current;
  useFrame((_, delta) => {
    const next = gameState.timeOfDay === 'NIGHT' ? CARD_NIGHT_FILL : 0;
    faceFill.value = THREE.MathUtils.damp(faceFill.value, next, 3.6, Math.min(delta, 0.08));
  });


  const interaction = useGameStore((s) => s.interaction);
  const isAnimating = useGameStore((s) => s.isAnimating);
  const hoveredCard = useGameStore((s) => s.hoveredCard);
  const attackingMinionId = useGameStore((s) => s.attackingMinionId);
  const attackTargetRef = useGameStore((s) => s.attackTargetRef);
  const damagedTargets = useGameStore((s) => s.damagedTargets);
  const buffedMinionIds = useGameStore((s) => s.buffedMinionIds);

  const sharedCardGeometry = useMemo(
    () => new THREE.BoxGeometry(CARD_WIDTH, CARD_THICKNESS, CARD_DEPTH),
    [],
  );

  useEffect(() => {
    return () => {
      sharedCardGeometry.dispose();
    };
  }, [sharedCardGeometry]);

  const isPlaying = gameState.phase === 'PLAYING';
  const isHumanPriority =
    isPlaying &&
    (gameState.turnStep === 'DECLARE_BLOCKERS'
      ? gameState.combat?.defendingPlayer === 'player'
      : gameState.turnStep === 'COMBAT_TRICKS'
      ? gameState.combat?.priorityPlayer === 'player'
      : gameState.activePlayer === 'player');

  const isAttackingStep =
    isPlaying &&
    gameState.activePlayer === 'player' &&
    gameState.turnStep === 'DECLARE_ATTACKERS';
  const isBlockingStep =
    isPlaying &&
    gameState.turnStep === 'DECLARE_BLOCKERS' &&
    gameState.combat?.defendingPlayer === 'player';

  const validTargets =
    interaction.mode === 'CARD_TARGET' ||
    interaction.mode === 'ABILITY_TARGET' ||
    interaction.mode === 'RESOURCE_TARGET' ||
    interaction.mode === 'BLOCK_TARGET'
      ? interaction.validTargets
      : [];

  const isFriendlySpell = useMemo(() => {
    if (interaction.mode === 'CARD_TARGET') {
      const def = findCardDef(interaction.cardId);
      return Boolean(
        def?.effects.length &&
          def.effects.every(
            (e) =>
              e.type === 'HEAL_TARGET' ||
              e.type === 'HEAL_HERO' ||
              e.type === 'BUFF_MINION' ||
              e.type === 'TEMP_BUFF_MINION' ||
              e.type === 'GAIN_ARMOR' ||
              e.type === 'PHASE_OUT_RETURN' ||
              e.type === 'INCREASE_MAX_HP',
          ),
      );
    }
    if (interaction.mode === 'RESOURCE_TARGET') {
      return interaction.color === 'GREEN' || interaction.color === 'BLUE';
    }
    return false;
  }, [interaction]);

  const renderSideCreatures = (side: PlayerId) =>
    gameState.players[side].board.map((minion, idx) => {
      if (!minion||minion.diveState&&!(minion.cardId==='ccr-blue-115'&&gameState.turnStep==='DECLARE_BLOCKERS')) return null;
      const isPlayerRow = side === 'player';
      const isTargetable =
        interaction.mode !== 'IDLE' &&
        validTargets.some((t) => t.kind === 'MINION' && t.instanceId === minion.instanceId);
      const targetIntent = isTargetable
        ? isFriendlySpell && isPlayerRow
          ? 'friendly'
          : 'hostile'
        : null;
      const isDeclaredAttacker = Boolean(
        gameState.combat?.attackers.includes(minion.instanceId),
      );
      const isAssignedBlocker = Boolean(
        gameState.combat &&
          Object.values(gameState.combat.blockers).some((list) =>
            list.includes(minion.instanceId),
          ),
      );
      const isAttackable =
        !isAnimating &&
        isAttackingStep &&
        isPlayerRow &&
        interaction.mode === 'IDLE' &&
        canAttackCreature(gameState, 'player', minion.instanceId).valid;
      const isBlockable =
        !isAnimating &&
        isBlockingStep &&
        isPlayerRow &&
        interaction.mode === 'IDLE' &&
        !minion.tapped &&
        !isAssignedBlocker &&
        getValidBlockTargets(gameState, minion.instanceId).length > 0;
      const isSelectedBlocker =
        interaction.mode === 'BLOCK_TARGET' &&
        interaction.blockerInstanceId === minion.instanceId;

      const cardDef = findCardDef(minion.cardId);
      const ability = cardDef?.activatedAbility;
      const minionCanActivate = Boolean(
        !isAnimating &&
          isPlayerRow &&
          isHumanPriority &&
          interaction.mode === 'IDLE' &&
          ability &&
          canActivateAbility(gameState, 'player', 'MINION', minion.instanceId, ability.id).valid,
      );

      const isTakingDamage = damagedTargets.some(
        (d) =>
          d.kind === 'damage' &&
          d.target.kind === 'MINION' &&
          d.target.instanceId === minion.instanceId,
      );

      return (
        <CreatureCardMesh3D
          key={minion.instanceId}
          minion={minion}
          side={side}
          slotIndex={idx}
          geometry={sharedCardGeometry}
          maxAnisotropy={maxAnisotropy}
          gameState={gameState}
          isAttackable={isAttackable}
          isBlockable={isBlockable}
          isDeclaredAttacker={isDeclaredAttacker}
          isAssignedBlocker={isAssignedBlocker}
          isSelectedBlocker={isSelectedBlocker}
          isTargetable={isTargetable}
          targetIntent={targetIntent}
          canActivateAbility={minionCanActivate}
          isHovered={hoveredCard?.instanceId === minion.instanceId}
          isAttacking={attackingMinionId === minion.instanceId}
          attackTargetRef={attackingMinionId === minion.instanceId ? attackTargetRef : null}
          isTakingDamage={isTakingDamage}
          isBuffed={buffedMinionIds.includes(minion.instanceId)}
          compact={compactCreatureCards}
          compactGpu={compactGpu}
          fxQuality={fxQuality}
          faceFill={faceFill}
        />
      );
    });

  return (
    <group renderOrder={2}>
      <ArenaSlotFrames3D
        gameState={gameState}
        isDraggingCard={isDraggingCard}
        dragInsertIndex={dragInsertIndex}
        timeOfDay={timeOfDay}
        isHumanPriority={isHumanPriority && !isAnimating}
      />

      {renderSideCreatures('ai')}
      {renderSideCreatures('player')}

      {(['ai', 'player'] as const).map((side) => (
        <React.Fragment key={`piles-${side}`}>
          <DeckStack3D
            side={side}
            deckCount={gameState.players[side].deck.length}
            maxAnisotropy={maxAnisotropy}
            fxQuality={fxQuality}
            faceFill={faceFill}
            compactGpu={compactGpu}
          />
          <GraveyardPile3D
            side={side}
            graveyard={gameState.players[side].graveyard}
            maxAnisotropy={maxAnisotropy}
            fxQuality={fxQuality}
            faceFill={faceFill}
            compactGpu={compactGpu}
          />
          {gameState.players[side].field && (
            <FieldCard3D
              side={side}
              field={gameState.players[side].field!}
              isHovered={hoveredCard?.instanceId === gameState.players[side].field!.instanceId}
              maxAnisotropy={maxAnisotropy}
              fxQuality={fxQuality}
              faceFill={faceFill}
              compactGpu={compactGpu}
            />
          )}
        </React.Fragment>
      ))}
    </group>
  );
};
