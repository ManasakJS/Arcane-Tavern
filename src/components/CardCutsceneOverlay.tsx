import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioBus } from '@/audio/audioBus';
import { useGameStore } from '@/store/useGameStore';
import {
  finishCardCutscene,
  isGrokCreatureCutscene,
  playCardCutscene,
  subscribeCardCutscene,
  type CardCutsceneRequest,
  type CardCutsceneStatus,
} from '@/vfx/cardCutscenes';
import './card-cutscene.css';

declare global {
  interface Window {
    __testCardCutscene?: (cardId?: string) => Promise<unknown>;
  }
}

interface EmberSpec {
  readonly id: number;
  readonly leftPct: number;
  readonly sizePx: number;
  readonly durationSec: number;
  readonly delaySec: number;
  readonly driftPx: number;
}

const EMBER_SPECS: readonly EmberSpec[] = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  leftPct: 6 + ((i * 7.1 + (i % 3) * 2.4) % 88),
  sizePx: 2.5 + (i % 4) * 1.15,
  durationSec: 2.3 + (i % 5) * 0.48,
  delaySec: (i * 0.27) % 2.4,
  driftPx: (i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 9),
}));

/**
 * Production-grade fullscreen cinematic video cutscene overlay for registered Legendary cards.
 * - Pre-trimmed shot pacing (`trimStartSec` / `trimEndSec` / `playbackRate`) so clips hit peak climax cleanly.
 * - GPU-composited CinemaScope letterbox bars, subtle Ken Burns zoom, film color grade, and floating embers.
 * - Beat-synced climax impact rumble + radial ember flare (respects `reduceShake` & `reduceFlashes`).
 * - Smooth audio volume fade-in/fade-out synced with Master/SFX settings + BGM ducking & smooth recovery.
 * - Ember-bloom cross-fade directly into the 3D arena ETB impact; click or ESC/Space to skip.
 */
export const CardCutsceneOverlay: React.FC = () => {
  const [request, setRequest] = useState<CardCutsceneRequest | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [titleVisible, setTitleVisible] = useState(false);
  const [climaxActive, setClimaxActive] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [progress, setProgress] = useState(0);

  const reduceShake = useGameStore((s) => s.settings.reduceShake);
  const reduceFlashes = useGameStore((s) => s.settings.reduceFlashes);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoReadyRef = useRef(false);
  const climaxFiredRef = useRef(false);
  const settledIdRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const volumeRafRef = useRef<number | null>(null);
  const duckedRef = useRef(false);
  const targetVolumeRef = useRef(1);

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    if (volumeRafRef.current !== null) {
      window.cancelAnimationFrame(volumeRafRef.current);
      volumeRafRef.current = null;
    }
  }, []);

  const rampVideoVolume = useCallback((video: HTMLVideoElement | null, to: number, durationMs: number) => {
    if (!video || video.muted) return;
    if (volumeRafRef.current !== null) {
      window.cancelAnimationFrame(volumeRafRef.current);
      volumeRafRef.current = null;
    }
    const from = Math.max(0, Math.min(1, video.volume));
    const clampedTo = Math.max(0, Math.min(1, to));
    const startedAt = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startedAt) / Math.max(16, durationMs));
      const eased = t * (2 - t);
      try {
        video.volume = Math.max(0, Math.min(1, from + (clampedTo - from) * eased));
      } catch {
        // Ignore volume errors in restricted environments.
      }
      if (t < 1) {
        volumeRafRef.current = window.requestAnimationFrame(tick);
      } else {
        volumeRafRef.current = null;
      }
    };
    volumeRafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const restoreAudioIfNeeded = useCallback(() => {
    if (duckedRef.current) {
      duckedRef.current = false;
      audioBus.restoreBgm(0.5);
    }
  }, []);

  const settle = useCallback(
    (req: CardCutsceneRequest, status: CardCutsceneStatus, immediate = false) => {
      if (settledIdRef.current === req.id) return;
      settledIdRef.current = req.id;

      if (watchdogTimerRef.current !== null) {
        window.clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }

      const video = videoRef.current;

      if (immediate || status === 'fallback') {
        clearTimers();
        if (video) {
          try {
            video.pause();
          } catch {
            // Ignore pause errors during unmount.
          }
        }
        restoreAudioIfNeeded();
        setFadingOut(false);
        finishCardCutscene(req.id, status);
        return;
      }

      // Smooth audio fade-out + visual ember-bloom cross-fade into the 3D arena.
      const fadeMs = Math.max(160, status === 'skipped' ? Math.min(260, req.def.fadeOutMs) : req.def.fadeOutMs);
      setFadingOut(true);
      rampVideoVolume(video, 0, Math.max(140, fadeMs - 40));
      restoreAudioIfNeeded();

      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null;
        if (video) {
          try {
            video.pause();
          } catch {
            // Ignore pause errors on completion.
          }
        }
        finishCardCutscene(req.id, status);
      }, fadeMs);
    },
    [clearTimers, rampVideoVolume, restoreAudioIfNeeded],
  );

  // Subscribe to global cutscene controller.
  useEffect(() => {
    return subscribeCardCutscene((next) => {
      clearTimers();
      setRequest(next);
      videoReadyRef.current = false;
      climaxFiredRef.current = false;
      setVideoReady(false);
      setTitleVisible(false);
      setClimaxActive(false);
      setFadingOut(false);
      setProgress(0);
      if (!next) {
        settledIdRef.current = null;
        restoreAudioIfNeeded();
      }
    });
  }, [clearTimers, restoreAudioIfNeeded]);

  // DEV helper so designers can preview a cutscene directly from console:
  // window.__testCardCutscene('gbr-v2-red-126')
  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    window.__testCardCutscene = (cardId = 'gbr-v2-red-126') =>
      playCardCutscene({ cardId, playerId: 'player', instanceId: 'dev_cutscene_preview' });
    return () => {
      delete window.__testCardCutscene;
    };
  }, []);

  // Configure audio, trim start, playback speed, keyboard skip, and safety watchdog.
  useEffect(() => {
    if (!request) return;
    settledIdRef.current = null;

    const video = videoRef.current;
    const settings = audioBus.getSettings();
    const targetVol = Math.max(0, Math.min(1, settings.sfxVolume));
    targetVolumeRef.current = targetVol;

    if (video) {
      const shouldMute = isGrokCreatureCutscene(request.def.cardId) || settings.muted || targetVol <= 0.001;
      video.muted = shouldMute;
      video.volume = shouldMute ? 0 : 0.02;
      video.playbackRate = request.def.playbackRate ?? 1;
      if (video.readyState >= 1) {
        try {
          video.currentTime = request.def.trimStartSec ?? 0;
        } catch {
          // Will retry on loadedmetadata.
        }
      }

      const startPlayback = async () => {
        try {
          await video.play();
        } catch {
          // If browser blocks unmuted autoplay, retry muted so the visual cutscene still plays.
          try {
            video.muted = true;
            await video.play();
          } catch {
            settle(request, 'fallback', true);
          }
        }
      };
      void startPlayback();
    }

    // Cold/unavailable networks must not hold the summon queue for seconds.
    const startupTimer = isGrokCreatureCutscene(request.def.cardId)
      ? window.setTimeout(() => { if (!videoReadyRef.current) settle(request, 'fallback', true); }, 2200)
      : null;

    // Safety watchdog: if the file hangs or stalls, fall back cleanly so gameplay never freezes.
    watchdogTimerRef.current = window.setTimeout(() => {
      watchdogTimerRef.current = null;
      const played = videoReadyRef.current;
      settle(request, played ? 'completed' : 'fallback', !played);
    }, request.def.maxDurationMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        settle(request, 'skipped');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (startupTimer !== null) window.clearTimeout(startupTimer);
      clearTimers();
    };
  }, [request, clearTimers, settle]);

  // Cleanup BGM ducking if overlay unmounts mid-cutscene.
  useEffect(() => {
    return () => {
      clearTimers();
      restoreAudioIfNeeded();
    };
  }, [clearTimers, restoreAudioIfNeeded]);

  const emberStyles = useMemo(() => {
    const accent = request?.def.accentColor ?? '#ff5a2a';
    return EMBER_SPECS.map((e) => ({
      spec: e,
      style: {
        left: `${e.leftPct}%`,
        bottom: '6vh',
        width: `${e.sizePx}px`,
        height: `${e.sizePx}px`,
        background: `radial-gradient(circle, #fff7ed 0%, ${accent} 65%, transparent 100%)`,
        boxShadow: `0 0 ${e.sizePx * 2.8}px ${accent}`,
        animationDuration: `${e.durationSec}s`,
        animationDelay: `${e.delaySec}s`,
        ['--ember-drift' as string]: `${e.driftPx}px`,
      } as React.CSSProperties,
    }));
  }, [request?.def.accentColor]);

  if (!request) return null;

  const { def, playerId } = request;
  const accent = def.accentColor;
  const isFrostTheme = def.exitTransition === 'frost-bloom';
  const useBloomExit = (def.exitTransition === 'ember-bloom' || isFrostTheme) && !reduceFlashes;
  const peakTint = isFrostTheme ? 'rgba(224,247,255,0.88)' : 'rgba(255,220,150,0.85)';
  const highlightHex = isFrostTheme ? '#bae6fd' : '#fef08a';
  const shimmerClass = isFrostTheme ? 'cutscene-title-shimmer-frost' : 'cutscene-title-shimmer';

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    el.playbackRate = def.playbackRate ?? 1;
    const startSec = def.trimStartSec ?? 0;
    if (startSec > 0 && el.currentTime < startSec) {
      try {
        el.currentTime = startSec;
      } catch {
        // Ignore seek errors on streaming media.
      }
    }
  };

  const handlePlaying = () => {
    if (!videoReadyRef.current) {
      videoReadyRef.current = true;
      setVideoReady(true);
      const video = videoRef.current;
      if (video && !video.muted) {
        rampVideoVolume(video, targetVolumeRef.current, 280);
      }
    }
    if (!duckedRef.current) {
      duckedRef.current = true;
      const holdSec = Math.max(2, Math.ceil(def.maxDurationMs / 1000));
      audioBus.duckBgm(0.16, holdSec, 0.55);
    }
  };

  const handleTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    const rawDuration = el.duration;
    if (!rawDuration || !Number.isFinite(rawDuration) || rawDuration <= 0) return;

    const startSec = def.trimStartSec ?? 0;
    const endSec = def.trimEndSec ? Math.min(def.trimEndSec, rawDuration) : rawDuration;
    const span = Math.max(0.1, endSec - startSec);
    const norm = Math.max(0, Math.min(1, (el.currentTime - startSec) / span));
    setProgress(norm);

    // Trigger title card at exact beat timestamp (or fallback fraction).
    const shouldRevealTitle =
      def.titleRevealSec !== undefined
        ? el.currentTime >= def.titleRevealSec
        : norm >= def.titleRevealAt;
    if (shouldRevealTitle && !titleVisible) {
      setTitleVisible(true);
    }

    // Trigger climax impact rumble + radial heat flash synced to the explosion beat.
    if (def.climaxBeatSec !== undefined && !climaxFiredRef.current && el.currentTime >= def.climaxBeatSec) {
      climaxFiredRef.current = true;
      setClimaxActive(true);
    }

    // Begin smooth ember-bloom exit right before `endSec` so there is zero dead tail.
    const leadOutSec = Math.min(0.45, (def.fadeOutMs / 1000) * 0.72);
    if (el.currentTime >= endSec - leadOutSec && settledIdRef.current !== request.id) {
      settle(request, 'completed');
    }
  };

  const handleEnded = () => {
    settle(request, 'completed');
  };

  const handleError = () => {
    settle(request, 'fallback', true);
  };

  const handleSkipClick = () => {
    settle(request, 'skipped');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${def.titleTh} — ${def.titleEn}`}
      onClick={handleSkipClick}
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-black select-none cursor-pointer transition-opacity"
      style={{
        opacity: fadingOut ? 0 : videoReady ? 1 : 0,
        transitionDuration: `${fadingOut ? def.fadeOutMs : 360}ms`,
        transitionTimingFunction: fadingOut ? 'cubic-bezier(0.4, 0, 0.2, 1)' : 'ease-out',
        pointerEvents: fadingOut ? 'none' : 'auto',
      }}
    >
      {/* Rumble wrapper synced to the climax beat */}
      <div
        className={`relative h-full w-full overflow-hidden ${
          climaxActive && !reduceShake ? 'cutscene-rumble-active' : ''
        }`}
      >
        {/* Fullscreen GPU-composited Video Layer with subtle film grade & Ken Burns breathing */}
        <video
          ref={videoRef}
          src={def.fallbackVideoUrl ? undefined : def.videoUrl}
          playsInline
          preload="auto"
          onLoadedMetadata={handleLoadedMetadata}
          onPlaying={handlePlaying}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded}
          onError={handleError}
          className={`h-full w-full ${isGrokCreatureCutscene(def.cardId) ? 'object-contain' : 'object-cover'} ${videoReady && !isGrokCreatureCutscene(def.cardId) ? 'cutscene-video-motion' : ''}`}
          style={{
            filter: isGrokCreatureCutscene(def.cardId) ? undefined : 'contrast(1.06) saturate(1.12) brightness(1.02)',
          }}
        >
          {def.fallbackVideoUrl && <source src={def.videoUrl} type="video/mp4" />}
          {def.fallbackVideoUrl && <source src={def.fallbackVideoUrl} type="video/webm" onError={handleError} />}
        </video>
      </div>

      {/* Cinematic Vignette + Subtle Warm Edge Rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(0,0,0,0.58) 86%, rgba(0,0,0,0.86) 100%)`,
          boxShadow: `inset 0 0 90px ${accent}24`,
        }}
      />

      {/* Climax Radial Heat/Frost Flash (clamped for reduceFlashes) */}
      {climaxActive && !reduceFlashes && (
        <div
          aria-hidden="true"
          className="cutscene-climax-flash-active pointer-events-none absolute inset-0 mix-blend-screen"
          style={{
            background: `radial-gradient(circle at 52% 58%, ${peakTint} 0%, ${accent}66 38%, transparent 74%)`,
          }}
        />
      )}

      {/* Ember/Frost-Bloom Cross-Fade Layer on Exit into Board Impact */}
      {useBloomExit && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-screen transition-opacity"
          style={{
            opacity: fadingOut ? 0.65 : 0,
            transitionDuration: `${Math.round(def.fadeOutMs * 0.65)}ms`,
            background: `radial-gradient(circle at center, ${peakTint} 0%, ${accent}88 45%, rgba(0,0,0,0) 82%)`,
          }}
        />
      )}

      {/* Subtle Rising Ember Sparks */}
      {videoReady && !isGrokCreatureCutscene(def.cardId) && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {emberStyles.map(({ spec, style }) => (
            <span
              key={spec.id}
              className="cutscene-ember-particle absolute rounded-full"
              style={style}
            />
          ))}
        </div>
      )}

      {/* Top CinemaScope 2.39:1 Letterbox Bar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[9.5vh] min-h-[42px] max-h-[94px] bg-gradient-to-b from-black via-black/95 to-black/75 ${
          videoReady ? 'cutscene-letterbox-top' : '-translate-y-full'
        }`}
        style={{
          borderBottom: `1px solid ${accent}38`,
          boxShadow: `0 6px 28px rgba(0,0,0,0.65)`,
        }}
      />

      {/* Bottom CinemaScope 2.39:1 Letterbox Bar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[15vh] min-h-[78px] max-h-[146px] bg-gradient-to-t from-black via-black/95 to-black/70 ${
          videoReady ? 'cutscene-letterbox-bottom' : 'translate-y-full'
        }`}
        style={{
          borderTop: `1px solid ${accent}38`,
          boxShadow: `0 -10px 36px rgba(0,0,0,0.72)`,
        }}
      />

      {/* Production Legendary Title Card (Bottom-Center, Beat-Synced) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-[3.2vh] flex flex-col items-center px-6 text-center transition-all duration-700 ease-out"
        style={{
          opacity: titleVisible ? 1 : 0,
          transform: titleVisible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 16px, 0) scale(0.96)',
        }}
      >
        <span
          className="mb-1 text-[10px] sm:text-[11px] font-semibold tracking-[0.38em] uppercase"
          style={{
            color: accent,
            textShadow: `0 0 16px ${accent}bb`,
          }}
        >
          {def.subtitle}
          {playerId === 'ai' ? ' · OPPONENT' : ''}
        </span>
        <h2
          className={`text-2xl sm:text-4xl font-bold tracking-wide ${
            titleVisible ? shimmerClass : 'text-amber-50'
          }`}
          style={{
            filter: `drop-shadow(0 3px 16px rgba(0,0,0,0.95)) drop-shadow(0 0 22px ${accent}77)`,
          }}
        >
          {def.titleTh}
        </h2>
        <div
          className={`my-2 h-[2px] w-52 sm:w-72 rounded-full ${
            titleVisible ? 'cutscene-divider-reveal' : 'opacity-0'
          }`}
          style={{
            background: `linear-gradient(90deg, transparent, ${accent}, ${highlightHex}, ${accent}, transparent)`,
            boxShadow: `0 0 14px ${accent}`,
          }}
        />
        <p
          className={`text-[11px] sm:text-xs font-medium tracking-[0.32em] uppercase transition-opacity duration-500 delay-150 ${
            isFrostTheme ? 'text-sky-100/85' : 'text-amber-100/85'
          }`}
          style={{ opacity: titleVisible ? 1 : 0 }}
        >
          {def.titleEn}
        </p>
      </div>

      {/* Ultra-Thin Glowing Progress Line along Bottom Edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/10"
      >
        <div
          className="h-full transition-[width] duration-150 ease-linear"
          style={{
            width: `${Math.round(progress * 100)}%`,
            background: `linear-gradient(90deg, ${accent}99, ${highlightHex})`,
            boxShadow: `0 0 10px ${accent}`,
          }}
        />
      </div>

      {/* Minimal Skip Pill (Top-Right) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkipClick();
        }}
        className="absolute top-3.5 right-5 rounded-full border border-white/15 bg-black/50 px-3.5 py-1.5 text-[11px] font-medium tracking-wider text-white/75 backdrop-blur-md transition hover:border-amber-200/45 hover:bg-black/80 hover:text-white"
      >
        ข้ามคัตซีน · ESC
      </button>
    </div>
  );
};
