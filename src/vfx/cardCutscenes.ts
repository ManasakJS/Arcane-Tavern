import type { PlayerId } from '@/engine';
import type { VfxPreset } from './types';

export type CutsceneExitTransition = 'ember-bloom' | 'frost-bloom' | 'fade';

export interface CardCutsceneDef {
  readonly cardId: string;
  /** Primary video asset path under `public/` (e.g. `/vfx/cutscenes/gbr-v2-red-126.mp4`). */
  readonly videoUrl: string;
  /** Optional secondary format fallback (e.g. `.webm`). */
  readonly fallbackVideoUrl?: string;
  readonly titleTh: string;
  readonly titleEn: string;
  readonly subtitle: string;
  /** Hex accent color for ember/aura glow & title underline. */
  readonly accentColor: string;
  /** Normalized playback fraction (0..1) fallback when `titleRevealSec` is not set. */
  readonly titleRevealAt: number;
  /** Exact timestamp (seconds) to reveal the cinematic title card (overrides `titleRevealAt`). */
  readonly titleRevealSec?: number;
  /** Optional start trim in seconds to skip static opening frames. */
  readonly trimStartSec?: number;
  /** Optional end trim in seconds to exit right after the climax beat into board ETB impact. */
  readonly trimEndSec?: number;
  /** Optional subtle playback speed multiplier (e.g. 1.06 for tighter TCG pacing). */
  readonly playbackRate?: number;
  /** Optional climax timestamp (seconds) that triggers impact rumble + radial flash. */
  readonly climaxBeatSec?: number;
  /** Exit transition style into the 3D arena. */
  readonly exitTransition: CutsceneExitTransition;
  /** Hard safety watchdog timeout (ms) so a stalled media load can never freeze gameplay. */
  readonly maxDurationMs: number;
  /** Cross-fade duration (ms) when transitioning back to the 3D arena for ETB impact. */
  readonly fadeOutMs: number;
}

export interface CardCutsceneRequest {
  readonly id: number;
  readonly def: CardCutsceneDef;
  readonly playerId: PlayerId;
  readonly instanceId: string;
}

export type CardCutsceneStatus = 'completed' | 'skipped' | 'fallback';

export interface CardCutsceneResult {
  readonly status: CardCutsceneStatus;
}

/**
 * Central registry of Legendary video cutscenes.
 * Drop a video file into `public/vfx/cutscenes/<cardId>.mp4` and register it here.
 * If the video file is missing or fails to load, gameplay automatically falls back to the 2D intro.
 */
const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export function resolvePublicVfxUrl(relativePath: string): string {
  return `${PUBLIC_BASE}${relativePath.replace(/^\/+/, '')}`;
}

export const CARD_CUTSCENES: Readonly<Record<string, CardCutsceneDef>> = {
  'gbr-v2-red-126': {
    cardId: 'gbr-v2-red-126',
    videoUrl: resolvePublicVfxUrl('vfx/cutscenes/gbr-v2-red-126.mp4'),
    titleTh: 'กอร์วาธ ผู้ทำลายล้างโลก',
    titleEn: 'GORVATH, WORLD DESTROYER',
    subtitle: 'LEGENDARY CREATURE',
    accentColor: '#ff5a2a',
    titleRevealAt: 0.52,
    // Choreographed to the actual shot beats of gbr-v2-red-126.mp4:
    // 0.25s storm reveal -> 2.0s swoop -> 3.5s title sweep into fire breath -> 5.85s boulder explosion -> 7.15s ember-bloom exit
    trimStartSec: 0.25,
    trimEndSec: 7.15,
    playbackRate: 1.05,
    titleRevealSec: 3.45,
    climaxBeatSec: 5.85,
    exitTransition: 'ember-bloom',
    maxDurationMs: 14000,
    fadeOutMs: 520,
  },
  'gbr-v2-blue-151': {
    cardId: 'gbr-v2-blue-151',
    videoUrl: resolvePublicVfxUrl('vfx/cutscenes/gbr-v2-blue-151.mp4'),
    titleTh: 'ซิงหลิง มหาจอมยุทธ์หญิงผู้ใช้ดาบเหมันต์วารี',
    titleEn: 'XINGLING, MASTER OF FROSTWATER SWORDS',
    subtitle: 'LEGENDARY CREATURE',
    accentColor: '#38bdf8',
    titleRevealAt: 0.55,
    // Tight ~4.8s wuxia choreography on gbr-v2-blue-151.mp4:
    // 1.8s icy crescent sweep -> 3.0-4.8s water ribbon dance & leap -> 4.95s title sweep -> 6.0s sword slam ice-spike shockwave -> 7.55s frost-bloom exit
    trimStartSec: 1.8,
    trimEndSec: 7.55,
    playbackRate: 1.18,
    titleRevealSec: 4.95,
    climaxBeatSec: 6.0,
    exitTransition: 'frost-bloom',
    maxDurationMs: 12000,
    fadeOutMs: 480,
  },
};

export function getCardCutscene(cardId: string): CardCutsceneDef | null {
  return CARD_CUTSCENES[cardId] ?? null;
}

export interface CutscenePolicyOptions {
  readonly vfxPreset?: VfxPreset;
  readonly reducedMotion?: boolean;
  readonly instantMode?: boolean;
  readonly documentHidden?: boolean;
}

export function shouldPlayCardCutscene(cardId: string, opts: CutscenePolicyOptions = {}): boolean {
  if (!getCardCutscene(cardId)) return false;
  if (opts.instantMode) return false;
  if (opts.vfxPreset === 'minimal') return false;
  if (opts.reducedMotion) return false;
  if (opts.documentHidden) return false;
  return true;
}

// Preload cache so registered cutscenes buffer ahead of time (e.g. when drawn into hand)
// and start on frame 1 with zero network stutter.
const warmedVideos = new Map<string, HTMLVideoElement>();

export function warmCardCutscene(cardId: string): void {
  if (typeof document === 'undefined') return;
  const def = getCardCutscene(cardId);
  if (!def || warmedVideos.has(def.cardId)) return;
  try {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = def.videoUrl;
    video.load();
    warmedVideos.set(def.cardId, video);
  } catch {
    // Preloading is strictly best-effort.
  }
}

type CutsceneListener = (active: CardCutsceneRequest | null) => void;

let nextCutsceneSeq = 1;
let activeRequest: CardCutsceneRequest | null = null;
let activeResolver: ((result: CardCutsceneResult) => void) | null = null;
const listeners = new Set<CutsceneListener>();

// Bounded set of MINION_SUMMONED event IDs whose video cutscene actually played,
// so VfxCanvas suppresses its overlapping 2D legendary intro (while still running on fallback).
const playedEventIds = new Set<string>();
const MAX_PLAYED_EVENT_IDS = 64;

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener(activeRequest);
    } catch {
      // UI listener errors must never block event queue resolution.
    }
  }
}

export function subscribeCardCutscene(listener: CutsceneListener): () => void {
  listeners.add(listener);
  listener(activeRequest);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveCardCutscene(): CardCutsceneRequest | null {
  return activeRequest;
}

/**
 * Triggers a registered card video cutscene and resolves once it completes, is skipped,
 * or falls back (missing file / error / no overlay mounted).
 */
export function playCardCutscene(params: {
  cardId: string;
  playerId: PlayerId;
  instanceId: string;
}): Promise<CardCutsceneResult> {
  const def = getCardCutscene(params.cardId);
  if (!def || listeners.size === 0) {
    return Promise.resolve({ status: 'fallback' });
  }

  // Resolve any superseded cutscene cleanly before starting the next one.
  if (activeResolver) {
    const prevResolve = activeResolver;
    activeResolver = null;
    activeRequest = null;
    prevResolve({ status: 'skipped' });
  }

  return new Promise<CardCutsceneResult>((resolve) => {
    const request: CardCutsceneRequest = {
      id: nextCutsceneSeq++,
      def,
      playerId: params.playerId,
      instanceId: params.instanceId,
    };
    activeRequest = request;
    activeResolver = resolve;
    notifyListeners();
  });
}

export function finishCardCutscene(requestId: number, status: CardCutsceneStatus): void {
  if (!activeRequest || activeRequest.id !== requestId) return;
  const resolve = activeResolver;
  activeRequest = null;
  activeResolver = null;
  notifyListeners();
  resolve?.({ status });
}

export function cancelActiveCutscene(): void {
  if (!activeRequest) return;
  const resolve = activeResolver;
  activeRequest = null;
  activeResolver = null;
  notifyListeners();
  resolve?.({ status: 'skipped' });
}

export function markCutscenePlayedForEvent(eventId: string): void {
  if (playedEventIds.size >= MAX_PLAYED_EVENT_IDS) {
    const oldest = playedEventIds.values().next().value;
    if (oldest !== undefined) playedEventIds.delete(oldest);
  }
  playedEventIds.add(eventId);
}

export function wasCutscenePlayedForEvent(eventId: string): boolean {
  return playedEventIds.has(eventId);
}

export function clearPlayedCutsceneEvents(): void {
  playedEventIds.clear();
}
