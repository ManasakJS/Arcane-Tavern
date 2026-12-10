export const FIELD_ASSEMBLY_MS = 1580;
export const FIELD_FLOW_PAUSE_MS = 95;
export const FIELD_DETAILS_DELAY_MS = 145;
export const FIELD_MAX_RADIUS = 34;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function distanceToFieldFlow(x: number, z: number, origin: readonly [number, number]): number {
  return Math.hypot(x - origin[0], (z - origin[1]) * .93);
}

export function fieldFlowRadius(elapsed: number, delay = 0): number {
  const t = clamp((elapsed - FIELD_FLOW_PAUSE_MS - delay) / 1260);
  // A slow gather, a decisive roll across the table, then a short settle at the rim.
  return -.42 + (FIELD_MAX_RADIUS + .42) * t * t * (3 - 2 * t);
}
