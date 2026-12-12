import decks from '../data/pve-npc-decks.json';
import { createMatch } from './reducer';
import { installPveObjective } from './pveObjectives';
import type { AiDifficulty, ManaColor, MatchConfig } from './types';

export type PveNpcMatch = {
  readonly id: string;
  readonly npc: string;
  readonly chapter: number;
  readonly stage: number;
  readonly hp: number;
  readonly difficulty: AiDifficulty;
  readonly basePresetId: string;
  readonly colors: readonly ManaColor[];
  readonly styles: readonly string[];
  readonly keyCards: readonly string[];
  readonly cardIds: readonly string[];
};

export const PVE_NPC_MATCHES: readonly PveNpcMatch[] = decks as PveNpcMatch[];
const byId = new Map(PVE_NPC_MATCHES.map((npc) => [npc.id, npc]));

type PlayerConfig = Pick<MatchConfig, 'playerDeckId'|'playerDeckCardIds'|'playerColor'|'playerColors'|'seed'>;

/** PvE-only engine entry point. Does not change normal matches, online matchmaking or rewards. */
export function createPveNpcMatch(npcId: string, player: PlayerConfig) {
  const npc = byId.get(npcId);
  if (!npc) return null;
  const match = createMatch({
    ...player,
    aiDeckId: 'pve-' + npc.id,
    aiDeckCardIds: [...npc.cardIds],
    aiColors: [...npc.colors],
    aiDifficulty: npc.difficulty,
  });
  const hero = match.state.players.ai.hero;
  hero.hp = npc.hp;
  hero.maxHp = npc.hp;
  match.state.pveNpcStage = npc.stage;
  installPveObjective(match.state,npc.id,match.events);
  return match;
}
