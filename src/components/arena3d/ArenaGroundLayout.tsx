import { useLayoutEffect, type RefObject } from 'react';
import { useThree } from '@react-three/fiber';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { alignArenaFaces } from './arenaUprightFace';

// One play rectangle is shared by the world-space inlay and the HTML hit targets.
const HALF_WIDTH = 5.13;
const HALF_DEPTH = 3.58;
const SURFACE_Y = 0.114;
const CORNERS = [
  [-HALF_WIDTH, -HALF_DEPTH], [HALF_WIDTH, -HALF_DEPTH],
  [HALF_WIDTH, HALF_DEPTH], [-HALF_WIDTH, HALF_DEPTH],
] as const;
type Point = { x: number; y: number };

const CAMERA_HORIZONTAL = 9.05;
const CAMERA_HEIGHT = 10.75;
const CAMERA_DISTANCE = Math.hypot(CAMERA_HORIZONTAL, CAMERA_HEIGHT);
const DEG = Math.PI / 180;

function setCameraPitch(camera: PerspectiveCamera, pitch: number) {
  camera.position.set(0, -0.25 + CAMERA_DISTANCE * Math.sin(pitch),
    0.15 + CAMERA_DISTANCE * Math.cos(pitch));
  camera.lookAt(0, -0.25, 0.15);
  camera.updateMatrixWorld();
}

function resetCamera(camera: PerspectiveCamera) {
  setCameraPitch(camera, Math.atan2(CAMERA_HEIGHT, CAMERA_HORIZONTAL));
  camera.updateProjectionMatrix();
}

export function fitGroundCamera(camera: PerspectiveCamera, viewport: { width: number; height: number },
  rect: { left: number; top: number; width: number; height: number }) {
  // Keep natural optics: choose a usable camera pitch and then zoom uniformly,
  // leaving some space around the board on exceptionally tall or short screens.
  const project = () => CORNERS.map(([x, z]) => {
    const v = new Vector3(x, SURFACE_Y, z).project(camera);
    return { x: (v.x + 1) / 2 * viewport.width, y: (1 - v.y) / 2 * viewport.height };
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
  const shiftX = 2 * (rect.left + rect.width / 2) / viewport.width - 1;
  const shiftY = 1 - 2 * (rect.top + rect.height / 2 -
    scale * (centerY - viewport.height / 2)) / viewport.height;
  camera.projectionMatrix.premultiply(new Matrix4().set(
    scale, 0, 0, shiftX,
    0, scale, 0, shiftY,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ));
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return project();
}

export function groundCssMatrix(points: Point[], width: number, height: number) {
  const [tl, tr, br, bl] = points;
  const dx1 = tr.x - br.x, dx2 = bl.x - br.x;
  const dy1 = tr.y - br.y, dy2 = bl.y - br.y;
  const sx = tl.x - tr.x + br.x - bl.x, sy = tl.y - tr.y + br.y - bl.y;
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

export function ArenaGroundLayout({ frameRef }: { frameRef: RefObject<HTMLDivElement> }) {
  const { camera, size, gl, invalidate } = useThree();

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const stage = frame?.parentElement;
    if (!frame || !stage || !(camera instanceof PerspectiveCamera)) return;
    const canvas = gl.domElement;
    const align = () => {
      if (!size.width || !size.height) return;
      // Measure the untransformed layout and reserve the hand and HUD margins.
      const box = stage.getBoundingClientRect();
      const surface = canvas.getBoundingClientRect();
      const width = frame.offsetWidth, height = frame.offsetHeight;
      if (width < 200 || height < 135) {
        delete stage.dataset.arenaGroundAligned;
        frame.style.removeProperty('--arena-ground-matrix');
        resetCamera(camera);
        return;
      }
      const left = box.left - surface.left + frame.offsetLeft;
      const top = box.top - surface.top + frame.offsetTop;
      const insetX = Math.min(width * 0.017, 16);
      const insetY = Math.min(height * 0.025, 10);
      const corners = fitGroundCamera(camera, size, {
        left: left + insetX, top: top + insetY,
        width: width - 2 * insetX, height: height - 2 * insetY,
      });
      const css = groundCssMatrix(corners.map(({ x, y }) => ({ x: x - left, y: y - top })), width, height);
      if (!css) return;
      frame.style.setProperty('--arena-ground-matrix', css);
      stage.dataset.arenaGroundAligned = 'true';
      alignArenaFaces(frame, css);
      invalidate();
    };
    // onCreated sets the camera look direction; measure once it has run.
    let raf = requestAnimationFrame(align);
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(align);
    });
    resize.observe(stage);
    resize.observe(frame);
    let faceRaf = 0;
    const refreshFaces = () => {
      cancelAnimationFrame(faceRaf);
      faceRaf = requestAnimationFrame(() => {
        const css = frame.style.getPropertyValue('--arena-ground-matrix');
        if (stage.dataset.arenaGroundAligned && css) alignArenaFaces(frame, css);
      });
    };
    const content = new MutationObserver(refreshFaces);
    content.observe(frame, { childList: true, subtree: true });
    frame.addEventListener('scroll', refreshFaces, true);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      cancelAnimationFrame(faceRaf);
      content.disconnect();
      frame.removeEventListener('scroll', refreshFaces, true);
      delete stage.dataset.arenaGroundAligned;
      frame.style.removeProperty('--arena-ground-matrix');
      resetCamera(camera);
    };
  }, [camera, frameRef, gl, invalidate, size.width, size.height]);

  return (
    <group renderOrder={1}>
      {[-HALF_DEPTH, HALF_DEPTH].map((z) => (
        <mesh key={z} position={[0, SURFACE_Y, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[HALF_WIDTH * 2, 0.035]} />
          <meshBasicMaterial color="#ae8553" transparent opacity={0.81} depthWrite={false} />
        </mesh>
      ))}
      {[-HALF_WIDTH, HALF_WIDTH].map((x) => (
        <mesh key={x} position={[x, SURFACE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.035, HALF_DEPTH * 2]} />
          <meshBasicMaterial color="#ae8553" transparent opacity={0.81} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
