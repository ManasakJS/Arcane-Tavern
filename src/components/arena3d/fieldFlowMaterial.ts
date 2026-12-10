import type { Material, Vector2 } from 'three';

export type FlowUniforms = {
  uFieldFlowOrigin: { value: Vector2 };
  uFieldFlowRadius: { value: number };
  uFieldFlowSide: { value: number };
  uFieldFlowTime: { value: number };
  uFieldFlowLift: { value: number };
};
const varying = 'varying vec2 vFieldFlowWorld;';
const vertUniforms = 'uniform vec2 uFieldFlowOrigin; uniform float uFieldFlowRadius; uniform float uFieldFlowLift;';
const fragmentUniforms = 'uniform vec2 uFieldFlowOrigin; uniform float uFieldFlowRadius; uniform float uFieldFlowSide; uniform float uFieldFlowTime;';
const main = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
const mask = `
  vec2 fieldFlowDelta = vFieldFlowWorld - uFieldFlowOrigin;
  float fieldFlowD = length(fieldFlowDelta * vec2(1.0, 0.93));
  float fieldFlowT = uFieldFlowTime;
  float fieldFlowRipple = (sin(fieldFlowDelta.x * 1.55 + fieldFlowDelta.y * 0.88 - fieldFlowT * 3.7) * .38
    + sin(fieldFlowDelta.y * 2.13 - fieldFlowDelta.x * .8 + fieldFlowT * 2.4) * .24
    + sin(fieldFlowDelta.x * 3.3 + fieldFlowDelta.y * 2.8 - fieldFlowT * 1.5) * .10)
    * smoothstep(.15, 2.0, fieldFlowD);
  float fieldFlowEdge = uFieldFlowRadius - fieldFlowD + fieldFlowRipple;
  // Static fine-grained feathering near the front keeps the change soft and avoids transparent depth layers.
  float fieldFlowGrain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  if ((fieldFlowEdge + fieldFlowGrain * .47) * uFieldFlowSide < 0.0) discard;
`;

export function addFieldFlowShaders(vertex: string, fragment: string) {
  const worldAssignment = 'vFieldFlowWorld = (modelMatrix * fieldFlowLocal).xz;';
  const standard = vertex.includes('#include <project_vertex>');
  const standardVertex = `
    vec4 fieldFlowLocal = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      fieldFlowLocal = instanceMatrix * fieldFlowLocal;
    #endif
    ${worldAssignment}
    #include <project_vertex>
    if (uFieldFlowLift > 0.0) {
      float fieldFlowDist = length((vFieldFlowWorld-uFieldFlowOrigin)*vec2(1.0,.93));
      float fieldFlowHeight = smoothstep(0.0, 2.50, uFieldFlowRadius - fieldFlowDist);
      vec4 fieldFlowDrop = vec4(0.0, -(1.0-fieldFlowHeight) * uFieldFlowLift, 0.0, 0.0);
      gl_Position += projectionMatrix * viewMatrix * fieldFlowDrop;
    }
  `;
  return {
    vertex: `${varying}\n${vertUniforms}\n` + (standard
      ? vertex.replace('#include <project_vertex>', standardVertex)
      : vertex.replace(main, (source) => `${source}\nvec4 fieldFlowLocal = vec4(position,1.0);\n${worldAssignment}\n`)),
    fragment: `${varying}\n${fragmentUniforms}\n` + fragment.replace(main, (source) => `${source}\nif (uFieldFlowSide != 0.0) {${mask}}\n`),
  };
}

export function useFieldFlowShader(shader: Parameters<Material['onBeforeCompile']>[0], flow?: FlowUniforms) {
  if (!flow) return;
  const built = addFieldFlowShaders(shader.vertexShader, shader.fragmentShader);
  shader.vertexShader = built.vertex;
  shader.fragmentShader = built.fragment;
  Object.assign(shader.uniforms, flow);
}
