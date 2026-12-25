/** Pure, opt-in rules for the W7 Campaign. No player state exists for non-W7 decks. */
export const W7_FAITH_MAX = 10;
export const W7_RING_LIMIT = 3;
export const W7_RING_CYCLE = 7;
export const W7_CARD_PREFIX = 'w7-white-';

export type FaithSource = 'HEAL' | 'BLOCK_SURVIVED' | 'PEACEFUL_END';
export type W7Chime = { threshold: 3 | 5 | 7; cycle: number };
export interface W7State {
  faith: number;
  faithTurn: Partial<Record<FaithSource, number>>;
  attackedTurn?: number;
  ring: number;
  ringCycle: number;
  ringWindow: number;
  ringUsed: number;
}

export function isW7Card(cardId: string): boolean {
  return /^w7-white-0(?:0[1-9]|[1-3][0-9]|40)$/.test(cardId);
}

export function createW7State(): W7State {
  return { faith: 0, faithTurn: {}, ring: 0, ringCycle: 0, ringWindow: 0, ringUsed: 0 };
}

/** Grants one natural Faith per independent condition per global turn. Zero-effect triggers don't count. */
export function awardNaturalFaith(state: W7State, source: FaithSource, turn: number, eligible: boolean): W7State {
  if (!eligible || state.faithTurn[source] === turn) return state;
  return { ...state, faith: Math.min(W7_FAITH_MAX, state.faith + 1), faithTurn: { ...state.faithTurn, [source]: turn } };
}

/** Some printed card effects grant Faith directly; those don't consume a natural trigger. */
export function addW7Faith(state: W7State, amount: number): W7State {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid Faith grant');
  return { ...state, faith: Math.min(W7_FAITH_MAX, state.faith + amount) };
}

export function spendW7Faith(state: W7State, amount: number): W7State {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > state.faith) throw new Error('Insufficient Faith');
  return { ...state, faith: state.faith - amount };
}

export function loseW7Faith(state: W7State, amount = 1): W7State {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid Faith loss');
  return { ...state, faith: Math.max(0, state.faith - amount) };
}

/** Owner-turn stamp is identical for our turn and the intervening opponent turn. */
export function ringW7(state: W7State, amount: number, ownerTurn: number): { state: W7State; chimes: W7Chime[]; accepted: number } {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid Bell count');
  const used = state.ringWindow === ownerTurn ? state.ringUsed : 0;
  const accepted = Math.min(amount, Math.max(0, W7_RING_LIMIT - used));
  let ring = state.ring;
  let cycle = state.ringCycle;
  const chimes: W7Chime[] = [];
  for (let i = 0; i < accepted; i++) {
    ring += 1;
    if (ring === 3 || ring === 5 || ring === 7) chimes.push({ threshold: ring, cycle });
    if (ring === W7_RING_CYCLE) { ring = 0; cycle += 1; }
  }
  return { state: { ...state, ring, ringCycle: cycle, ringWindow: ownerTurn, ringUsed: used + accepted }, chimes, accepted };
}

export function addW7Sin(previous: number, amount: number): number {
  if (!Number.isSafeInteger(previous) || previous < 0 || !Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid Sin');
  return Math.min(3, previous + amount);
}

export function judgmentW7(previous: number, amount: number): number {
  if (!Number.isSafeInteger(previous) || previous < 0 || previous > 3 || !Number.isSafeInteger(amount) || amount < 1 || amount > previous) throw new Error('Insufficient Sin');
  return previous - amount;
}

export type W7OathKind = 'SELF_ATTACK' | 'OWNER_ATTACK' | 'SELF_DAMAGE';
export type W7Oath = {kind:W7OathKind; reward:11|12|15|16|19|20; dueTurn:number;groupId?:string};

/** The human makes the seventh-bell decision before submitting the Ring action.
 *  Replays and bots can omit the choice and use Salvation deterministically. */
export function w7MichaelChoiceNeeded(state:import('./types').GameState,side:import('./types').PlayerId,card:import('./types').CardDefinition,ability=false):boolean {
  const p=state.players[side];
  if(!p.w7)return false;
  const rings=(ability?card.activatedAbility?.effects:card.effects)?.reduce((sum,e)=>sum+(e.type==='W7_RING'?e.amount:0),0)??0;
  if(!rings||!(p.board.some(m=>m?.cardId==='w7-white-040'&&!m.myrSeal&&!m.diveState&&m.health>0)||(!ability&&card.id==='w7-white-040')))return false;
  const window=state.activePlayer===side?state.turnNumber:Math.max(0,state.turnNumber-1);
  return ringW7(p.w7,rings,window).chimes.some(c=>c.threshold===7);
}
