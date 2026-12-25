import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useThree } from '@react-three/fiber';
import { Matrix4, PerspectiveCamera, SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import arenaDividerUrl from '@/assets/mtga/arena-divider.svg';
import {
  areAnchorsClose,
  ARENA_HALF_DEPTH,
  ARENA_HALF_WIDTH,
  ARENA_SURFACE_Y,
  projectArenaAnchors,
  type ArenaProjectedAnchors,
} from './arenaSlotCoords';

const CORNERS = [
  [-ARENA_HALF_WIDTH, -ARENA_HALF_DEPTH],
  [ARENA_HALF_WIDTH, -ARENA_HALF_DEPTH],
  [ARENA_HALF_WIDTH, ARENA_HALF_DEPTH],
  [-ARENA_HALF_WIDTH, ARENA_HALF_DEPTH],
] as const;
type Point = { x: number; y: number };

const CAMERA_HORIZONTAL = 9.05;
const CAMERA_HEIGHT = 10.75;
const CAMERA_DISTANCE = Math.hypot(CAMERA_HORIZONTAL, CAMERA_HEIGHT);
const DEG = Math.PI / 180;

function setCameraPitch(camera: PerspectiveCamera, pitch: number) {
  camera.position.set(
    0,
    -0.25 + CAMERA_DISTANCE * Math.sin(pitch),
    0.15 + CAMERA_DISTANCE * Math.cos(pitch),
  );
  camera.lookAt(0, -0.25, 0.15);
  camera.updateMatrixWorld();
}

function resetCamera(camera: PerspectiveCamera) {
  setCameraPitch(camera, Math.atan2(CAMERA_HEIGHT, CAMERA_HORIZONTAL));
  camera.updateProjectionMatrix();
}

import {
  ARENA_CAMERA_MIN_VIEWPORT_HEIGHT,
  CAMERA_GLIDE_DURATION_MS,
} from './arenaCameraConstants';

export type ArenaCameraAngle = 'cinematic' | 'balanced' | 'tactical';

export { ARENA_CAMERA_MIN_VIEWPORT_HEIGHT, CAMERA_GLIDE_DURATION_MS };

const CAMERA_TOP_FLOOR_RATIO: Record<ArenaCameraAngle, number> = {
  cinematic: 0.285,
  balanced: 0.185,
  tactical: 0,
};

export interface BoardFitRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function normalizeCameraAngle(cameraAngleOrVista: ArenaCameraAngle | boolean): ArenaCameraAngle {
  if (typeof cameraAngleOrVista === 'boolean') {
    return cameraAngleOrVista ? 'cinematic' : 'tactical';
  }
  return cameraAngleOrVista;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const inv = 1 - clamped;
  return 1 - inv * inv * inv;
}

function lerpBoardFitRect(from: BoardFitRect, to: BoardFitRect, alpha: number): BoardFitRect {
  return {
    left: from.left + (to.left - from.left) * alpha,
    top: from.top + (to.top - from.top) * alpha,
    width: from.width + (to.width - from.width) * alpha,
    height: from.height + (to.height - from.height) * alpha,
  };
}

/**
 * Computes the target screen rectangle for fitGroundCamera().
 * Supports 3 camera angle presets on desktop viewports (viewport.height >= 540):
 * - 'cinematic' (~28.5% top anchor): wide low-angle vista showing full ruins & sky.
 * - 'balanced'  (~18.5% top anchor): default middle ground between vista and larger board cards.
 * - 'tactical'  (0% extra headroom): steep top-down focus maximizing board & card size.
 * Using a viewport-floor anchor guarantees ZERO camera jump whenever top HUD condition banners
 * (e.g. Legendary spell trackers) appear or disappear mid-match!
 */
export function resolveBoardFitRect(
  frameRect: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number },
  cameraAngleOrVista: ArenaCameraAngle | boolean = 'balanced',
): BoardFitRect {
  const insetX = Math.min(frameRect.width * 0.017, 16);
  const insetY = Math.min(frameRect.height * 0.025, 10);
  const baseTop = frameRect.top + insetY;
  const baseBottom = frameRect.top + frameRect.height - insetY;

  const angle = normalizeCameraAngle(cameraAngleOrVista);
  const topFloorRatio = CAMERA_TOP_FLOOR_RATIO[angle] ?? 0;

  let effectiveTop = baseTop;
  if (topFloorRatio > 0 && viewport.height >= ARENA_CAMERA_MIN_VIEWPORT_HEIGHT) {
    const minBoardHeight = Math.min(baseBottom - baseTop, Math.max(210, viewport.height * 0.34));
    const anchoredTopFloor = viewport.height * topFloorRatio;
    effectiveTop = Math.max(baseTop, Math.min(anchoredTopFloor, baseBottom - minBoardHeight));
  }

  return {
    left: frameRect.left + insetX,
    top: effectiveTop,
    width: frameRect.width - 2 * insetX,
    height: Math.max(120, baseBottom - effectiveTop),
  };
}

export function fitGroundCamera(
  camera: PerspectiveCamera,
  viewport: { width: number; height: number },
  rect: { left: number; top: number; width: number; height: number },
) {
  const project = () =>
    CORNERS.map(([x, z]) => {
      const v = new Vector3(x, ARENA_SURFACE_Y, z).project(camera);
      return {
        x: ((v.x + 1) / 2) * viewport.width,
        y: ((1 - v.y) / 2) * viewport.height,
      };
    });
  let minPitch = 29 * DEG;
  let maxPitch = 77 * DEG;
  const desiredAspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
  for (let i = 0; i < 12; i++) {
    const pitch = (minPitch + maxPitch) / 2;
    setCameraPitch(camera, pitch);
    const [tl, , br, bl] = project();
    if ((br.x - bl.x) / (br.y - tl.y) > desiredAspect) minPitch = pitch;
    else maxPitch = pitch;
  }

  setCameraPitch(camera, (minPitch + maxPitch) / 2);
  const [tl, , br, bl] = project();
  const scale = Math.min(rect.width / (br.x - bl.x), rect.height / (br.y - tl.y));
  const centerY = (br.y + tl.y) / 2;
  const shiftX = (2 * (rect.left + rect.width / 2)) / viewport.width - 1;
  const shiftY =
    1 -
    (2 * (rect.top + rect.height / 2 - scale * (centerY - viewport.height / 2))) /
      viewport.height;
  camera.projectionMatrix.premultiply(
    new Matrix4().set(
      scale, 0, 0, shiftX,
      0, scale, 0, shiftY,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ),
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return project();
}

export function groundCssMatrix(points: Point[], width: number, height: number) {
  const [tl, tr, br, bl] = points;
  const dx1 = tr.x - br.x,
    dx2 = bl.x - br.x;
  const dy1 = tr.y - br.y,
    dy2 = bl.y - br.y;
  const sx = tl.x - tr.x + br.x - bl.x,
    sy = tl.y - tr.y + br.y - bl.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(determinant) < 1e-6 || width <= 0 || height <= 0) return null;
  const g = (sx * dy2 - dx2 * sy) / determinant;
  const h = (dx1 * sy - sx * dy1) / determinant;
  return `matrix3d(${[
    (tr.x - tl.x + g * tr.x) / width, (tr.y - tl.y + g * tr.y) / width, 0, g / width,
    (bl.x - tl.x + h * bl.x) / height, (bl.y - tl.y + h * bl.y) / height, 0, h / height,
    0, 0, 1, 0,
    tl.x, tl.y, 0, 1,
  ].join(',')})`;
}

function ArenaDivider() {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    let active = true;
    const map = new TextureLoader().load(arenaDividerUrl, (loaded) => {
      if (active) setTexture(loaded);
      else loaded.dispose();
    });
    map.colorSpace = SRGBColorSpace;
    return () => {
      active = false;
      map.dispose();
    };
  }, []);

  if (!texture) return null;
  return (
    <mesh position={[0, ARENA_SURFACE_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[ARENA_HALF_WIDTH * 1.95, 0.54]} />
      <meshBasicMaterial map={texture} transparent opacity={0.90} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export interface ArenaGroundLayoutProps {
  frameRef: RefObject<HTMLDivElement>;
  stageRef?: RefObject<HTMLDivElement>;
  enable3DCards?: boolean;
  fitToBoard?: boolean;
  vistaHeadroom?: boolean;
  cameraAngle?: ArenaCameraAngle;
  timeOfDay?: 'DAY' | 'NIGHT';
  hideOuterBorder?: boolean;
  onAnchorsChange?: (anchors: ArenaProjectedAnchors | null) => void;
}

export function ArenaGroundLayout({
  frameRef,
  stageRef,
  enable3DCards = true,
  fitToBoard = enable3DCards,
  vistaHeadroom = false,
  cameraAngle,
  timeOfDay = 'DAY',
  hideOuterBorder = false,
  onAnchorsChange,
}: ArenaGroundLayoutProps) {
  const { camera, size, gl, invalidate } = useThree();
  const lastAnchorsRef = useRef<ArenaProjectedAnchors | null>(null);
  const currentFitRectRef = useRef<BoardFitRect | null>(null);
  const effectiveAngle: ArenaCameraAngle =
    !enable3DCards
      ? 'tactical'
      : cameraAngle ?? (vistaHeadroom ? 'cinematic' : 'tactical');
  const prevAngleRef = useRef<ArenaCameraAngle>(effectiveAngle);
  const onAnchorsChangeRef = useRef(onAnchorsChange);
  onAnchorsChangeRef.current = onAnchorsChange;

  useEffect(() => {
    return () => {
      if (camera instanceof PerspectiveCamera) {
        resetCamera(camera);
      }
      currentFitRectRef.current = null;
    };
  }, [camera]);

  useLayoutEffect(() => {
    const emitAnchors = (next: ArenaProjectedAnchors | null) => {
      if (areAnchorsClose(lastAnchorsRef.current, next, 0.5)) return;
      lastAnchorsRef.current = next;
      onAnchorsChangeRef.current?.(next);
    };

    const frame = frameRef.current;
    const stage = stageRef?.current ?? frame?.parentElement ?? null;
    if (!fitToBoard || !frame || !stage || !(camera instanceof PerspectiveCamera)) {
      if (camera instanceof PerspectiveCamera) {
        resetCamera(camera);
      }
      currentFitRectRef.current = null;
      emitAnchors(null);
      return;
    }

    const canvas = gl.domElement;
    let raf = 0;
    let glideRaf = 0;

    const cancelGlide = () => {
      if (glideRaf) {
        cancelAnimationFrame(glideRaf);
        glideRaf = 0;
      }
    };

    const applyFitRect = (
      fitRect: BoardFitRect,
      stageBox: DOMRect,
      surface: DOMRect,
    ) => {
      currentFitRectRef.current = fitRect;
      fitGroundCamera(camera, size, fitRect);

      const anchors = enable3DCards
        ? projectArenaAnchors(
            camera,
            size,
            {
              left: stageBox.left - surface.left,
              top: stageBox.top - surface.top,
            },
            { width: stageBox.width, height: stageBox.height },
          )
        : null;
      emitAnchors(anchors);
      invalidate();
    };

    const align = (animateGlide: boolean) => {
      cancelGlide();
      if (!size.width || !size.height) return;
      const frameBox = frame.getBoundingClientRect();
      const stageBox = stage.getBoundingClientRect();
      const surface = canvas.getBoundingClientRect();
      const width = frameBox.width;
      const height = frameBox.height;
      if (width < 200 || height < 135) {
        resetCamera(camera);
        currentFitRectRef.current = null;
        emitAnchors(null);
        return;
      }

      const left = frameBox.left - surface.left;
      const top = frameBox.top - surface.top;
      const targetRect = resolveBoardFitRect(
        { left, top, width, height },
        size,
        effectiveAngle,
      );

      const fromRect = currentFitRectRef.current;
      const shouldGlide =
        animateGlide &&
        fromRect !== null &&
        !prefersReducedMotion() &&
        (Math.abs(fromRect.top - targetRect.top) > 1 ||
          Math.abs(fromRect.height - targetRect.height) > 1);

      if (!shouldGlide) {
        applyFitRect(targetRect, stageBox, surface);
        return;
      }

      const startRect = { ...fromRect };
      const startTime = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / CAMERA_GLIDE_DURATION_MS);
        const eased = easeOutCubic(progress);
        const nextRect =
          progress >= 1 ? targetRect : lerpBoardFitRect(startRect, targetRect, eased);
        applyFitRect(nextRect, stageBox, surface);
        if (progress < 1) {
          glideRaf = requestAnimationFrame(step);
        } else {
          glideRaf = 0;
        }
      };
      glideRaf = requestAnimationFrame(step);
    };

    const angleChanged = prevAngleRef.current !== effectiveAngle;
    prevAngleRef.current = effectiveAngle;

    raf = requestAnimationFrame(() => align(angleChanged));
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => align(false));
    });
    resize.observe(stage);
    resize.observe(frame);

    return () => {
      cancelAnimationFrame(raf);
      cancelGlide();
      resize.disconnect();
    };
  }, [camera, effectiveAngle, enable3DCards, fitToBoard, frameRef, gl, invalidate, size.height, size.width, stageRef]);

  const borderColor = timeOfDay === 'NIGHT' ? '#8295bd' : '#d6b06b';

  return (
    <group renderOrder={1}>
      {enable3DCards && <ArenaDivider />}
      {!hideOuterBorder && [-ARENA_HALF_DEPTH, ARENA_HALF_DEPTH].map((z) => (
        <mesh key={z} position={[0, ARENA_SURFACE_Y, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[ARENA_HALF_WIDTH * 2, 0.038]} />
          <meshBasicMaterial color={borderColor} transparent opacity={0.86} depthWrite={false} />
        </mesh>
      ))}
      {!hideOuterBorder && [-ARENA_HALF_WIDTH, ARENA_HALF_WIDTH].map((x) => (
        <mesh key={x} position={[x, ARENA_SURFACE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.038, ARENA_HALF_DEPTH * 2]} />
          <meshBasicMaterial color={borderColor} transparent opacity={0.86} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
