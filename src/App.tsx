import React, { lazy, Suspense, useEffect, useState } from 'react';
import { audioBus } from '@/audio/audioBus';
import { bgm, getAppBgmMood } from '@/audio/bgm';
import { useViewportMode } from '@/hooks/useViewportMode';
import { launchAccountPve, selectAccountEnding, useAuthStore } from '@/store/useAuthStore';
import { loadMatchEngine, loadPveNpc } from '@/store/lobbyLazyModules';
import { useGameStore } from '@/store/useGameStore';
import { LobbyScreen } from './components/LobbyScreen';
import { useLocale } from './i18n/Locale';
import { DeckDoorProvider, useDeckDoor } from './components/DeckDoorTransition';
import { startLobbyArenaPrewarm } from './components/arena3d/arenaPrewarm';

const loadPveCampaign = () => import('./components/PveCampaign');
const PveCampaign = lazy(loadPveCampaign);
const GameBoard = lazy(() => import('./components/GameBoard').then(m => ({ default: m.GameBoard })));
const GlojoReview = lazy(() => import('./glojo/GlojoReview').then(m => ({ default: m.GlojoReview })));
const TutorialScreen = lazy(() => import('./tutorial/TutorialScreen').then(m => ({ default: m.TutorialScreen })));
const HowToPlayModal = lazy(() => import('./components/HowToPlayModal').then(m => ({ default: m.HowToPlayModal })));
const AuthModal = lazy(() => import('./components/AuthModal').then(m => ({ default: m.AuthModal })));

const AppContent: React.FC = () => {
  const { start: showDeckDoor } = useDeckDoor();
  const { t } = useLocale();
  const [pveError, setPveError] = useState<string | null>(null);
  const [tutorial, setTutorial] = useState(false);
  const [glojoReview, setGlojoReview] = useState(false);
  const [musicLibraryOpen, setMusicLibraryOpen] = useState(false);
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
  const openPveCampaign = useGameStore((s) => s.openPveCampaign);
  const startPveMatch = useGameStore((s) => s.startPveMatch);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  const uid = useAuthStore(s => import.meta.env.VITE_SPARK === '1' ? undefined : s.user?.uid);
  const authStatus = useAuthStore(s => s.status);
  const profileReady = useAuthStore(s => s.profile?.id === s.user?.uid && !!s.profile?.pveProgress);
  const saving = useGameStore(s => s.pveSaving);
  const saveError = useGameStore(s => s.pveSaveError);
  const [launching, setLaunching] = useState(false);
  useEffect(() => { setPveError(null); }, [uid]);
  useEffect(() => {
    if (uid && screen === 'PVE' && !saving && !saveError) void useAuthStore.getState().refreshProfile();
  }, [uid,screen,saving,saveError]);
  const pveProgress = useGameStore((s) => s.pveProgress);
  const pveLastResult = useGameStore((s) => s.pveLastResult);
  const pveLastNpcId = useGameStore((s) => s.pveLastNpcId);
  const getDeckList = useGameStore((s) => s.getDeckList);
  const hasDisplayState = useGameStore((s) => s.displayState !== null);
  const isDisplayGameOver = useGameStore((s) => s.displayState?.phase === 'GAME_OVER');
  const isDisplayNight = useGameStore((s) => s.displayState?.timeOfDay === 'NIGHT');
  const isDisplayTension = useGameStore((s) => {
    const d = s.displayState;
    if (!d) return false;
    const pHero = d.players.player.hero;
    const aHero = d.players.ai.hero;
    return (
      pHero.hp <= 10 ||
      aHero.hp <= 10 ||
      (pHero.statuses.burn ?? 0) > 0 ||
      (aHero.statuses.burn ?? 0) > 0
    );
  });
  const howToPlayOpen = useGameStore((s) => s.howToPlayOpen);
  const authModalOpen = useAuthStore((s) => s.authModalOpen);
  const hasUnpinnedHoveredCard = useGameStore((s) => s.hoveredCard !== null && !s.hoveredCard.previewSide);
  const interactionMode = useGameStore((s) => s.interaction.mode);
  const setPointerPos = useGameStore((s) => s.setPointerPos);
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  const cancelInteraction = useGameStore((s) => s.cancelInteraction);
  const tickTurnTimer = useGameStore((s) => s.tickTurnTimer);
  const tryAutoReconnectOnline = useGameStore((s) => s.tryAutoReconnectOnline);
  const { isTouch, isMobile } = useViewportMode();

  // Idle-prewarm GameBoard chunks, Day Vista WebP & temple procedural textures while in Lobby
  useEffect(() => {
    if (screen !== 'LOBBY') return;
    return startLobbyArenaPrewarm({
      fxQuality: settings.fxQuality,
      vfxPreset: settings.vfxPreset,
      compactGpu: isMobile && isTouch,
    });
  }, [isMobile, isTouch, screen, settings.fxQuality, settings.vfxPreset]);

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

  // Keep the selected match song continuous across all day/night and HP changes.
  const musicMood = getAppBgmMood({
    inMatch: screen === 'GAME' && hasDisplayState,
    inTowerMenu: screen === 'PVE' || (screen === 'LOBBY' && !tutorial && !glojoReview),
    inLibrary: screen === 'LOBBY' && musicLibraryOpen && !tutorial && !glojoReview,
    inPractice: Boolean(practiceCardId),
    gameOver: isDisplayGameOver,
    night: isDisplayNight,
    tension: isDisplayTension,
  });
  useEffect(() => bgm.setMood(musicMood), [musicMood]);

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
    if (isTouch && hasUnpinnedHoveredCard) {
      setHoveredCard(null);
    }
  }, [isTouch, hasUnpinnedHoveredCard, setHoveredCard]);

  // Track pointer position & allow Escape / Right-Click cancel only while targeting
  useEffect(() => {
    const isInteractiveTargeting =
      interactionMode === 'CARD_TARGET' ||
      interactionMode === 'SLOT_PICK' ||
      interactionMode === 'ABILITY_TARGET' ||
      interactionMode === 'BLOCK_TARGET' ||
      interactionMode === 'RESOURCE_TARGET';

    if (!isInteractiveTargeting) return;

    const handlePointerMove = (e: PointerEvent) => {
      setPointerPos({ x: e.clientX, y: e.clientY });
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      cancelInteraction();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelInteraction();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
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

  if (glojoReview && screen === 'LOBBY') {
    return (
      <Suspense fallback={<div role="status" className="p-6 text-amber-100">{t('กำลังโหลด…', 'Loading…')}</div>}>
        <GlojoReview onExit={() => setGlojoReview(false)} />
      </Suspense>
    );
  }
  if (tutorial && screen === 'LOBBY') {
    return (
      <Suspense fallback={<div role="status" className="p-6 text-amber-100">{t('กำลังโหลดบทเรียน…', 'Loading tutorial…')}</div>}>
        <TutorialScreen onExit={() => setTutorial(false)} />
      </Suspense>
    );
  }

  if (screen === 'PVE') {
    const deck = getDeckList().find((d) => d.id === settings.playerDeckId);
    return (
      <Suspense fallback={<div role="status" className="p-6 text-amber-100">{t('กำลังเปิดแคมเปญ…', 'Opening campaign…')}</div>}>
        <PveCampaign key={uid ?? 'offline'}
          account={!!uid} accountEnding={pveProgress.ending}
          onEnding={uid ? async ending => {
            try { await selectAccountEnding(uid,ending); setPveError(null); }
            catch { setPveError(t('บันทึกตอนจบไม่ได้ ลองอีกครั้ง', 'Cannot save ending. Please retry.')); }
          } : undefined}
          saving={saving || launching}
          onRetry={saveError ? () => useGameStore.getState().retryPveSave() : undefined}
          onDismiss={saveError ? () => useGameStore.getState().dismissPveSave() : undefined}
          clearedStages={pveProgress.clearedStages} gold={pveProgress.gold}
          deckName={deck ? t(deck.name, deck.nameEn) : t('เด็คเริ่มต้น', 'Starter deck')}
          matchResult={pveLastResult ?? undefined} initialNpcId={pveLastResult?.npcId ?? pveLastNpcId ?? undefined}
          launchError={pveError ?? undefined}
          onStart={async (npcId) => {
            if (saving || launching || saveError) return;
            if (authStatus === 'LOADING' || (uid && !profileReady)) {
              setPveError(t('กำลังโหลดบัญชี โปรดลองอีกครั้ง', 'Waiting for account. Try again.'));
              void useAuthStore.getState().refreshProfile();
              return;
            }
            if (uid && deck) {
              setLaunching(true);
              try {
                if (await launchAccountPve(uid,npcId,deck)) setPveError(null);
                else setPveError(t('เริ่มด่านไม่ได้ ตรวจสอบเด็คและด่าน', 'Check deck and stage.'));
              } catch {
                setPveError(t('เริ่มด่านออนไลน์ไม่ได้ ตรวจสอบการเชื่อมต่อและเด็ค', 'Unable to start. Check connection and deck.'));
              } finally { setLaunching(false); }
              return;
            }
            if (!uid) {
              await Promise.all([loadPveNpc(), loadMatchEngine()]);
              if (startPveMatch(npcId)) {
                setPveError(null);
                return;
              }
            }
            setPveError(t('ยังเริ่มด่านนี้ไม่ได้ เช็กว่าด่านปลดล็อกแล้วและเด็คมีการ์ดที่ใช้ได้ครบ 40 ใบ', 'Check that this Episode is unlocked and the deck has 40 legal cards.'));
          }}
          onClose={() => { setPveError(null); returnToLobby(); }}
        />
      </Suspense>
    );
  }

  return (
    <>
      {screen === 'LOBBY' ? <LobbyScreen onOpenPve={() => showDeckDoor(openPveCampaign, loadPveCampaign)} onLibraryViewChange={setMusicLibraryOpen} onStartTutorial={() => setTutorial(true)} onOpenGlojoReview={import.meta.env.VITE_GLOJO_REVIEW === 'true' ? () => setGlojoReview(true) : undefined} /> : (
        <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-[45] flex items-center justify-center bg-[#0e0a08]"
            >
              <div className="flex items-center gap-3 rounded-full border border-amber-400/50 bg-[#120d0a]/90 px-5 py-2.5 text-amber-100 shadow-[0_10px_35px_rgba(0,0,0,0.65)]">
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full border-2 border-amber-400/30 border-t-amber-300 animate-spin"
                />
                <span className="text-sm font-semibold tracking-wide">
                  {t('กำลังโหลดสนาม…', 'Loading arena…')}
                </span>
              </div>
            </div>
          }
        >
          <GameBoard />
        </Suspense>
      )}
      {howToPlayOpen && (
        <Suspense fallback={null}>
          <HowToPlayModal />
        </Suspense>
      )}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal />
        </Suspense>
      )}
    </>
  );
};

export const App: React.FC = () => <DeckDoorProvider><AppContent /></DeckDoorProvider>;

export default App;
