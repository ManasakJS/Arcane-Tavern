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

export interface ArenaCards3DProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex: number | null;
  fxQuality: ArenaFxQuality;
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

interface ArenaSlotFrames3DProps {
  gameState: GameState;
  isDraggingCard: boolean;
  dragInsertIndex: number | null;
}

const ArenaSlotFrames3D: React.FC<ArenaSlotFrames3DProps> = ({
  gameState,
  isDraggingCard,
  dragInsertIndex,
}) => {
  const interaction = useGameStore((s) => s.interaction);
  const isCreatureSlotPick =
    interaction.mode === 'SLOT_PICK' && interaction.slotKind === 'CREATURE';
  const validSlotPicks = isCreatureSlotPick ? interaction.validSlots : [];
  const pickSide = isCreatureSlotPick ? interaction.moveDestinationOwner ?? 'player' : null;
  const pickingCardDef = isCreatureSlotPick ? findCardDef(interaction.cardId) : undefined;
  const isPickingAdjacentAura = pickingCardDef?.positionRule?.kind === 'ADJACENT_AURA';

  const sides: PlayerId[] = ['ai', 'player'];

  return (
    <group>
      {sides.map((side) =>
        Array.from({ length: MAX_CREATURE_SLOTS }, (_, idx) => {
          const [wx, , wz] = getCreatureSlotWorldPos(side, idx);
          const isPlayer = side === 'player';
          const occupant = gameState.players[side].board[idx];
          const isPickable = side === pickSide && !occupant && validSlotPicks.includes(idx);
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

          let color = '#a88454';
          let opacity = 0.24;
          let thickness = 0.026;
          let fillOpacity = 0.08;
          let fillColor = '#0b0907';

          if (isPickable || isDragHover) {
            color = '#6ee7b7';
            opacity = 0.92;
            thickness = 0.045;
            fillOpacity = isDragHover ? 0.28 : 0.18;
            fillColor = '#059669';
          } else if (showAuraShimmer) {
            color = '#fbbf24';
            opacity = 0.68;
            thickness = 0.036;
            fillOpacity = 0.12;
            fillColor = '#92400e';
          } else if (isFlank) {
            color = '#f59e0b';
            opacity = 0.34;
          } else if (isCenter) {
            color = '#38bdf8';
            opacity = 0.36;
          }

          return (
            <SlotOutline
              key={`slot-frame-${side}-${idx}`}
              x={wx}
              z={wz}
              width={CARD_WIDTH + 0.08}
              depth={CARD_DEPTH + 0.08}
              color={color}
              opacity={opacity}
              thickness={thickness}
              fillOpacity={fillOpacity}
              fillColor={fillColor}
            />
          );
        }),
      )}

      {/* Back-row Field, Deck & Graveyard floor inlays */}
      {sides.map((side) => {
        const z = BACK_ROW_Z[side];
        return (
          <group key={`back-frames-${side}`}>
            <SlotOutline
              x={FIELD_X}
              z={z}
              width={FIELD_SIZE.width + 0.08}
              depth={FIELD_SIZE.depth + 0.08}
              color="#c49a5b"
              opacity={0.34}
              thickness={0.025}
              fillOpacity={0.14}
              fillColor="#110c09"
            />
            <SlotOutline
              x={DECK_X}
              z={z}
              width={PILE_SIZE.width + 0.06}
              depth={PILE_SIZE.depth + 0.06}
              color="#d97706"
              opacity={0.32}
              thickness={0.022}
              fillOpacity={0.14}
              fillColor="#110c09"
            />
            <SlotOutline
              x={GRAVEYARD_X}
              z={z}
              width={PILE_SIZE.width + 0.06}
              depth={PILE_SIZE.depth + 0.06}
              color="#a855f7"
              opacity={0.32}
              thickness={0.022}
              fillOpacity={0.14}
              fillColor="#120b18"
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
  const flying = useMemo(
    () => getEffectiveCreatureStats(gameState, minion).keywords.includes('FLYING'),
    [gameState, minion],
  );

  const frontTexture = useMemo(() => {
    if (!cardDef) return null;
    return getCardFrontTexture(cardDef, maxAnisotropy, () => invalidate());
  }, [cardDef, maxAnisotropy, invalidate]);

  const backTexture = useMemo(
    () => getCardBackTexture(maxAnisotropy, () => invalidate()),
    [maxAnisotropy, invalidate],
  );

  const materials = useMemo(() => {
    const palette = RARITY_TRIM_PALETTES[cardDef?.rarity ?? 'COMMON'];
    const edgeMat = new THREE.MeshStandardMaterial({
      color: palette.edgeHex,
      roughness: 0.4,
      metalness: 0.65,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: frontTexture ?? undefined,
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.14,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      map: backTexture ?? undefined,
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
    if (minion.statuses.freeze > 0) {
      topMat.emissive.copy(FREEZE_EMISSIVE);
      topMat.emissiveIntensity = 0.24;
    } else if (minion.statuses.burn > 0) {
      topMat.emissive.copy(BURN_EMISSIVE);
      topMat.emissiveIntensity = 0.2;
    } else if (minion.statuses.sleep > 0) {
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
    minion.statuses.burn,
    minion.statuses.sleep,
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
    const goalRotY = minion.tapped ? -0.25 : 0;
    const goalScale = isRaised ? 1.06 : 1;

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
      <group ref={groupRef}>
        <mesh
          ref={meshRef}
          geometry={geometry}
          material={materials}
          castShadow={fxQuality === 'high'}
          receiveShadow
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
}

const DeckStack3D: React.FC<DeckStack3DProps> = ({
  side,
  deckCount,
  maxAnisotropy,
  fxQuality,
  faceFill,
}) => {
  const { invalidate } = useThree();
  const [x, , z] = getDeckWorldPos(side);
  const stackHeight = deckCount > 0 ? Math.max(0.035, Math.min(0.42, deckCount * 0.013)) : 0;

  const backTexture = useMemo(
    () => getCardBackTexture(maxAnisotropy, () => invalidate()),
    [maxAnisotropy, invalidate],
  );
  const edgeTexture = useMemo(
    () => getDeckEdgeTexture(maxAnisotropy),
    [maxAnisotropy],
  );

  const materials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      map: edgeTexture ?? undefined,
      color: '#d4b483',
      roughness: 0.72,
      metalness: 0.08,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: backTexture ?? undefined,
      color: '#ffffff',
      roughness: 0.45,
      metalness: 0.16,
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
}

const GraveyardPile3D: React.FC<GraveyardPile3DProps> = ({
  side,
  graveyard,
  maxAnisotropy,
  fxQuality,
  faceFill,
}) => {
  const { invalidate } = useThree();
  const [x, , z] = getGraveyardWorldPos(side);
  const count = graveyard.length;
  const topCard = count > 0 ? graveyard[count - 1] : null;
  const topDef = topCard ? findCardDef(topCard.cardId) : null;
  const stackHeight = count > 0 ? Math.max(0.03, Math.min(0.32, count * 0.012)) : 0;

  const topTexture = useMemo(() => {
    if (!topDef) return null;
    return getCardFrontTexture(topDef, maxAnisotropy, () => invalidate());
  }, [topDef, maxAnisotropy, invalidate]);

  const edgeTexture = useMemo(
    () => getDeckEdgeTexture(maxAnisotropy),
    [maxAnisotropy],
  );

  const materials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      map: edgeTexture ?? undefined,
      color: '#7c6b8a',
      roughness: 0.78,
      metalness: 0.08,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: topTexture ?? undefined,
      color: GRAVE_TINT,
      roughness: 0.56,
      metalness: 0.12,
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
  gameState: GameState;
  isHumanPriority: boolean;
  isHovered: boolean;
  maxAnisotropy: number;
  fxQuality: ArenaFxQuality;
  faceFill: THREE.IUniform<number>;
}

const FieldCard3D: React.FC<FieldCard3DProps> = ({
  side,
  field,
  gameState,
  isHumanPriority,
  isHovered,
  maxAnisotropy,
  fxQuality,
  faceFill,
}) => {
  const { invalidate } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const [x, , z] = getFieldWorldPos(side);
  const cardDef = findCardDef(field.cardId);

  const canActivate = Boolean(
    side === 'player' &&
      isHumanPriority &&
      cardDef?.activatedAbility &&
      canActivateAbility(gameState, 'player', 'FIELD', field.instanceId, cardDef.activatedAbility.id)
        .valid,
  );
  const isUsed = field.tapped || field.activatedUsedThisTurn;

  const frontTexture = useMemo(() => {
    if (!cardDef) return null;
    return getCardFrontTexture(cardDef, maxAnisotropy, () => invalidate());
  }, [cardDef, maxAnisotropy, invalidate]);

  const materials = useMemo(() => {
    const palette = RARITY_TRIM_PALETTES[cardDef?.rarity ?? 'RARE'];
    const edgeMat = new THREE.MeshStandardMaterial({
      color: palette.edgeHex,
      roughness: 0.42,
      metalness: 0.6,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: frontTexture ?? undefined,
      color: isUsed ? '#c0c6d4' : '#ffffff',
      roughness: 0.44,
      metalness: 0.16,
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
    <>
      {canActivate && (
        <SlotOutline
          x={x}
          z={z}
          width={FIELD_SIZE.width + 0.12}
          depth={FIELD_SIZE.depth + 0.12}
          color="#38bdf8"
          opacity={0.85}
          thickness={0.04}
          fillOpacity={0.14}
          fillColor="#0284c7"
        />
      )}
      <mesh
        ref={meshRef}
        position={[x, ARENA_SURFACE_Y + CARD_THICKNESS / 2, z]}
        material={materials}
        castShadow={fxQuality === 'high'}
        receiveShadow
      >
        <boxGeometry args={[FIELD_SIZE.width, CARD_THICKNESS, FIELD_SIZE.depth]} />
      </mesh>
    </>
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
      if (!minion) return null;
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
          />
          <GraveyardPile3D
            side={side}
            graveyard={gameState.players[side].graveyard}
            maxAnisotropy={maxAnisotropy}
            fxQuality={fxQuality}
            faceFill={faceFill}
          />
          {gameState.players[side].field && (
            <FieldCard3D
              side={side}
              field={gameState.players[side].field!}
              gameState={gameState}
              isHumanPriority={isHumanPriority && !isAnimating}
              isHovered={hoveredCard?.instanceId === gameState.players[side].field!.instanceId}
              maxAnisotropy={maxAnisotropy}
              fxQuality={fxQuality}
              faceFill={faceFill}
            />
          )}
        </React.Fragment>
      ))}
    </group>
  );
};
