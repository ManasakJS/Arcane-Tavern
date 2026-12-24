import { grayV2ActingSeat } from '../src/engine/grayV2Timeline';
import { randomInt, randomUUID } from 'node:crypto';
import { setImmediate as yieldToServer } from 'node:timers/promises';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../src/engine/pveNpcMatches';
import { PVE_STAGES_PER_CHAPTER, type PveProgress } from '../src/engine/pveProgress';
import { computeAiMulligan, dispatchAction, endTurnOnTimeout,
  resolveMandatoryChoiceOnTimeout, type GameState, type GameAction } from '../src/engine';
import { isAiPriority, buildSafeAiFallback,computeAutoSeatAction, type PveMove } from '../src/engine/pveActions';
import { validateDeckSubmission, type ValidatedDeck } from './deckValidator';
import type { OnlineDeckSubmission } from './protocol';
import type { IPlayerRepository, PveRun, VerifiedPveMatch } from './repositories/types';

function advanceBot(state: GameState) {
  if (state.phase === 'MULLIGAN' && state.players.player.mulliganDone && !state.players.ai.mulliganDone) {
    return dispatchAction(state, { type: 'CONFIRM_MULLIGAN', playerId: 'ai',
      replaceInstanceIds: computeAiMulligan(state, 'ai') });
  }
  if (!isAiPriority(state)) throw new Error('Unexpected bot action');
  const action = computeAutoSeatAction(state,grayV2ActingSeat(state),state.aiDifficulty);
  if (action) {
    try { return dispatchAction(state, action); } catch { /* same fallback as the game */ }
  }
  return dispatchAction(state, buildSafeAiFallback(state));
}

// Only accept a legal replay of the issued match. Never deserialize client game state,
// bot decisions, reward amounts, account IDs or victory flags.
async function verify(run: PveRun, moves: PveMove[]): Promise<VerifiedPveMatch | false> {
  const match = createPveNpcMatch(run.npcId, {
    playerDeckId: run.deck.deckId, playerDeckCardIds: run.deck.cardIds,
    playerColors: run.deck.colors, playerColor: run.deck.colors[0], seed: run.seed,
  });
  if (!match || !Array.isArray(moves) || !moves.length || moves.length > 10000) return false;
  let state = match.state;
  let ticks = 0, steps = 0;
  const deadline = Date.now() + 30000;
  for (let i = 0; i < moves.length; i++) {
    if (state.phase === 'GAME_OVER' || Date.now() > deadline) return false;
    if (i % 16 === 0) await yieldToServer();
    const move = moves[i];
    if (move === 'bot') {
      if (++steps > 1500) return false;
      state = advanceBot(state).state;
    } else if (typeof move === 'object' && move?.type === 'TICK_CLOCK') {
      if (state.phase !== 'PLAYING' || move.deltaMs !== 250 ||
          ++ticks * 250 > Date.now() - run.started + 1000) return false;
      state = dispatchAction(state, {type:'TICK_CLOCK',deltaMs:250}).state;
    } else if (typeof move === 'object' && move?.type === 'CONCEDE' && move.playerId === 'player') {
      state = dispatchAction(state, {type:'CONCEDE',playerId:'player'}).state;
    } else {
      if (isAiPriority(state) || ++steps > 1500) return false;
      if (move === 'timeout-choice') {
        if (!state.pendingBoardKeepChoice && !state.pendingDrawHandChoice) return false;
        state = resolveMandatoryChoiceOnTimeout(state).state;
      } else if (move === 'timeout-end') {
        if (state.phase !== 'PLAYING' || state.activePlayer !== 'player') return false;
        state = endTurnOnTimeout(state,'player').state;
      } else {
        if (!move || typeof move !== 'object' || move.playerId !== 'player' || move.type === 'CONCEDE') return false;
        if ('xValue' in move && move.xValue !== undefined &&
            (!Number.isSafeInteger(move.xValue) || move.xValue < 0 || move.xValue > 1000)) return false;
        state = dispatchAction(state, move as GameAction).state;
      }
    }
  }
  if (state.phase !== 'GAME_OVER' || !state.winner || !state.endReason) return false;
  const won = state.winner === 'PLAYER_WIN' &&
    (state.endReason === 'HP_ZERO' || state.endReason === 'PVE_OBJECTIVE') && state.pveObjective?.status === 'WON';
  return {
    runId:run.runId, npcId:run.npcId, stage:run.stage, won,
    outcome:state.winner === 'PLAYER_WIN' ? 'WIN' : state.winner === 'AI_WIN' ? 'LOSS' : 'DRAW',
    endReason:state.endReason, turnsPlayed:state.stats.turnsPlayed, startedAt:run.started, endedAt:Date.now(),
  };
}

export class PveSessions {
  private readonly verifying = new Set<string>();
  constructor(private readonly repo: IPlayerRepository,
    private readonly nextSeed = () => randomInt(1, 0x100000000)) {}

  async start(uid: string, progress: PveProgress, npcId: string, submission: OnlineDeckSubmission) {
    const npc = PVE_NPC_MATCHES.find(x => x.id === npcId);
    if (!npc) return null;
    const stage = (npc.chapter - 1) * PVE_STAGES_PER_CHAPTER + npc.stage;
    if (stage > progress.clearedStages + 1) return null;
    let deck: ValidatedDeck;
    try { deck = validateDeckSubmission(submission); } catch { return null; }
    if (deck.deckId.length > 128 || deck.colors.length > 7) return null;
    const started = Date.now();
    if (this.verifying.has(uid)) return null;
    const seed = this.nextSeed();
    const runId = randomUUID();
    await this.repo.savePveRun(uid,{ runId, npcId, deck, stage, seed, started });
    return {runId, seed, progress, colors: deck.colors};
  }

  async finish(uid: string, runId: string, moves: PveMove[]) {
    if (typeof runId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(runId)) return null;
    if (this.verifying.has(uid)) return null;
    this.verifying.add(uid);
    try {
      const receipt = await this.repo.getVerifiedPveMatch(uid,runId);
      if (receipt) return receipt;
      const run = await this.repo.loadPveRun(uid);
      if (!run || run.runId !== runId || Date.now() - run.started > 7200000) return null;
      const match = await verify(run, moves).catch(() => false as const);
      if (!match) return null;
      return await this.repo.recordVerifiedPveMatch(uid,match);
    } finally {
      this.verifying.delete(uid);
    }
  }
}
