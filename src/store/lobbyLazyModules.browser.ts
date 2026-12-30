import type {
  AiRuntimeModule,
  CardPracticeModule,
  MatchEngineModule,
  PveNpcModule,
} from './lobbyLazyModules';

let cachedMatchEngine: MatchEngineModule | null = null;
let matchEnginePromise: Promise<MatchEngineModule> | null = null;

let cachedAiRuntime: AiRuntimeModule | null = null;
let aiRuntimePromise: Promise<AiRuntimeModule> | null = null;

let cachedPveNpc: PveNpcModule | null = null;
let pveNpcPromise: Promise<PveNpcModule> | null = null;

let cachedCardPractice: CardPracticeModule | null = null;
let cardPracticePromise: Promise<CardPracticeModule> | null = null;

export function getMatchEngineSync(): MatchEngineModule | null {
  return cachedMatchEngine;
}

export function requireMatchEngineSync(): MatchEngineModule {
  if (!cachedMatchEngine) {
    throw new Error('Match engine bundle has not finished loading yet.');
  }
  return cachedMatchEngine;
}

export function loadMatchEngine(): Promise<MatchEngineModule> {
  if (cachedMatchEngine) return Promise.resolve(cachedMatchEngine);
  if (!matchEnginePromise) {
    matchEnginePromise = import('./matchEngineBundle')
      .then((mod) => {
        cachedMatchEngine = mod;
        return mod;
      })
      .catch((err) => {
        matchEnginePromise = null;
        throw err;
      });
  }
  return matchEnginePromise;
}

export function preloadMatchEngine(): Promise<void> {
  return loadMatchEngine()
    .then(() => undefined)
    .catch(() => undefined);
}

export function getAiRuntimeSync(): AiRuntimeModule | null {
  return cachedAiRuntime;
}

export function loadAiRuntime(): Promise<AiRuntimeModule> {
  if (cachedAiRuntime) return Promise.resolve(cachedAiRuntime);
  if (!aiRuntimePromise) {
    aiRuntimePromise = import('./matchAiBundle')
      .then((mod) => {
        cachedAiRuntime = mod;
        return mod;
      })
      .catch((err) => {
        aiRuntimePromise = null;
        throw err;
      });
  }
  return aiRuntimePromise;
}

export function preloadAiRuntime(): Promise<void> {
  return loadAiRuntime()
    .then(() => undefined)
    .catch(() => undefined);
}

export function getPveNpcSync(): PveNpcModule | null {
  return cachedPveNpc;
}

export function registerPveNpcSync(mod: PveNpcModule): void {
  cachedPveNpc = mod;
}

export function loadPveNpc(): Promise<PveNpcModule> {
  if (cachedPveNpc) return Promise.resolve(cachedPveNpc);
  if (!pveNpcPromise) {
    pveNpcPromise = import('@/engine/pveNpcMatches')
      .then((mod) => {
        cachedPveNpc = {
          PVE_NPC_MATCHES: mod.PVE_NPC_MATCHES,
          createPveNpcMatch: mod.createPveNpcMatch,
        };
        return cachedPveNpc;
      })
      .catch((err) => {
        pveNpcPromise = null;
        throw err;
      });
  }
  return pveNpcPromise;
}

export function getCardPracticeSync(): CardPracticeModule | null {
  return cachedCardPractice;
}

export function loadCardPractice(): Promise<CardPracticeModule> {
  if (cachedCardPractice) return Promise.resolve(cachedCardPractice);
  if (!cardPracticePromise) {
    cardPracticePromise = import('@/engine/cardPractice')
      .then((mod) => {
        cachedCardPractice = { createCardPractice: mod.createCardPractice };
        return cachedCardPractice;
      })
      .catch((err) => {
        cardPracticePromise = null;
        throw err;
      });
  }
  return cardPracticePromise;
}

export function preloadCardPractice(): Promise<void> {
  return loadCardPractice()
    .then(() => undefined)
    .catch(() => undefined);
}
