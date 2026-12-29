import { it } from 'vitest';
import { createMatch, getAllDecks } from '../src/engine';
import { useGameStore } from '../src/store/useGameStore';

it('measures runtime engine and store performance', () => {
  // 1. Engine match creation benchmark (50 matches)
  const decks = getAllDecks();
  const d1 = decks[0];
  const d2 = decks[1];
  const iterations = 50;
  const tMatch0 = performance.now();
  for (let i = 0; i < iterations; i++) {
    createMatch({
      playerDeckId: d1.id,
      aiDeckId: d2.id,
      seed: 1000 + i,
    });
  }
  const createMatchTotalMs = performance.now() - tMatch0;

  // 2. Store tickClock(250) benchmark (200 ticks = 50 seconds of idle match)
  const store = useGameStore.getState();
  store.updateSettings({ playerDeckId: d1.id, aiDeckId: d2.id, aiDifficulty: 'normal' });
  store.startMatch({ instantAnimations: true, seed: 4242 });

  const st = useGameStore.getState().gameState;
  if (!st) throw new Error('Match failed to initialize');
  const playingState = {
    ...st,
    phase: 'PLAYING' as const,
    turnStep: 'MAIN_1' as const,
    activePlayer: 'player' as const,
    clock: {
      ...st.clock,
      activeClockPlayer: 'player' as const,
    },
  };
  useGameStore.setState({
    gameState: playingState,
    displayState: playingState,
    isAnimating: false,
  });

  const ticks = 200;
  let playersRefKept = 0;
  let playerBoardRefKept = 0;
  let displayStateChangedCount = 0;

  let prevDisplay = useGameStore.getState().displayState;
  const tTick0 = performance.now();
  for (let i = 0; i < ticks; i++) {
    useGameStore.getState().tickClock(250);
    const nextDisplay = useGameStore.getState().displayState;
    if (nextDisplay !== prevDisplay) displayStateChangedCount++;
    if (nextDisplay && prevDisplay) {
      if (nextDisplay.players === prevDisplay.players) playersRefKept++;
      if (nextDisplay.players.player.board === prevDisplay.players.player.board) {
        playerBoardRefKept++;
      }
    }
    prevDisplay = nextDisplay;
  }
  const tickElapsedMs = performance.now() - tTick0;

  useGameStore.getState().returnToLobby();

  console.log(
    'PERF_RUNTIME_JSON:' +
      JSON.stringify({
        createMatch: {
          iterations,
          totalMs: +createMatchTotalMs.toFixed(2),
          avgMs: +(createMatchTotalMs / iterations).toFixed(3),
        },
        tickClock: {
          ticks,
          elapsedMs: +tickElapsedMs.toFixed(2),
          avgTickMs: +(tickElapsedMs / ticks).toFixed(4),
          playersRefStablePct: +((playersRefKept / ticks) * 100).toFixed(1),
          boardRefStablePct: +((playerBoardRefKept / ticks) * 100).toFixed(1),
          displayStateChangedCount,
        },
      }),
  );
});
