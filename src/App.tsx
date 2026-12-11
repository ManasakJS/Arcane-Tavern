import React, { useEffect, useState } from 'react';
import { audioBus } from '@/audio/audioBus';
import { bgm, type BgmMood } from '@/audio/bgm';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useAuthStore } from '@/store/useAuthStore';
import { useGameStore } from '@/store/useGameStore';
import { AuthModal } from './components/AuthModal';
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
  const practiceCardId = useGameStore((s) => s.practiceCardId);
  const settings = useGameStore((s) => s.settings);
  const displayState = useGameStore((s) => s.displayState);
  const hoveredCard = useGameStore((s) => s.hoveredCard);
  const interactionMode = useGameStore((s) => s.interaction.mode);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const tickTurnTimer = useGameStore((s) => s.tickTurnTimer);
  const tryAutoReconnectOnline = useGameStore((s) => s.tryAutoReconnectOnline);
  const { isTouch } = useViewportMode();

  // Unlock Web Audio and start adaptive BGM on the player's first gesture
  useEffect(() => {
    const handleUnlock = () => {
      audioBus.unlock();
      bgm.onUserGesture();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  // Adapt BGM mood seamlessly to Lobby, Day, Night, Low-HP/Burn Tension, or Game Over
  useEffect(() => {
    let mood: BgmMood = 'lobby';
    if (screen === 'GAME' && displayState) {
      const pHp = displayState.players.player.hero.hp;
      const aHp = displayState.players.ai.hero.hp;
      const pBurn = displayState.players.player.hero.statuses.burn;
      const aBurn = displayState.players.ai.hero.statuses.burn;
      if (displayState.phase === 'GAME_OVER') {
        mood = 'silence';
      } else if (pHp <= 10 || aHp <= 10 || pBurn > 0 || aBurn > 0) {
        mood = 'battle_tension';
      } else if (displayState.timeOfDay === 'NIGHT') {
        mood = 'battle_night';
      } else {
        mood = 'battle_day';
      }
    }
    bgm.setMood(mood);
  }, [
    screen,
    displayState?.phase,
    displayState?.timeOfDay,
    displayState?.players.player.hero.hp,
    displayState?.players.ai.hero.hp,
    displayState?.players.player.hero.statuses.burn,
    displayState?.players.ai.hero.statuses.burn,
  ]);

  // Attempt seamless online session reconnection on startup if a token is saved
  useEffect(() => {
    tryAutoReconnectOnline();
  }, [tryAutoReconnectOnline]);

  // Initialize Firebase Auth subscription and cloud deck sync lifecycle
  useEffect(() => {
    return useAuthStore.getState().initAuth();
  }, []);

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
    if (screen !== 'GAME' || practiceCardId || (gameMode !== 'ONLINE' && !settings.turnTimerEnabled)) {
      return;
    }
    const interval = window.setInterval(() => {
      tickTurnTimer();
    }, 1000);
    return () => window.clearInterval(interval);
  }, [screen, gameMode, practiceCardId, settings.turnTimerEnabled, tickTurnTimer]);

  if (glojoReview && screen === 'LOBBY') return <GlojoReview onExit={() => setGlojoReview(false)} />;
  if (tutorial && screen === 'LOBBY') return <TutorialScreen onExit={() => setTutorial(false)} />;

  return (
    <>
      {screen === 'LOBBY' ? <LobbyScreen onStartTutorial={() => setTutorial(true)} onOpenGlojoReview={import.meta.env.VITE_GLOJO_REVIEW === 'true' ? () => setGlojoReview(true) : undefined} /> : <GameBoard />}
      <HowToPlayModal />
      <AuthModal />
    </>
  );
};

export default App;
