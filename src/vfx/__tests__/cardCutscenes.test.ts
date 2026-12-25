import { afterEach, describe, expect, it } from 'vitest';
import {
  cancelActiveCutscene,
  clearPlayedCutsceneEvents,
  finishCardCutscene,
  getActiveCardCutscene,
  getCardCutscene,
  gorvathCutsceneUrl,
  isGorvathCutsceneActive,
  subscribeCutsceneActivity,
  markCutscenePlayedForEvent,
  playCardCutscene,
  shouldPlayCardCutscene,
  subscribeCardCutscene,
  wasCutscenePlayedForEvent,
  type CardCutsceneRequest,
} from '../cardCutscenes';

describe('cardCutscenes registry & controller', () => {
  afterEach(() => {
    cancelActiveCutscene();
    clearPlayedCutsceneEvents();
  });

  it('registers Gorvath, World Destroyer (gbr-v2-red-126) with expected cutscene metadata', () => {
    const def = getCardCutscene('gbr-v2-red-126');
    expect(def).not.toBeNull();
    expect(def?.videoUrl).toBe('/vfx/cutscenes/gbr-v2-red-126.mp4');
    expect(def?.titleTh).toContain('กอร์วาธ');
    expect(def?.titleEn).toBe('GORVATH, WORLD DESTROYER');
    expect(def?.titleRevealAt).toBeGreaterThan(0);
    expect(def?.titleRevealAt).toBeLessThan(1);
    expect(def?.trimStartSec).toBeGreaterThanOrEqual(0);
    expect(def?.trimEndSec).toBeGreaterThan(def?.climaxBeatSec ?? 0);
    expect(def?.climaxBeatSec).toBeGreaterThan(def?.titleRevealSec ?? 0);
    expect(def?.exitTransition).toBe('ember-bloom');
  });

  it('selects the 360p asset only on touch/mobile devices', () => {
    expect(gorvathCutsceneUrl('Desktop Chrome', false, false, 1280, 720)).toBe('/vfx/cutscenes/gbr-v2-red-126.mp4');
    expect(gorvathCutsceneUrl('Android')).toBe('/vfx/cutscenes/gbr-v2-red-126-mobile.mp4');
    expect(gorvathCutsceneUrl('Desktop Safari', false, true, 820, 1180)).toBe('/vfx/cutscenes/gbr-v2-red-126-mobile.mp4');
    expect(gorvathCutsceneUrl('Desktop Chrome', true)).toBe('/vfx/cutscenes/gbr-v2-red-126-mobile.mp4');
    expect(gorvathCutsceneUrl('Desktop Chrome', false, true, 1920, 1080)).toBe('/vfx/cutscenes/gbr-v2-red-126.mp4');
  });

  it('notifies arena pause/resume without treating passive observers as a video player', async () => {
    const states: boolean[] = [];
    const unsub = subscribeCutsceneActivity(() => states.push(isGorvathCutsceneActive()));
    try {
      expect(await playCardCutscene({cardId:'gbr-v2-red-126',playerId:'player',instanceId:'m1'})).toEqual({status:'fallback'});
      const overlay = subscribeCardCutscene(() => {});
      try {
        const pending = playCardCutscene({cardId:'gbr-v2-red-126',playerId:'player',instanceId:'m2'});
        expect(isGorvathCutsceneActive()).toBe(true);
        finishCardCutscene(getActiveCardCutscene()!.id,'completed');
        expect(await pending).toEqual({status:'completed'});
        expect(states).toEqual([true,false]);
      } finally { overlay(); }
    } finally { unsub(); }
  });

  it('registers Xingling, Master of Frostwater Swords (gbr-v2-blue-151) with tight frost-bloom choreography', () => {
    const def = getCardCutscene('gbr-v2-blue-151');
    expect(def).not.toBeNull();
    expect(def?.videoUrl).toBe('/vfx/cutscenes/gbr-v2-blue-151.mp4');
    expect(def?.titleTh).toContain('ซิงหลิง');
    expect(def?.titleEn).toBe('XINGLING, MASTER OF FROSTWATER SWORDS');
    expect(def?.trimStartSec).toBeGreaterThan(0);
    expect(def?.trimEndSec).toBeGreaterThan(def?.climaxBeatSec ?? 0);
    expect(def?.climaxBeatSec).toBeGreaterThan(def?.titleRevealSec ?? 0);
    expect(def?.exitTransition).toBe('frost-bloom');
  });

  it('enforces VFX preset, reduced-motion, instant-mode, and hidden-tab policies', () => {
    expect(shouldPlayCardCutscene('gbr-v2-red-126', { vfxPreset: 'balanced' })).toBe(true);
    expect(shouldPlayCardCutscene('gbr-v2-red-126', { vfxPreset: 'cinematic' })).toBe(true);
    expect(shouldPlayCardCutscene('gbr-v2-red-126', { vfxPreset: 'minimal' })).toBe(false);
    expect(shouldPlayCardCutscene('gbr-v2-red-126', { reducedMotion: true })).toBe(false);
    expect(shouldPlayCardCutscene('gbr-v2-red-126', { instantMode: true })).toBe(false);
    expect(shouldPlayCardCutscene('gbr-v2-red-126', { documentHidden: true })).toBe(false);
    expect(shouldPlayCardCutscene('unknown-card-id', { vfxPreset: 'cinematic' })).toBe(false);
  });

  it('falls back immediately when no overlay subscriber is mounted (headless / tests)', async () => {
    const res = await playCardCutscene({
      cardId: 'gbr-v2-red-126',
      playerId: 'player',
      instanceId: 'm_1',
    });
    expect(res.status).toBe('fallback');
    expect(getActiveCardCutscene()).toBeNull();
  });

  it('broadcasts active request to mounted overlay and resolves on completion or skip', async () => {
    const observed: Array<CardCutsceneRequest | null> = [];
    const unsubscribe = subscribeCardCutscene((req) => observed.push(req));

    try {
      const pending = playCardCutscene({
        cardId: 'gbr-v2-red-126',
        playerId: 'ai',
        instanceId: 'm_gorvath',
      });

      const active = getActiveCardCutscene();
      expect(active).not.toBeNull();
      expect(active?.def.cardId).toBe('gbr-v2-red-126');
      expect(active?.playerId).toBe('ai');

      finishCardCutscene(active!.id, 'completed');
      const result = await pending;
      expect(result.status).toBe('completed');
      expect(getActiveCardCutscene()).toBeNull();
      expect(observed[observed.length - 1]).toBeNull();

      // Verify skip/cancel resolution
      const pendingSkip = playCardCutscene({
        cardId: 'gbr-v2-red-126',
        playerId: 'player',
        instanceId: 'm_gorvath_2',
      });
      cancelActiveCutscene();
      expect((await pendingSkip).status).toBe('skipped');
    } finally {
      unsubscribe();
    }
  });

  it('tracks played event IDs so VfxCanvas suppresses overlapping 2D legendary intro', () => {
    expect(wasCutscenePlayedForEvent('ev_1')).toBe(false);
    markCutscenePlayedForEvent('ev_1');
    expect(wasCutscenePlayedForEvent('ev_1')).toBe(true);
    clearPlayedCutsceneEvents();
    expect(wasCutscenePlayedForEvent('ev_1')).toBe(false);
  });
});
