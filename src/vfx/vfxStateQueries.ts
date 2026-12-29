/**
 * Lightweight, dependency-free VFX card IDs, pure GameState status queries,
 * and log text formatters.
 * Imported by GameBoard/HUD/useGameStore without pulling heavy VFX sprite atlases,
 * JSON manifests, or Grok motion globs into the initial Lobby chunk.
 */
import type { GameEvent } from '@/engine/events';
import type { GameState, PlayerId } from '@/engine/types';

export const EDEN_GARDEN_ID = 'dec13-eden-039';
export const HELL_SUN_ID = 'gbr-v2-red-131';
export const SOLAR_WALL_ID = 'gbr-v2-red-133';
export const FROSTWATER_ID = 'gbr-v2-blue-153';

export type CoinFace = 'heads' | 'tails';
export type FateCoinOutcome = { result: CoinFace; guesses: Record<PlayerId, CoinFace> };
export type DieFace = 1 | 2 | 3 | 4 | 5 | 6;

const otherPlayer = (side: PlayerId): PlayerId => (side === 'player' ? 'ai' : 'player');

export const fateFaceLabel = (face: CoinFace, en = false) =>
  face === 'heads' ? (en ? 'Heads' : 'หัว') : (en ? 'Tails' : 'ก้อย');

export const fateGuessResults = (event: FateCoinOutcome) =>
  (['player', 'ai'] as const).map((side) => {
    const correct = event.guesses[side] === event.result;
    return { side, guess: event.guesses[side], correct, target: correct ? otherPlayer(side) : side };
  });

export const sunDiceOutcome = (face: DieFace, en = false) =>
  (en
    ? [
        'Destroy top card (draw Legendaries first)',
        'Mark 2 hand cards • 2 turns',
        'Lose 3 minutes if possible',
        'All creatures take 4 damage',
        'All creatures gain permanent +5 ATK',
        'Both heroes take 6 damage',
      ]
    : [
        'ทำลายใบบนเด็ค (จั่ว Legendary ก่อน)',
        'สุ่มเผาการ์ดบนมือ 2 ใบ • 2 เทิร์น',
        'ลดเวลาแข่ง 3 นาที หากเวลาเพียงพอ',
        'ครีเชอร์ทุกตัวรับ 4 ดาเมจ',
        'ครีเชอร์ทุกตัว +5 ATK ถาวร',
        'ฮีโร่ทั้งสองฝ่ายรับ 6 ดาเมจ',
      ])[face - 1];

export function gardenBankDelta(
  s: GameState,
  e: GameEvent,
): { side: PlayerId; fieldId: string; before: number; after: number; gain: number } | null {
  if (e.type !== 'HEALING_DONE' || e.sourceCardId === EDEN_GARDEN_ID || e.amount < 2) return null;
  const side = e.sourcePlayerId;
  const field = s.players[side].field;
  if (field?.cardId !== EDEN_GARDEN_ID) return null;
  const before = field.edenGardenStoredHealing ?? 0;
  const after = Math.min(80, before + Math.floor(e.amount / 2));
  return after > before ? { side, fieldId: field.instanceId, before, after, gain: after - before } : null;
}

/** Presentation follows the same public HEALING_DONE amount as engine. Both
 * source-side banking and own-garden release are mirrored without extra events. */
export function updateGardenVisualReserve(s: GameState, e: GameEvent): void {
  if (e.type !== 'HEALING_DONE') return;
  const field = s.players[e.sourcePlayerId].field;
  if (field?.cardId !== EDEN_GARDEN_ID) return;
  if (
    e.sourceCardId === EDEN_GARDEN_ID &&
    e.target.kind === 'HERO' &&
    e.target.playerId === e.sourcePlayerId
  ) {
    field.edenGardenStoredHealing = Math.max(0, (field.edenGardenStoredHealing ?? 0) - e.amount);
    return;
  }
  const bank = gardenBankDelta(s, e);
  if (bank) field.edenGardenStoredHealing = bank.after;
}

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
