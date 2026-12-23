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

export interface BoardFitRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes the target screen rectangle for fitGroundCamera().
 * When cinematic vista framing is active on desktop viewports (viewport.height >= 540),
 * anchors the top edge of the board to ~28.5% of viewport height (locking the beloved ~30-32 deg
 * Concept Art low-angle perspective on 1920x912) while keeping the board bottom untouched.
 * Using a viewport-floor anchor guarantees ZERO camera jump whenever top HUD condition banners
 * (e.g. Legendary spell trackers) appear or disappear mid-match!
 */
export function resolveBoardFitRect(
  frameRect: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number },
  vistaHeadroom: boolean,
): BoardFitRect {
  const insetX = Math.min(frameRect.width * 0.017, 16);
  const insetY = Math.min(frameRect.height * 0.025, 10);
  const baseTop = frameRect.top + insetY;
  const baseBottom = frameRect.top + frameRect.height - insetY;

  let effectiveTop = baseTop;
  if (vistaHeadroom && viewport.height >= 540) {
    const minBoardHeight = Math.min(baseBottom - baseTop, Math.max(210, viewport.height * 0.34));
    const cinematicTopFloor = viewport.height * 0.285;
    effectiveTop = Math.max(baseTop, Math.min(cinematicTopFloor, baseBottom - minBoardHeight));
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
  timeOfDay = 'DAY',
  hideOuterBorder = false,
  onAnchorsChange,
}: ArenaGroundLayoutProps) {
  const { camera, size, gl, invalidate } = useThree();
  const lastAnchorsRef = useRef<ArenaProjectedAnchors | null>(null);
  const onAnchorsChangeRef = useRef(onAnchorsChange);
  onAnchorsChangeRef.current = onAnchorsChange;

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
      emitAnchors(null);
      return;
    }

    const canvas = gl.domElement;
    const align = () => {
      if (!size.width || !size.height) return;
      const frameBox = frame.getBoundingClientRect();
      const stageBox = stage.getBoundingClientRect();
      const surface = canvas.getBoundingClientRect();
      const width = frameBox.width;
      const height = frameBox.height;
      if (width < 200 || height < 135) {
        resetCamera(camera);
        emitAnchors(null);
        return;
      }

      const left = frameBox.left - surface.left;
      const top = frameBox.top - surface.top;
      const fitRect = resolveBoardFitRect({ left, top, width, height }, size, vistaHeadroom);

      fitGroundCamera(camera, size, fitRect);

      const anchors = enable3DCards ? projectArenaAnchors(
        camera,
        size,
        {
          left: stageBox.left - surface.left,
          top: stageBox.top - surface.top,
        },
        { width: stageBox.width, height: stageBox.height },
      ) : null;
      emitAnchors(anchors);
      invalidate();
    };

    let raf = requestAnimationFrame(align);
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(align);
    });
    resize.observe(stage);
    resize.observe(frame);

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      resetCamera(camera);
    };
  }, [camera, enable3DCards, fitToBoard, frameRef, gl, invalidate, size.height, size.width, stageRef, vistaHeadroom]);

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
