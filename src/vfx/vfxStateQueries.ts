/**
 * Lightweight, dependency-free VFX card IDs and pure GameState status queries.
 * Imported by GameBoard/HUD components without pulling heavy VFX sprite atlases,
 * JSON manifests, or Grok motion globs into the initial GameBoard chunk.
 */
import type { GameState } from '@/engine/types';

export const EDEN_GARDEN_ID = 'dec13-eden-039';
export const HELL_SUN_ID = 'gbr-v2-red-131';
export const SOLAR_WALL_ID = 'gbr-v2-red-133';
export const FROSTWATER_ID = 'gbr-v2-blue-153';

export const hellSunActive = (state: {
  phase: string;
  timeOfDay: string;
  gbrRedSolarOwner?: string;
}) =>
  state.phase === 'PLAYING' &&
  state.timeOfDay === 'DAY' &&
  state.gbrRedSolarOwner !== undefined;

export const solarWallActive = (state: {
  phase: string;
  turnNumber: number;
  gbrRedSolarWallUntil?: number;
}) =>
  state.phase === 'PLAYING' &&
  state.gbrRedSolarWallUntil !== undefined &&
  state.turnNumber <= state.gbrRedSolarWallUntil;

export function frostwaterRemaining(s: GameState) {
  if (s.phase !== 'PLAYING') return [];
  return (['player', 'ai'] as const).flatMap((side) =>
    (s.players[side].scheduledBlueEffects ?? [])
      .filter((e) => e.cardId === FROSTWATER_ID && e.turns > 0)
      .map((e) => ({ side, source: e.sourceInstanceId, remaining: e.turns })),
  );
}
