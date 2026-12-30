import { computeNextAiAction, computeAiMulligan, inspectReplayTurnOptions } from '@/engine/ai';
import { computeAutoSeatAction } from '@/engine/pveActions';
import { createCardPractice } from '@/engine/cardPractice';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '@/engine/pveNpcMatches';
import * as matchEngineBundle from './matchEngineBundle';

export type MatchEngineModule = typeof matchEngineBundle;

export interface AiRuntimeModule {
  computeNextAiAction: typeof computeNextAiAction;
  computeAiMulligan: typeof computeAiMulligan;
  inspectReplayTurnOptions: typeof inspectReplayTurnOptions;
  computeAutoSeatAction: typeof computeAutoSeatAction;
}

export interface PveNpcModule {
  PVE_NPC_MATCHES: typeof PVE_NPC_MATCHES;
  createPveNpcMatch: typeof createPveNpcMatch;
}

export interface CardPracticeModule {
  createCardPractice: typeof createCardPractice;
}

const syncMatchEngine: MatchEngineModule = matchEngineBundle;

const syncAiRuntime: AiRuntimeModule = {
  computeNextAiAction,
  computeAiMulligan,
  inspectReplayTurnOptions,
  computeAutoSeatAction,
};

const syncPveNpc: PveNpcModule = {
  PVE_NPC_MATCHES,
  createPveNpcMatch,
};

const syncCardPractice: CardPracticeModule = {
  createCardPractice,
};

export function getMatchEngineSync(): MatchEngineModule | null {
  return syncMatchEngine;
}

export function requireMatchEngineSync(): MatchEngineModule {
  return syncMatchEngine;
}

export function loadMatchEngine(): Promise<MatchEngineModule> {
  return Promise.resolve(syncMatchEngine);
}

export function preloadMatchEngine(): Promise<void> {
  return Promise.resolve();
}

export function getAiRuntimeSync(): AiRuntimeModule | null {
  return syncAiRuntime;
}

export function loadAiRuntime(): Promise<AiRuntimeModule> {
  return Promise.resolve(syncAiRuntime);
}

export function preloadAiRuntime(): Promise<void> {
  return Promise.resolve();
}

export function getPveNpcSync(): PveNpcModule | null {
  return syncPveNpc;
}

export function registerPveNpcSync(_mod: PveNpcModule): void {
  // Always synchronously available in Node / Vitest.
}

export function loadPveNpc(): Promise<PveNpcModule> {
  return Promise.resolve(syncPveNpc);
}

export function getCardPracticeSync(): CardPracticeModule | null {
  return syncCardPractice;
}

export function loadCardPractice(): Promise<CardPracticeModule> {
  return Promise.resolve(syncCardPractice);
}

export function preloadCardPractice(): Promise<void> {
  return Promise.resolve();
}
