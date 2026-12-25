import { afterEach, describe, expect, it } from 'vitest';
import {
  cancelActiveCutscene,
  actualCreatureFormCinematic,
  collectCreatureFormCinematics,
  creatureCinematicIdForEvent,
  ANCIENT_DRAGON_AWAKEN_CUTSCENE,
  clearPlayedCutsceneEvents,
  finishCardCutscene,
  getActiveCardCutscene,
  getCardCutscene,
  grokCreatureCutsceneUrl,
  hasPlayedGrokCreatureInBatch,
  isGrokCreatureCutsceneActive,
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
    expect(grokCreatureCutsceneUrl('gbr-v2-red-126', 'Desktop Chrome', false, false, 1280, 720)).toBe('/vfx/cutscenes/gbr-v2-red-126.mp4');
    expect(grokCreatureCutsceneUrl('gbr-v2-red-126', 'Android')).toBe('/vfx/cutscenes/gbr-v2-red-126-mobile.mp4');
    expect(grokCreatureCutsceneUrl('gbr-v2-red-126', 'Desktop Safari', false, true, 820, 1180)).toBe('/vfx/cutscenes/gbr-v2-red-126-mobile.mp4');
    expect(grokCreatureCutsceneUrl('gbr-v2-red-126', 'Desktop Chrome', true)).toBe('/vfx/cutscenes/gbr-v2-red-126-mobile.mp4');
    expect(grokCreatureCutsceneUrl('gbr-v2-red-126', 'Desktop Chrome', false, true, 1920, 1080)).toBe('/vfx/cutscenes/gbr-v2-red-126.mp4');
  });

  it('notifies arena pause/resume without treating passive observers as a video player', async () => {
    const states: boolean[] = [];
    const unsub = subscribeCutsceneActivity(() => states.push(isGrokCreatureCutsceneActive()));
    try {
      expect(await playCardCutscene({cardId:'gbr-v2-red-126',playerId:'player',instanceId:'m1'})).toEqual({status:'fallback'});
      const overlay = subscribeCardCutscene(() => {});
      try {
        const pending = playCardCutscene({cardId:'gbr-v2-red-126',playerId:'player',instanceId:'m2'});
        expect(isGrokCreatureCutsceneActive()).toBe(true);
        finishCardCutscene(getActiveCardCutscene()!.id,'completed');
        expect(await pending).toEqual({status:'completed'});
        expect(states).toEqual([true,false]);
      } finally { overlay(); }
    } finally { unsub(); }
  });

  it('registers all three active red Grok creatures and keeps independent beats and assets', () => {
    for (const id of ['gbr-v2-red-124','gbr-v2-red-125','gbr-v2-red-126']) {
      const def=getCardCutscene(id)!;
      expect(def.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
      expect(def.climaxBeatSec).toBeGreaterThan(def.titleRevealSec!);
      expect(def.trimEndSec).toBeGreaterThan(def.climaxBeatSec!);
      expect(def.fadeOutMs).toBe(720);
    }
  });

  it('pauses/resumes for Valkarian, Azrath and Xingling', async () => {
    const overlay = subscribeCardCutscene(() => {});
    try {
      for(const id of ['gbr-v2-red-124','gbr-v2-red-125','gbr-v2-blue-151']) {
        const p=playCardCutscene({cardId:id,playerId:'player',instanceId:'m1'});
        expect(isGrokCreatureCutsceneActive()).toBe(true);
        cancelActiveCutscene();
        expect((await p).status).toBe('skipped');
        expect(isGrokCreatureCutsceneActive()).toBe(false);
      }
    } finally { overlay(); }
  });

  it('registers Xingling, Master of Frostwater Swords (gbr-v2-blue-151) with tight frost-bloom choreography', () => {
    const def = getCardCutscene('gbr-v2-blue-151');
    expect(def).not.toBeNull();
    expect(def?.videoUrl).toBe('/vfx/cutscenes/gbr-v2-blue-151.mp4');
    expect(def?.titleTh).toContain('ซิงหลิง');
    expect(def?.titleEn).toBe('XINGLING, MASTER OF FROSTWATER SWORDS');
    expect(def?.trimStartSec).toBe(0);
    expect(def?.trimEndSec).toBeGreaterThan(def?.climaxBeatSec ?? 0);
    expect(def?.climaxBeatSec).toBeGreaterThan(def?.titleRevealSec ?? 0);
    expect(def?.exitTransition).toBe('frost-bloom');
  });

  it('registers all six blue clips with separate desktop/mobile video assets', () => {
    for (const id of ['dec11-blue-035','dec11-blue-038','dec11-blue-042','dec11-blue-065','gbr-v2-blue-151','gbr-v2-blue-154']) {
      const def = getCardCutscene(id)!;
      expect(def.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
      expect(def.exitTransition).toBe('frost-bloom');
      expect(def.climaxBeatSec).toBeGreaterThan(def.titleRevealSec!);
      expect(def.trimEndSec).toBeGreaterThan(def.climaxBeatSec!);
    }
  });
  it('shares only repeated registered creature cinematics within the same event batch', () => {
    const seen = new Set<string>();
    expect(hasPlayedGrokCreatureInBatch('gbr-v2-blue-154',seen)).toBe(false);
    seen.add('gbr-v2-blue-154');
    expect(hasPlayedGrokCreatureInBatch('gbr-v2-blue-154',seen)).toBe(true);
    expect(hasPlayedGrokCreatureInBatch('gbr-v2-blue-151',seen)).toBe(false);
    expect(hasPlayedGrokCreatureInBatch('gbr-v2-blue-154',new Set())).toBe(false);
    expect(hasPlayedGrokCreatureInBatch('unregistered',new Set(['unregistered']))).toBe(false);
  });
  it('registers four gray summons and the separate awakening clip at both device tiers', () => {
    for (const id of ['dec12-gray-026','dec12-gray-031','dec12-gray-058','dec13-time-007',ANCIENT_DRAGON_AWAKEN_CUTSCENE]) {
      const def = getCardCutscene(id)!;
      expect(def.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
      expect(def.exitTransition).toBe('fade');
      expect(def.climaxBeatSec).toBeGreaterThan(def.titleRevealSec!);
    }
  });
  it('uses the sleeping summon only on entry and the awakening clip only on the authoritative success event', () => {
    expect(creatureCinematicIdForEvent({type:'MINION_SUMMONED',cardId:'dec13-time-007'})).toBe('dec13-time-007');
    expect(creatureCinematicIdForEvent({type:'TIME_DRAGON_AWAKENED'})).toBe(ANCIENT_DRAGON_AWAKEN_CUTSCENE);
    expect(creatureCinematicIdForEvent({type:'ABILITY_ACTIVATED',cardId:'dec13-time-007'})).toBeUndefined();
    expect(creatureCinematicIdForEvent({type:'STATUS_REMOVED',cardId:'dec13-time-007'})).toBeUndefined();
    expect(getCardCutscene(ANCIENT_DRAGON_AWAKEN_CUTSCENE)?.subtitle).toBe('AWAKENING');
  });
  it('registers five Green cinematics at both media tiers', () => {
    for(const id of ['glo-grn-014','dec11-grn-king-hedgehog','dec13-green-001','dec13-green-015','dec13-green-016']) {
      expect(getCardCutscene(id)?.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
    }
  });
  it('uses the actual queen form only for a matching same-instance authoritative transformation', () => {
    const day={instanceId:'q',cardId:'dec13-green-015',ownerId:'player'} as const;
    const night={...day,cardId:'dec13-green-016'} as const;
    expect(actualCreatureFormCinematic(day.cardId,night.cardId)).toBe(night.cardId);
    expect(actualCreatureFormCinematic(night.cardId,day.cardId)).toBe(day.cardId);
    expect(actualCreatureFormCinematic(day.cardId,'glo-grn-014')).toBeUndefined();
    expect(collectCreatureFormCinematics([day],[night])).toEqual([night]);
    expect(collectCreatureFormCinematics([day],[day])).toEqual([]);
    expect(collectCreatureFormCinematics([day],[{...night,instanceId:'other'}])).toEqual([]);
    expect(collectCreatureFormCinematics([], [night])).toEqual([]);
  });
  it('registers all eleven White summons including generated Legendary menu creatures', () => {
    for(const id of ["core-white-v2-146", "core-white-v2-152", "dec11-white-044", "dec11-white-051", "dec11-white-053", "dec11-white-055", "dec13-eden-025", "dec13-eden-026", "dec13-eden-027", "dec13-eden-028", "dec13-eden-031"]) {
      expect(getCardCutscene(id)?.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
      expect(getCardCutscene(id)?.exitTransition).toBe('fade');
    }
  });
  it('registers all nine Black Legendary summons at both quality tiers', () => {
    for(const id of ["black-v2-158", "manor-v2-005", "dec12-black-033", "dec12-black-086", "dec12-black-035", "dec12-black-031", "dec13-purple-001", "dec13-purple-002", "dec13-purple-018"]) {
      expect(getCardCutscene(id)?.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
    }
  });
  it('maps genuine day/night Valerian and Evangeline changes in both directions', () => {
    for(const [night,day] of [['dec12-black-086','manor-v2-005'],['dec13-purple-001','dec13-purple-002']]) {
      expect(actualCreatureFormCinematic(night,day)).toBe(day);
      expect(actualCreatureFormCinematic(day,night)).toBe(night);
      expect(collectCreatureFormCinematics([{instanceId:'royal',cardId:night,ownerId:'player'}],[{instanceId:'royal',cardId:day,ownerId:'player'}]).map(c=>c.cardId)).toEqual([day]);
    }
  });
  it('registers all seven Yellow Legendary summons at both quality tiers', () => {
    for(const id of ["glo-yel-014", "glo-yel-015", "glo-yel-023", "dec13-midas-001", "dec13-midas-036", "dec13-midas-039", "dec13-midas-046"]) {
      expect(getCardCutscene(id)?.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
    }
  });
  it('registers all six Multi-color and two Colorless Legendary summons', () => {
    for(const id of ["million-year-token-amargasaurus", "million-year-001", "million-year-002", "million-year-token-mosasaurus", "million-year-token-baryonyx", "million-year-token-megaraptor", "ex-neutral-033", "ex-neutral-034"]) {
      expect(getCardCutscene(id)?.videoUrl).toBe('/vfx/cutscenes/'+id+'.mp4');
      expect(grokCreatureCutsceneUrl(id,'Android')).toBe('/vfx/cutscenes/'+id+'-mobile.mp4');
    }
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
