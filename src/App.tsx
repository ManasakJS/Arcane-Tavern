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

  // Track pointer position for TargetingArrow & cancel targeting on Escape / Right-Click
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (interactionMode !== 'IDLE') {
        setPointerPos({ x: e.clientX, y: e.clientY });
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (interactionMode !== 'IDLE') {
        e.preventDefault();
        cancelInteraction();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && interactionMode !== 'IDLE') {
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
