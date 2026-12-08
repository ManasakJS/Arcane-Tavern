import React, { useEffect } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { LobbyScreen } from './components/LobbyScreen';
import { GameBoard } from './components/GameBoard';
import { HowToPlayModal } from './components/HowToPlayModal';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const settings = useGameStore((s) => s.settings);
  const interactionMode = useGameStore((s) => s.interaction.mode);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const tickTurnTimer = useGameStore((s) => s.tickTurnTimer);

  // Track pointer position & allow Escape / Right-Click cancel for all targeting/slot-pick modes
  useEffect(() => {
    const isInteractiveTargeting =
      interactionMode === 'CARD_TARGET' ||
      interactionMode === 'SLOT_PICK' ||
      interactionMode === 'ABILITY_TARGET' ||
      interactionMode === 'BLOCK_TARGET';

    const handlePointerMove = (e: PointerEvent) => {
      if (isInteractiveTargeting) {
        setPointerPos({ x: e.clientX, y: e.clientY });
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isInteractiveTargeting) {
        e.preventDefault();
        cancelInteraction();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isInteractiveTargeting) {
        cancelInteraction();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [interactionMode, setPointerPos, cancelInteraction]);

  // Turn timer 1-second tick when enabled during an active match
  useEffect(() => {
    if (screen !== 'GAME' || !settings.turnTimerEnabled) return;
    const interval = window.setInterval(() => {
      tickTurnTimer();
    }, 1000);
    return () => window.clearInterval(interval);
  }, [screen, settings.turnTimerEnabled, tickTurnTimer]);

  return (
    <>
      {screen === 'LOBBY' ? <LobbyScreen /> : <GameBoard />}
      <HowToPlayModal />
    </>
  );
};

export default App;
