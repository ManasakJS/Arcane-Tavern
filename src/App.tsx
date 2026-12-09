import React, { useEffect, useState } from 'react';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useGameStore } from '@/store/useGameStore';
import { LobbyScreen } from './components/LobbyScreen';
import { GameBoard } from './components/GameBoard';
import { GlojoReview } from './glojo/GlojoReview';
import { TutorialScreen } from './tutorial/TutorialScreen';
import { HowToPlayModal } from './components/HowToPlayModal';

export const App: React.FC = () => {
  const [tutorial, setTutorial] = useState(false);
  const [glojoReview, setGlojoReview] = useState(false);
  const screen = useGameStore((s) => s.screen);
  useEffect(() => {
    if (screen !== 'LOBBY') {
      setTutorial(false);
      setGlojoReview(false);
    }
  }, [screen]);
  const gameMode = useGameStore((s) => s.gameMode);
  const settings = useGameStore((s) => s.settings);
  const hoveredCard = useGameStore((s) => s.hoveredCard);
  const interactionMode = useGameStore((s) => s.interaction.mode);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const tickTurnTimer = useGameStore((s) => s.tickTurnTimer);
  const tryAutoReconnectOnline = useGameStore((s) => s.tryAutoReconnectOnline);
  const { isTouch } = useViewportMode();

  // Attempt seamless online session reconnection on startup if a token is saved
  useEffect(() => {
    tryAutoReconnectOnline();
  }, [tryAutoReconnectOnline]);

  // Prevent hoveredCard flicker on touch devices
  useEffect(() => {
    if (isTouch && hoveredCard !== null && !hoveredCard.previewSide) {
      setHoveredCard(null);
    }
  }, [isTouch, hoveredCard, setHoveredCard]);

  // Track pointer position & allow Escape / Right-Click cancel for all targeting/slot-pick modes
  useEffect(() => {
    const isInteractiveTargeting =
      interactionMode === 'CARD_TARGET' ||
      interactionMode === 'SLOT_PICK' ||
      interactionMode === 'ABILITY_TARGET' ||
      interactionMode === 'BLOCK_TARGET' ||
      interactionMode === 'RESOURCE_TARGET';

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

  // Turn timer 1-second tick when enabled (or always in ONLINE matches)
  useEffect(() => {
    if (screen !== 'GAME' || (gameMode !== 'ONLINE' && !settings.turnTimerEnabled)) {
      return;
    }
    const interval = window.setInterval(() => {
      tickTurnTimer();
    }, 1000);
    return () => window.clearInterval(interval);
  }, [screen, gameMode, settings.turnTimerEnabled, tickTurnTimer]);

  if (glojoReview && screen === 'LOBBY') return <GlojoReview onExit={() => setGlojoReview(false)} />;
  if (tutorial && screen === 'LOBBY') return <TutorialScreen onExit={() => setTutorial(false)} />;

  return (
    <>
      {screen === 'LOBBY' ? <LobbyScreen onStartTutorial={() => setTutorial(true)} onOpenGlojoReview={import.meta.env.VITE_GLOJO_REVIEW === 'true' ? () => setGlojoReview(true) : undefined} /> : <GameBoard />}
      <HowToPlayModal />
    </>
  );
};

export default App;
