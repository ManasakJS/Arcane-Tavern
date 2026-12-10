import { describe, expect, it } from 'vitest';
import { distanceToFieldFlow, fieldFlowRadius, FIELD_ASSEMBLY_MS, FIELD_FLOW_PAUSE_MS, FIELD_DETAILS_DELAY_MS } from '../arena3d/fieldAssemblyMotion';
import { addFieldFlowShaders } from '../arena3d/fieldFlowMaterial';

describe('terrain flow', () => {
  it('spreads outward from the Field position at a bounded rate and covers the arena at rest', () => {
    const origin = [2.34, 2.75] as const;
    expect(distanceToFieldFlow(origin[0], origin[1], origin)).toBe(0);
    const near = distanceToFieldFlow(1.8, 2.2, origin);
    const far = distanceToFieldFlow(-5.1, -4, origin);
    expect(near).toBeLessThan(far);
    const radii = [0, 150, 400, 700, 1200, FIELD_ASSEMBLY_MS].map(fieldFlowRadius);
    expect(radii[0]).toBeLessThan(near);
    expect(radii[radii.length-1]).toBeGreaterThan(far);
    for (let i=1;i<radii.length;i++) expect(radii[i]).toBeGreaterThan(radii[i-1]);
  });

  it('gathers briefly after play and lets the scenery trail the ground', () => {
    expect(fieldFlowRadius(FIELD_FLOW_PAUSE_MS)).toBe(fieldFlowRadius(0));
    expect(fieldFlowRadius(570, FIELD_DETAILS_DELAY_MS)).toBeLessThan(fieldFlowRadius(570));
    expect(fieldFlowRadius(FIELD_ASSEMBLY_MS, FIELD_DETAILS_DELAY_MS)).toBe(fieldFlowRadius(FIELD_ASSEMBLY_MS));
  });

  it('applies the same world-space mask to custom and standard arena materials', () => {
    for (const vertex of ['void main() { gl_Position=vec4(position,1.); }',
      'void main(){ vec3 transformed=position;\n#include <project_vertex>\n}']) {
      const result=addFieldFlowShaders(vertex, 'void main() { gl_FragColor=vec4(1.); }');
      expect(result.vertex).toContain('modelMatrix * fieldFlowLocal');
      expect(result.fragment).toContain('uFieldFlowOrigin');
      expect(result.fragment).toContain('discard;');
    }
  });
});
