/**
 * Offscreen parallel WebGL2 shader pre-compilation for the 3D Temple Arena.
 * Runs during Lobby idle prewarm via THREE.WebGLRenderer.compileAsync (KHR_parallel_shader_compile)
 * with renderer/light/shadow/PMREM settings matched 1:1 to Arena3DCanvas so Chrome's persistent
 * ANGLE/D3D11 shader bytecode cache is already warm before the player presses Start Match.
 */

import * as THREE from 'three';
import type { TempleArenaManager } from './TempleArenaManager';
import { markShadersPrewarmed } from './arenaBootPerf';

const precompiledKeys = new Set<string>();

export function hasPrecompiledTempleShaders(highFx: boolean, themeId: string): boolean {
  return precompiledKeys.has(`${highFx ? 1 : 0}_${themeId}`);
}

export function resetShaderPrecompileStateForTests(): void {
  precompiledKeys.clear();
}

export async function precompileTempleShadersAsync(
  manager: TempleArenaManager,
  highFx: boolean,
  isCancelled?: () => boolean,
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;

  const key = `${highFx ? 1 : 0}_${manager.themeId}`;
  if (precompiledKeys.has(key)) {
    markShadersPrewarmed(true);
    return true;
  }
  if (isCancelled?.() || manager.root.parent !== null) {
    return false;
  }

  let tempRenderer: THREE.WebGLRenderer | null = null;
  let pmremGenerator: THREE.PMREMGenerator | null = null;
  let pmremTarget: THREE.WebGLRenderTarget | null = null;
  let envGeo: THREE.PlaneGeometry | null = null;
  let envMat: THREE.MeshBasicMaterial | null = null;
  const tempScene = new THREE.Scene();

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;

    // Match Arena3DCanvas WebGLRenderer flags 1:1 so ANGLE/D3D11 compiles identical GLSL/HLSL defines
    tempRenderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: true,
    });
    tempRenderer.setSize(1, 1, false);
    tempRenderer.outputColorSpace = THREE.SRGBColorSpace;
    tempRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    tempRenderer.toneMappingExposure = 1.2;
    tempRenderer.shadowMap.enabled = highFx;
    tempRenderer.shadowMap.type = THREE.PCFShadowMap;

    // Match <Environment resolution={64} frames={1}> PMREM CubeUV environment defines
    pmremGenerator = new THREE.PMREMGenerator(tempRenderer);
    const envScene = new THREE.Scene();
    envGeo = new THREE.PlaneGeometry(10, 10);
    envMat = new THREE.MeshBasicMaterial({ color: '#d8ecff', side: THREE.DoubleSide });
    const envLightMesh = new THREE.Mesh(envGeo, envMat);
    envLightMesh.position.set(0, 6, 0);
    envLightMesh.rotation.x = Math.PI / 2;
    envScene.add(envLightMesh);
    pmremTarget = pmremGenerator.fromScene(envScene, 0, 0.1, 100);

    // Abort cleanly if the player launched a match while setting up the offscreen context
    if (isCancelled?.() || manager.root.parent !== null) {
      return false;
    }

    tempScene.fog = manager.fog;
    tempScene.environment = pmremTarget.texture;
    tempScene.add(manager.root);

    const tempCamera = new THREE.PerspectiveCamera(41, 16 / 9, 0.5, 260);
    tempCamera.position.set(0, 10.5, 9.2);
    tempCamera.lookAt(0, -0.25, 0.15);
    tempCamera.updateMatrixWorld(true);

    if (typeof tempRenderer.compileAsync === 'function') {
      await tempRenderer.compileAsync(tempScene, tempCamera);
    } else {
      tempRenderer.compile(tempScene, tempCamera);
    }

    precompiledKeys.add(key);
    markShadersPrewarmed(true);
    return true;
  } catch {
    // Strictly best-effort; never disrupt Lobby or live match rendering.
    return false;
  } finally {
    if (tempScene.children.includes(manager.root)) {
      tempScene.remove(manager.root);
    }
    pmremTarget?.dispose();
    pmremGenerator?.dispose();
    envGeo?.dispose();
    envMat?.dispose();
    if (tempRenderer) {
      tempRenderer.dispose();
      tempRenderer.forceContextLoss();
    }
  }
}
