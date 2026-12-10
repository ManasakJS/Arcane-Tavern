import type { PlayerId } from '@/engine/types';

export type RecapEntry = {
  id: string;
  turn: number;
  kind: 'damage' | 'heal' | 'removal';
  side: PlayerId;
  heroSide?: PlayerId;
  amount: number;
  cardId?: string;
};

const MAX_RECAP_EVENTS = 2400;
const sides = ['player', 'ai'] as const;

export function appendRecap(previous: RecapEntry[], added: readonly { recap?: RecapEntry }[]): RecapEntry[] {
  const next = added.flatMap(entry => entry.recap ? [entry.recap] : []);
  if (!next.length) return previous;
  const byId = new Map(previous.map(entry => [entry.id, entry]));
  for (const entry of next) if (!byId.has(entry.id)) byId.set(entry.id, entry);
  return Array.from(byId.values()).slice(-MAX_RECAP_EVENTS);
}

type TurningPoint = {
  turn: number;
  heroDamage: Record<PlayerId, number>;
  heroHeal: Record<PlayerId, number>;
  removed: Record<PlayerId, number>;
  cardIds: string[];
  score: number;
};
type CardLeader = { kind: 'damage' | 'heal'; side: PlayerId; cardId: string; amount: number };

export function summarizeMatch(entries: readonly RecapEntry[]) {
  const turns = new Map<number, TurningPoint>();
  const cards = new Map<string, CardLeader>();
  for (const event of entries) {
    const { turn, kind, side, heroSide, amount, cardId } = event;
    if (turn < 1 || amount <= 0) continue;
    if (cardId && kind !== 'removal') {
      const key = `${kind}:${side}:${cardId}`;
      const existing = cards.get(key);
      cards.set(key, { kind, side, cardId, amount: (existing?.amount ?? 0) + amount });
    }
    if (kind !== 'removal' && !heroSide) continue;
    const point = turns.get(turn) ?? {
      turn, heroDamage: { player: 0, ai: 0 }, heroHeal: { player: 0, ai: 0 },
      removed: { player: 0, ai: 0 }, cardIds: [], score: 0,
    };
    if (kind === 'removal') {
      point.removed[side] += amount;
      point.score += 4 * amount;
    } else if (heroSide) {
      point[kind === 'damage' ? 'heroDamage' : 'heroHeal'][heroSide] += amount;
      point.score += amount * (kind === 'damage' ? 1 : 0.65);
    }
    if (cardId && point.cardIds.length < 4 && !point.cardIds.includes(cardId)) point.cardIds.push(cardId);
    turns.set(turn, point);
  }
  const highlights = [...turns.values()].sort((a,b) => b.score - a.score || a.turn - b.turn)
    .slice(0,3).sort((a,b) => a.turn - b.turn);
  const ranked = [...cards.values()].sort((a,b) => b.amount - a.amount || a.cardId.localeCompare(b.cardId));
  const leaders = sides.flatMap(side => (['damage','heal'] as const).flatMap(kind => {
    const first = ranked.find(entry => entry.kind === kind && entry.side === side);
    return first ? [first] : [];
  }));
  return { highlights, leaders };
}
