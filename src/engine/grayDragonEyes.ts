import { findCardDef } from './cardRegistry';
import { getTotalAvailableMana } from './mana';
import { type GameState, type PlayerState, type PlayerId } from './types';

const LOOK_COUNT = 10;

export function grayDragonEyesBounds(player: PlayerState): number {
  return Math.min(3, player.deck.length);
}

export function grayDragonEyeCandidates(state: GameState, owner: PlayerId) {
  const choice = state.pendingDrawHandChoice;
  return choice?.playerId === owner && choice.destination === 'GRAY_DRAGON_EYES'
    ? state.players[owner].deck.slice(0, LOOK_COUNT) : [];
}

export function validGrayDragonEyesChoice(state: GameState, owner: PlayerId, selected: unknown): selected is string[] {
  const choice = state.pendingDrawHandChoice;
  if (choice?.playerId !== owner || choice.destination !== 'GRAY_DRAGON_EYES' || !Array.isArray(selected)) return false;
  if (selected.length !== grayDragonEyesBounds(state.players[owner]) || new Set(selected).size !== selected.length) return false;
  const allowed = new Set(grayDragonEyeCandidates(state, owner).map(c => c.instanceId));
  for (const id of selected) if (typeof id !== 'string' || !allowed.has(id)) return false;
  return true;
}

export function chooseGrayDragonEyesForBot(state: GameState, owner: PlayerId): string[] {
  const player = state.players[owner];
  const budget = Math.max(1, getTotalAvailableMana(player));
  const creatureCount = player.hand.filter(card => findCardDef(card.cardId)?.type === 'CREATURE').length;
  return grayDragonEyeCandidates(state, owner).map((card,index) => {
    const def = findCardDef(card.cardId);
    if (!def) return {id:card.instanceId, index, score:-1000};
    const playable = def.cost <= budget + 2;
    const creature = def.type === 'CREATURE';
    const score = (playable ? 12 : -1.5 * (def.cost - budget)) +
      (creature ? Math.min(10, (def.attack ?? 0) + (def.health ?? 0)) * .8 + (creatureCount < 2 ? 4 : 0) : 2) +
      (def.rarity === 'EPIC' || def.rarity === 'LEGENDARY' ? 2 : 0);
    return {id:card.instanceId, index, score};
  }).sort((a,b) => b.score - a.score || a.index - b.index)
    .slice(0, grayDragonEyesBounds(player)).map(card => card.id);
}
