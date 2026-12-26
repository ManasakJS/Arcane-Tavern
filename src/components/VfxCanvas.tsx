import {prepareRedLite} from '@/vfx/redLite';
import {grokResultLines} from '@/vfx/grokResult';
import {drawGrayResult,grayResultDuration} from '@/vfx/grayResultSummary';
import {clearGrokMotionCache,drawGrokPrimary,warmGrokMotion,GROK_CUE_ASSETS as grokCueAsset} from '@/vfx/grokMotion';
import {markVfxReady,registerVfxMemoryReleaser} from '@/components/arena3d/arenaBootPerf';
import {warmMillionYear} from '@/vfx/millionYearVfx';
import {warmGrayV2Cinematic} from '@/vfx/grayV2Cinematic';
import {ARMORY_ID,FRIED_RICE_ID,warmColorless} from '@/vfx/colorlessLegendary';
import{MONUMENT_ID,warmMonument}from '@/vfx/heroicMonument';
import {MIDAS_CASTLE_ID,warmMidasCastle} from '@/vfx/midasCastle';
import {EXCALIBUR_ID,warmExcalibur} from '@/vfx/excalibur';
import {ROYAL_MOBILIZATION_ID,warmMobilize} from '@/vfx/royalMobilization';
import {IMPERIAL_COMMAND_ID,warmImperial} from '@/vfx/imperialCommand';
import {UNCLOTHED_KING_ID,warmUnclothedKing} from '@/vfx/unclothedKing';
import {NO_RETREAT_ID,warmNoRetreat} from '@/vfx/noRetreat';
import {warmBloodContract} from '@/vfx/bloodContract';
import {RESTLESS_DEAD_ID,warmRestlessDead} from '@/vfx/restlessDead';
import {BLOOD_ARMY_ID,warmBloodArmy} from '@/vfx/bloodArmy';
import {SKELETON_SWORD_ID,warmSkeletonSword} from '@/vfx/skeletonSword';
import {VAMPIRE_MANOR_ID,warmVampireManor} from '@/vfx/vampireManor';
import {NECROPOLIS_ID,warmNecropolis} from '@/vfx/forgottenNecropolis';
import {SKELETON_ARMY_ID,warmSkeletonArmy} from '@/vfx/skeletonArmy';
import {MADNESS_ID,warmMadness} from '@/vfx/madnessInfusion';
import {GARDEN_ID,warmEdenGarden} from '@/vfx/edenGarden';
import {TOFU_FAREWELL_ID,warmTofuFarewell} from '@/vfx/tofuFarewell';
import {EDEN_EDICT_ID,warmEdenEdict} from '@/vfx/edenEdict';
import {CATHEDRAL_JUDGMENT_ID,warmCathedralJudgment} from '@/vfx/cathedralJudgment';
import {WILD_WRATH_ID,warmWildWrath} from '@/vfx/wildWrath';
import {FOREST_WRATH_ID,warmForestWrath} from '@/vfx/forestWrath';
import { drawHeroicKnightOath, HEROIC_KNIGHT_DURATION, HEROIC_KNIGHT_ID, knightOathLayout } from '@/vfx/heroicKnightOath';
import {drawRoyal,type RoyalFx} from './skeletonKingFx';
import {TIME_DRAGON} from './grayTimeIds';
import {drawStar,STARS_ID,type Star} from '@/vfx/sevenFallingStars';
import {EMBER_CREATURE_CINEMATICS,EMBER_SUNFORGE_ID,EMBER_ECLIPSE_ID,EMBER_OTHER_AOE_IDS} from '@/vfx/emberVfxIds';
import {EDEN_CREATURE_IDS,EDEN_SPELL_IDS,EDEN_GARDEN_ID,EDEN_WARNING_ID,drawEdenLegendary,edenLegendaryCardClip,edenLegendaryDuration,warmEdenLegendary} from '@/vfx/edenLegendaryNative';
import {drawFrostLegendary,drawFrostAcademyPortrait,frostLegendaryCardClip,frostLegendaryDuration,warmFrostLegendary,QINGLING_ID,FROST_ACADEMY_ID,type FrostLegendaryClip} from '@/vfx/frostLegendaryNative';
import { drawGreenLegendary, greenLegendaryArrival, greenLegendaryCardClip, greenLegendaryDuration, greenLegendaryShift, warmGreenLegendary, type GreenLegendaryClip } from '@/vfx/greenLegendaryNative';
import { drawHydraQueenShift, hydraQueenShiftDuration, hydraQueenShifts, warmHydraQueenShift } from '@/vfx/greenHydraShift';
import { hasBakedSpellIntro, warmLegendaryIntro, drawLegendaryIntro, MIDAS_NATIVE_PROP_IDS } from '@/vfx/legendaryRefresh';
import { ICE_STORM_ID } from '@/vfx/authoredBattleSpells';
import {armoryFxFor, prepareArmorySpell} from '@/vfx/armorySpellFx';
import {newParticleBudget, prepareSpellParticles} from '@/vfx/spellParticles';
import { prepareNamedSpell, usesNamedSpell } from '@/vfx/namedSpellFx';
import { warmLegendaryMeteor } from '@/vfx/legendaryMeteor';
import { LEDGER_ID, isLedgerMobileDevice, prefersLedgerHD, warmSevenCities } from '@/vfx/sevenCities';
import { TIME_DUEL_ID,warmTimeDuel } from '@/vfx/timeDuel';
import { COSMIC_RESET_ID, warmCosmicReset } from '@/vfx/cosmicReset';
import { TIME_CHAOS_ID, warmTimeChaos } from '@/vfx/timeChaos';
import { TIME_FIELD_ID, warmTimeField } from '@/vfx/timeField';
import { FOREST_RECLAIM_ID, warmForestReclaim } from '@/vfx/forestReclaim';
import { PRIMEVAL_FOREST_ID, warmPrimevalForest } from '@/vfx/primevalForest';
import { SIN_JUDGE_ID, warmSinJudge } from '@/vfx/sinJudge';
import { ARCANE_CODEX_ID, warmArcaneCodex } from '@/vfx/arcaneCodex';
import { ARCANE_SPHERE_ID, warmArcaneSphere } from '@/vfx/arcaneSphere';
import { HYDRA_ONSLAUGHT_ID, warmHydraOnslaught } from '@/vfx/hydraOnslaught';
import { HYDRA_FEAST_ID, warmHydraFeast } from '@/vfx/hydraFeast';
import { drawEvangelineChamber, drawEvangelineShift, EVANGELINE_CHAMBER, EVANGELINE_FIELD_MS,
  EVANGELINE_HUMAN, EVANGELINE_VAMPIRE, evangelineShiftDuration, evangelineShifts, preparePurpleManorFx,
  PURPLE_BLACK_HOLE, ROTTEN_BLOOD_QUEEN } from '@/vfx/purpleManorCinematics';
import { warmPurpleBlackHole } from '@/vfx/purpleBlackHole';
import { drawPurpleNative, purpleNativeDuration, warmPurpleNative, type PurpleNativeKey } from '@/vfx/purpleManorNative';
import { DOOM_SPELL_ID, warmDoomBlackHole } from '@/vfx/doomBlackHole';
import { warmGrayTimeSpell } from '@/vfx/grayTimeSpellFx';
import { effekseerLayerFor, prepareEffekseerLayer } from '@/vfx/effekseerSprites';
import { useEffect, useRef } from 'react';
import { useGameStore } from '@/store/useGameStore';
import {
  clearStatBadges,
  getGuardAnchor,
  invalidateVfxRectCache,
  ParticleEngine,
  vfxBus,
  vfxClock,
} from '@/vfx';
import type { FxQuality, VfxPreset } from '@/vfx';
import { readViewportMode } from '@/hooks/useViewportMode';
import { drawGuardCrests, type GuardCrest } from './GuardCrestFx';
import {
  ENABLE_3D_COMBAT_EMBLEMS,
  ENABLE_LEGACY_3D_COMBAT_VFX,
} from './arena3d/arenaVfxFlags';
import { getSlotCenter, getTargetCenter } from '@/vfx/domCoords';
import {
  drawGreenShiftEcho, drawLegendarySummon, getLegendarySummon, legendaryParticles,
  LEGENDARY_SUMMON_DURATION, prepareLegendaryImage, getLegendarySummonArtwork, type LegendarySummon,
} from '@/vfx/legendarySummon';
import { ANCIENT_DRAGON_AWAKEN_CUTSCENE, clearWarmedCutscenes, isGrokCreatureCutscene, warmCardCutscene, wasCutscenePlayedForEvent } from '@/vfx/cardCutscenes';
import type { PlayerId } from '@/engine/types';
import { warmGreenSpell } from '@/vfx/greenSpellFx';
import {hasGrayResultOutro} from '@/vfx/grayResultSummary';
import { drawSpellMotion, prepareSpellAtlas, spellMotionLifetime } from '@/vfx/spellMotion';
import {HEDGEHOG_HAVEN_ID,warmHedgehogHaven} from '@/vfx/hedgehogHaven';
import {ANCIENT_GROVE_ID,warmAncientGrove} from '@/vfx/ancientGrove';
import {ANIMAL_BARROW_ID,warmAnimalBarrow} from '@/vfx/animalBarrow';
import {WILD_GATHERING_ID,warmWildGathering} from '@/vfx/wildGathering';
import {NATURAL_SELECTION_ID,warmNaturalSelection} from '@/vfx/naturalSelection';
import {FROSTWATER_ID,warmFrostwaterSwords} from '@/vfx/frostwaterSwords';
import {HELL_SUN_ID,warmHellSun} from '@/vfx/hellSun';
import {INFERNAL_PILLARS_ID,warmInfernalPillar} from '@/vfx/infernalPillars';
import {SOLAR_WALL_ID,warmSolarWall} from '@/vfx/solarWall';
import {FATE_SUN_ID,warmFateCoinArt} from '@/vfx/fateOfSun';
import type { SpellCue } from '@/vfx/spellShowcase';
import {allowLegendaryAnimation,allowLegendaryEvent,isGeneratedLegendaryCreature} from '@/vfx/legendaryAnimationPolicy';
import type { Point } from '@/vfx/types';
import { drawEresaShift, eresaShiftDuration, eresaShifts, prepareEresaShift, type EresaShift } from '@/vfx/eresaShift';
import { ERESA_DAY, ERESA_NIGHT } from '@/engine/glojoConfirmed';


type SummonFx = {
  instanceId: string; side: PlayerId; slot: number; queuedAt: number;
  summon: LegendarySummon; image?: HTMLImageElement; manorScene?:PurpleNativeKey; greenScene?:GreenLegendaryClip; frostScene?:FrostLegendaryClip; edenScene?:string; knightOath?:boolean;
  particles: ReturnType<typeof legendaryParticles>; startedAt?: number; at?: Point;
  repeatFast?: boolean;
};

registerVfxMemoryReleaser(() => {
  clearGrokMotionCache();
  clearWarmedCutscenes();
});


export function VfxCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const fxQuality = useGameStore((s) => s.settings.fxQuality) ?? 'high';
  const vfxPreset = useGameStore((s) => s.settings.vfxPreset) ?? 'balanced';
  const reduceFlashes = useGameStore((s) => s.settings.reduceFlashes) ?? false;
  const reduceShake = useGameStore((s) => s.settings.reduceShake) ?? false;
  const qualityRef = useRef<FxQuality>(fxQuality);
  const presetRef = useRef<VfxPreset>(vfxPreset);

  useEffect(() => {
    qualityRef.current = fxQuality;
    presetRef.current = vfxPreset;
    vfxClock.setPreferences({ preset: vfxPreset, reduceFlashes, reduceShake });
    engineRef.current?.setQuality(fxQuality);
    const compact = readViewportMode().isMobile;
    const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const desktop3dActive = fxQuality === 'high' && !compact && !reduced && vfxPreset !== 'minimal';
    engineRef.current?.setPolished3dStatus(desktop3dActive);
    engineRef.current?.setHybrid3d(ENABLE_LEGACY_3D_COMBAT_VFX && desktop3dActive);
    wakeRef.current?.();
  }, [fxQuality, vfxPreset, reduceFlashes, reduceShake]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = (() => {
      try {
        return canvas.getContext('2d');
      } catch {
        return null;
      }
    })();
    if (!ctx) return;

    const engine = new ParticleEngine();
    engine.setQuality(qualityRef.current);
    engineRef.current = engine;
    markVfxReady();

    // Defer base combat sprite atlases slightly so lazy VFX mount never spikes a frame
    const preloadArtworkTimer = setTimeout(() => {
      if (!document.hidden) engine.preloadColorArtwork();
    }, 200);

    let viewportW = canvas.clientWidth || window.innerWidth;
    let viewportH = canvas.clientHeight || window.innerHeight;

    const updateViewport = () => {
      invalidateVfxRectCache();
      const compact = readViewportMode().isMobile;
      engine.setCompactCombat(compact);
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      const desktop3dActive =
        qualityRef.current === 'high' &&
        !compact &&
        !reduced &&
        presetRef.current !== 'minimal';
      engine.setPolished3dStatus(desktop3dActive);
      engine.setHybrid3d(ENABLE_LEGACY_3D_COMBAT_VFX && desktop3dActive);
      const dpr = Math.min(window.devicePixelRatio || 1, compact ? 1 : 2);
      viewportW = canvas.clientWidth || window.innerWidth;
      viewportH = canvas.clientHeight || window.innerHeight;
      const targetW = Math.floor(viewportW * dpr);
      const targetH = Math.floor(viewportH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.setViewport(viewportW, viewportH);
      wakeRef.current?.();
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateViewport();
      });
      resizeObserver.observe(document.documentElement);
      resizeObserver.observe(canvas);
    }

    const spellFx: Array<{ cue: SpellCue; start: number; outro:ReturnType<typeof grokResultLines>; summaryOnly?:boolean }> = [];
    const stars:Star[]=[];
    const rites:RoyalFx[]=[];
    const midasProps: Array<{id:string;side:'player'|'ai';start:number;ritual?:boolean;portrait?:HTMLImageElement;edenClip?:string;at?:Point;resolvedAt?:Point}> = [];
    const ritualSince:Partial<Record<PlayerId,number>>={};
    const ritualMarks:Array<{side:PlayerId;target:import('@/engine/types').TargetRef;slot?:number;start:number;at?:Point;source?:Point|null}> = [];
    const seenChamberEvents=new Set<string>();
    // R7: Track legendary cardIds already summoned in the current match so repeat summons play 50% faster
    const seenLegendaryCardIds = new Set<string>();
    let trackedMatchId: string | undefined;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const narrativeFxMobile = () => isLedgerMobileDevice(navigator.userAgent,
      Boolean(window.matchMedia?.('(pointer: coarse)').matches), navigator.maxTouchPoints > 0,
      (navigator as Navigator & {userAgentData?: {mobile?: boolean}}).userAgentData?.mobile);
    const narrativeWantsHD = () => prefersLedgerHD(qualityRef.current, narrativeFxMobile(), Boolean(reduceMotion?.matches));
    // Staggered idle warm queue: loads held deck cinematics (e.g. Vampire / Grok MP4s)
    // 1-by-1 every 250ms instead of launching 5+ network downloads & WebGL video decoders at once.
    const warmQueue: Array<() => void> = [];
    const queuedWarmKeys = new Set<string>();
    let warmDrainTimer: ReturnType<typeof setTimeout> | null = null;
    let warmDisposed = false;

    const drainWarmQueue = () => {
      warmDrainTimer = null;
      if (warmDisposed || document.hidden || warmQueue.length === 0) return;
      const nextTask = warmQueue.shift();
      try {
        nextTask?.();
      } catch {
        // Best-effort warming only.
      }
      if (!warmDisposed && warmQueue.length > 0) {
        warmDrainTimer = setTimeout(drainWarmQueue, 250);
      }
    };

    const enqueueWarm = (key: string, fn: () => void) => {
      if (warmDisposed || queuedWarmKeys.has(key)) return;
      queuedWarmKeys.add(key);
      warmQueue.push(fn);
      if (warmDrainTimer === null) {
        warmDrainTimer = setTimeout(drainWarmQueue, 250);
      }
    };

    const warmHeldCinematics = (state: ReturnType<typeof useGameStore.getState>) => {
      const hand = state.gameState?.players.player.hand;
      if (document.hidden||state.settings.disableLegendaryAnimations) return;
      if (!reduceMotion?.matches && state.settings.vfxPreset !== 'minimal') {
        const candidate = hand?.find(card => isGrokCreatureCutscene(card.cardId) && !isGeneratedLegendaryCreature(card.cardId));
        if (candidate) enqueueWarm(`cutscene:${candidate.cardId}`, () => warmCardCutscene(candidate.cardId));
        if (Object.values(state.gameState?.players ?? {}).some(p =>
          p.board.some(m => m?.cardId === 'dec13-time-007' && !m.timeDragonAwake)
        )) enqueueWarm(`cutscene:${ANCIENT_DRAGON_AWAKEN_CUTSCENE}`, () => warmCardCutscene(ANCIENT_DRAGON_AWAKEN_CUTSCENE));
      }
      if(hand?.some(card=>card.cardId===RESTLESS_DEAD_ID))enqueueWarm('restless', warmRestlessDead);
      if(hand?.some(card=>card.cardId===BLOOD_ARMY_ID))enqueueWarm('bloodArmy', warmBloodArmy);
      if(hand?.some(card=>card.cardId===SKELETON_SWORD_ID))enqueueWarm('skeletonSword', warmSkeletonSword);
      if(hand?.some(card=>card.cardId===VAMPIRE_MANOR_ID)||Object.values(state.gameState?.players??{}).some(p=>p.field?.cardId===VAMPIRE_MANOR_ID))enqueueWarm('vampireManor', warmVampireManor);
      if(hand?.some(card=>card.cardId===NECROPOLIS_ID)||Object.values(state.gameState?.players??{}).some(p=>p.field?.cardId===NECROPOLIS_ID))enqueueWarm('necropolis', warmNecropolis);
      if(hand?.some(card=>card.cardId===MONUMENT_ID))enqueueWarm('monument', warmMonument);
      if(hand?.some(card=>card.cardId===MIDAS_CASTLE_ID))enqueueWarm('midasCastle', warmMidasCastle);
      if(hand?.some(card=>card.cardId===EXCALIBUR_ID))enqueueWarm('excalibur', warmExcalibur);
      if(hand?.some(card=>card.cardId===ROYAL_MOBILIZATION_ID))enqueueWarm('mobilize', warmMobilize);
      if(hand?.some(card=>card.cardId===IMPERIAL_COMMAND_ID))enqueueWarm('imperial', warmImperial);
      if(hand?.some(card=>card.cardId===UNCLOTHED_KING_ID))enqueueWarm('unclothedKing', warmUnclothedKing);
      if(hand?.some(card=>card.cardId===NO_RETREAT_ID))enqueueWarm('noRetreat', warmNoRetreat);
      if(hand?.some(card=>card.cardId===SKELETON_ARMY_ID))enqueueWarm('skeletonArmy', warmSkeletonArmy);
      if(hand?.some(card=>card.cardId===MADNESS_ID)||Object.values(state.gameState?.players??{}).some(p=>p.blackMadnessInfusions?.length))enqueueWarm('madness', warmMadness);
      if(hand?.some(card=>card.cardId===FATE_SUN_ID))enqueueWarm('fateSun', warmFateCoinArt);
      if(hand?.some(card=>card.cardId===SOLAR_WALL_ID))enqueueWarm('solarWall', warmSolarWall);
      if(hand?.some(card=>card.cardId===INFERNAL_PILLARS_ID))enqueueWarm('infernalPillar', warmInfernalPillar);
      if(hand?.some(card=>card.cardId===HELL_SUN_ID))enqueueWarm('hellSun', warmHellSun);
      if(hand?.some(card=>card.cardId===FROSTWATER_ID))enqueueWarm('frostwater', warmFrostwaterSwords);
      if(hand?.some(card=>card.cardId===GARDEN_ID)||Object.values(state.gameState?.players??{}).some(p=>p.field?.cardId===GARDEN_ID))enqueueWarm('edenGarden', warmEdenGarden);
      if(hand?.some(card=>card.cardId===TOFU_FAREWELL_ID))enqueueWarm('tofuFarewell', warmTofuFarewell);
      if(hand?.some(card=>card.cardId===EDEN_EDICT_ID))enqueueWarm('edenEdict', warmEdenEdict);
      if(hand?.some(card=>card.cardId===CATHEDRAL_JUDGMENT_ID))enqueueWarm('cathedralJudgment', warmCathedralJudgment);
      if(hand?.some(card=>card.cardId===WILD_WRATH_ID))enqueueWarm('wildWrath', warmWildWrath);
      if(hand?.some(card=>card.cardId===FOREST_WRATH_ID))enqueueWarm('forestWrath', warmForestWrath);
      if(hand?.some(card=>card.cardId===HEDGEHOG_HAVEN_ID))enqueueWarm('hedgehogHaven', warmHedgehogHaven);
      if(hand?.some(card=>card.cardId===ANCIENT_GROVE_ID))enqueueWarm('ancientGrove', warmAncientGrove);
      if(hand?.some(card=>card.cardId===ANIMAL_BARROW_ID))enqueueWarm('animalBarrow', warmAnimalBarrow);
      if(hand?.some(card=>card.cardId===WILD_GATHERING_ID))enqueueWarm('wildGathering', warmWildGathering);
      if(hand?.some(card=>card.cardId===NATURAL_SELECTION_ID))enqueueWarm('naturalSelection', warmNaturalSelection);
      if (reduceMotion?.matches || !hand) return;
      const high=narrativeWantsHD();
      if(high&&hand.some(card=>card.cardId===LEDGER_ID))enqueueWarm('sevenCities', () => warmSevenCities(true));
      const inspectedId=state.practiceCardId ?? state.inspectedCard?.cardId ?? state.hoveredCard?.cardId;
      // Prepare only the inspected/practice spell or one immediately held Grok
      // spell, not an entire catalogue (especially important on phones).
      const preparedId=inspectedId&&grokCueAsset[inspectedId]?inspectedId:hand.find(card=>grokCueAsset[card.cardId])?.cardId;
      if(preparedId){
        const grokKey = grokCueAsset[preparedId];
        enqueueWarm(`grok:${grokKey}`, () => warmGrokMotion(grokKey));
      }
      if(!inspectedId||!hand.some(card=>card.cardId===inspectedId))return;
      if(grokCueAsset[inspectedId])return; // one high-res primary, no legacy prop warm-up
      enqueueWarm(`inspect:${inspectedId}:${high ? 1 : 0}`, () => {
        if(inspectedId===HEROIC_KNIGHT_ID)prepareLegendaryImage(getLegendarySummonArtwork(inspectedId));
        warmLegendaryIntro(inspectedId,high);
        warmGreenSpell(inspectedId,!high);
        warmGreenLegendary(greenLegendaryCardClip(inspectedId),high);
        warmFrostLegendary(frostLegendaryCardClip(inspectedId),high);
        warmEdenLegendary(edenLegendaryCardClip(inspectedId),high);
        if(inspectedId===PURPLE_BLACK_HOLE)warmPurpleBlackHole(high);
        if(inspectedId===ROTTEN_BLOOD_QUEEN)warmPurpleNative('queen-summon',high);
        if(inspectedId===EVANGELINE_CHAMBER)warmPurpleNative('chamber-entry',high);
        if(inspectedId===EVANGELINE_VAMPIRE)
          warmPurpleNative(state.gameState?.timeOfDay==='DAY'?'eva-summon-day':'eva-summon-night',high);
      });
    };
    warmHeldCinematics(useGameStore.getState());
    const unsubscribe = vfxBus.subscribe((cmd) => {
      if (document.hidden) return;
      if(cmd.type==='FALLING_STAR'){
        if(!reduceMotion?.matches&&allowLegendaryAnimation(useGameStore.getState().settings.disableLegendaryAnimations,STARS_ID)){
          stars.push({at:cmd.at,index:cmd.index,start:performance.now()});
          wake();
        }
        return;
      }
      if (cmd.type === 'SPELL_SHOWCASE') {
        const disabled=useGameStore.getState().settings.disableLegendaryAnimations;
        const visible=cmd.cues.filter(cue => reduceMotion?.matches || cue.cardId!==ICE_STORM_ID).slice(0,8);
        // Keep factual result cards (dice, coin, rewards, etc.), without preloading or drawing the cinematic.
        const nowSummary=performance.now();
        let summaryEnd=spellFx.reduce((end,fx)=>fx.summaryOnly?Math.max(end,fx.start+grayResultDuration(0,true,fx.outro.length)):end,nowSummary);
        for(const cue of visible){
          if(allowLegendaryAnimation(disabled,cue.cardId))continue;
          const outro=cue.grayResult?.length?[...cue.grayResult]:grokResultLines(cue);
          if(outro.length){spellFx.push({cue,start:summaryEnd,outro,summaryOnly:true});summaryEnd+=grayResultDuration(0,true,outro.length);}
        }
        const cues=visible.filter(cue=>allowLegendaryAnimation(disabled,cue.cardId));
        if(!cues.length){if(spellFx.length)wake();return;}
        if(cues.some(cue=>cue.cinematic==='fateSun'))warmFateCoinArt();
        if(cues.some(cue=>cue.cinematic==='solarWall'))warmSolarWall();
        if(cues.some(cue=>cue.cinematic==='infernalPillar'))warmInfernalPillar();
        if(cues.some(cue=>cue.cinematic==='hellSun'))warmHellSun();
        if(cues.some(cue=>cue.cinematic==='returnArmory'||cue.cinematic==='friedRice'))warmColorless();
        if(cues.some(cue=>cue.cinematic==='contractPulse'))warmBloodContract();
        if(cues.some(cue=>cue.cinematic==='restlessDead'))warmRestlessDead();
        if(cues.some(cue=>cue.cinematic==='bloodArmy'))warmBloodArmy();
        if(cues.some(cue=>cue.cinematic==='skeletonSword'))warmSkeletonSword();
        if(cues.some(cue=>cue.cinematic==='vampireManor'))warmVampireManor();
        if(cues.some(cue=>cue.cinematic==='forgottenNecropolis'))warmNecropolis();
        if(cues.some(cue=>cue.cinematic==='millionYear'))warmMillionYear();
        if(cues.some(cue=>cue.cinematic==='heroicMonument'))warmMonument();
        if(cues.some(cue=>cue.cinematic==='midasCastle'))warmMidasCastle();
        if(cues.some(cue=>cue.cinematic==='excalibur'))warmExcalibur();
        if(cues.some(cue=>cue.cinematic==='royalMobilization'))warmMobilize();
        if(cues.some(cue=>cue.cinematic==='imperialCommand'))warmImperial();
        if(cues.some(cue=>cue.cinematic==='unclothedKing'))warmUnclothedKing();
        if(cues.some(cue=>cue.cinematic==='noRetreat'))warmNoRetreat();
        if(cues.some(cue=>cue.cinematic==='skeletonArmy'))warmSkeletonArmy();
        if(cues.some(cue=>cue.cinematic==='madnessInfusion'))warmMadness();
        if(cues.some(cue=>cue.cinematic==='edenGarden'))warmEdenGarden();
        if(cues.some(cue=>cue.cinematic==='tofuFarewell'))warmTofuFarewell();
        if(cues.some(cue=>cue.cinematic==='edenEdict'))warmEdenEdict();
        if(cues.some(cue=>cue.cinematic==='cathedralJudgment'||cue.cinematic==='judgmentShot'))warmCathedralJudgment();
        if(cues.some(cue=>cue.cinematic==='wildWrath'))warmWildWrath();
        if(cues.some(cue=>cue.cinematic==='forestWrath'))warmForestWrath();
        if(cues.some(cue=>cue.cinematic==='hedgehogHaven'||cue.cinematic==='havenLaceration'))warmHedgehogHaven();
        if(cues.some(cue=>cue.cinematic==='ancientGrove'))warmAncientGrove();
        if(cues.some(cue=>cue.cinematic==='animalBarrow'))warmAnimalBarrow();
        if(cues.some(cue=>cue.cinematic==='wildGathering'))warmWildGathering();
        if(cues.some(cue=>cue.cinematic==='naturalSelection'))warmNaturalSelection();
        if(cues.some(cue=>cue.cinematic==='frostwaterStorm'||cue.cinematic==='frostwaterSword'))warmFrostwaterSwords();
        if(cues.some(cue=>cue.cinematic==="grayV2"))warmGrayV2Cinematic();
        const now = performance.now();
        if (!reduceMotion?.matches) {
          prepareSpellAtlas();
          for (const cue of cues) {
            if(cue.redLite)prepareRedLite(cue.redLite);
            const grokKey=cue.cardId&&grokCueAsset[cue.cardId];if(grokKey)warmGrokMotion(grokKey);
            if(cue.green){
              warmGreenSpell(cue.cardId,!narrativeWantsHD());
              if(cue.green.kind==='sanctuary')warmGreenLegendary('sanctuary-arrival',narrativeWantsHD());
              continue;
            }
            if(!grokKey)warmLegendaryIntro(cue.cardId,narrativeWantsHD());
            if (cue.cinematic === 'purpleBlackHole') { warmPurpleBlackHole(narrativeWantsHD()); continue; }
            if(cue.cinematic==='grayV2')continue;
            if (cue.cinematic === 'doomBlackHole') { warmDoomBlackHole(); continue; }
            if(cue.cinematic==='returnArmory'||cue.cinematic==='friedRice'||cue.cinematic==='sunDice'||cue.cinematic==='fateSun'||cue.cinematic==='solarWall'||cue.cinematic==='solarWallHit'||cue.cinematic==='infernalPillar'||cue.cinematic==='hellSun'||cue.cinematic==='frostwaterStorm'||cue.cinematic==='frostwaterSword'||cue.cinematic==='naturalSelection'||cue.cinematic==='wildGathering'||cue.cinematic==='animalBarrow'||cue.cinematic==='ancientGrove'||cue.cinematic==='hedgehogHaven'||cue.cinematic==='havenLaceration'||cue.cinematic==='forestWrath'||cue.cinematic==='wildWrath'||cue.cinematic==='cathedralJudgment'||cue.cinematic==='judgmentShot'||cue.cinematic==='edenEdict'||cue.cinematic==='tofuFarewell'||cue.cinematic==='edenGarden'||cue.cinematic==='madnessInfusion'||cue.cinematic==='skeletonArmy'||cue.cinematic==='forgottenNecropolis'||cue.cinematic==='vampireManor'||cue.cinematic==='skeletonSword'||cue.cinematic==='bloodArmy'||cue.cinematic==='restlessDead'||cue.cinematic==='contractPulse'||cue.cinematic==='noRetreat'||cue.cinematic==='unclothedKing'||cue.cinematic==='imperialCommand'||cue.cinematic==='royalMobilization'||cue.cinematic==='excalibur'||cue.cinematic==='midasCastle'||cue.cinematic==='heroicMonument')continue;
            if(cue.cinematic==='sevenCities'){warmSevenCities(narrativeWantsHD());continue;}
            if(cue.cinematic==='timeDuel'){warmTimeDuel();continue;}
            if (cue.cinematic === 'cosmicReset') { warmCosmicReset(narrativeWantsHD()); continue; }
            if (cue.cinematic === 'timeChaos') { if(cue.chaosWaves)warmTimeChaos(); continue; }
            if (cue.cinematic === 'timeField') { warmTimeField(); continue; }
            if (cue.cinematic === 'forestReclaim') { if(cue.forestMarks?.length) warmForestReclaim(); continue; }
            if (cue.cinematic === 'primevalForest') { warmPrimevalForest(); continue; }
            if (cue.cinematic === 'sinJudge') { warmSinJudge(); continue; }
            if (cue.cinematic === 'arcaneCodex') { warmArcaneCodex(); continue; }
            if (cue.cinematic === 'arcaneSphere') { warmArcaneSphere(); continue; }
            if (cue.cinematic === 'hydraOnslaught') { if (cue.hydraStrikes?.length) warmHydraOnslaught(); continue; }
            if (cue.cinematic === 'hydraFeast') {
              if (cue.hydraConsumed) { warmHydraFeast(); warmGreenLegendary('hydra-feast',narrativeWantsHD()); }
              continue;
            }
            if (cue.cinematic === 'grayTime') { warmGrayTimeSpell(cue.cardId); continue; }
            prepareSpellParticles(cue);
            if (cue.cinematic === 'legendaryMeteor') warmLegendaryMeteor();
            else {
              if(armoryFxFor(cue)) prepareArmorySpell(cue);
              else if (usesNamedSpell(cue)) prepareNamedSpell(cue.cardId);
              prepareEffekseerLayer(effekseerLayerFor(cue));
            }
          }
        }
        // Preserve every resolved Gray outcome in a readable sequence, including
        // several Sacred Timeline milestones crossed in the same action.
        let grayEnd=spellFx.reduce((end,fx)=>hasGrayResultOutro(fx.cue)?Math.max(end,fx.start+spellMotionLifetime(fx.cue,Boolean(reduceMotion?.matches))):end,now);
        for (const cue of cues) {
          const gray=hasGrayResultOutro(cue);
          const start=gray?Math.max(now+cue.delay,grayEnd):now+cue.delay;
          spellFx.push({cue,start,outro:grokResultLines(cue)});
          if(gray)grayEnd=start+spellMotionLifetime(cue,Boolean(reduceMotion?.matches));
        }
        while(spellFx.length>14){const index=spellFx.findIndex(fx=>!hasGrayResultOutro(fx.cue));if(index<0)break;spellFx.splice(index,1);}
        wake();
        return;
      }
      if (cmd.type === 'CLEAR_ALL') rites.length = stars.length = spellFx.length = midasProps.length = 0;
      engine.spawn(cmd);
      wake();
    });

    const crests: GuardCrest[] = [];
    const summonFx: SummonFx[] = [];
    const shifts: Array<EresaShift & { start: number; evangeline?: boolean; hydraQueen?: boolean }> = [];
    const seenSummons = new Set<string>();
    const unsubscribeSummons = useGameStore.subscribe((next, previous) => {
      if (next.practiceCardId!==previous.practiceCardId||next.gameState?.players.player.hand!==previous.gameState?.players.player.hand||next.inspectedCard!==previous.inspectedCard||next.hoveredCard!==previous.hoveredCard) warmHeldCinematics(next);
      if (next.gameState?.matchId !== previous.gameState?.matchId) {
        shifts.length = 0;
        summonFx.length = 0;
        rites.length = stars.length = spellFx.length = midasProps.length = 0;
        seenSummons.clear();
        seenChamberEvents.clear();ritualMarks.length=0;delete ritualSince.player;delete ritualSince.ai;
      }
      if(next.settings.disableLegendaryAnimations&&!previous.settings.disableLegendaryAnimations){
        stars.length=0;summonFx.length=0;shifts.length=0;
        for(let i=midasProps.length-1;i>=0;i--)if(!allowLegendaryAnimation(true,midasProps[i].id))midasProps.splice(i,1);
        for(let i=spellFx.length-1;i>=0;i--){const fx=spellFx[i];if(!allowLegendaryAnimation(true,fx.cue.cardId)&&!fx.summaryOnly){if(fx.outro.length){fx.summaryOnly=true;fx.start=performance.now();}else spellFx.splice(i,1);}}
      }
      if (!next.settings.disableLegendaryAnimations&&!document.hidden && next.displayState !== previous.displayState) {
        const transformations = [
          ...eresaShifts(previous.displayState, next.displayState).map(shift => ({...shift, hydraQueen:false, evangeline:false})),
          ...evangelineShifts(previous.displayState, next.displayState).map(shift => ({...shift, hydraQueen:false, evangeline:true})),
          ...hydraQueenShifts(previous.displayState, next.displayState).map(shift => ({...shift, hydraQueen:true, evangeline:false})),
        ];
        for (const shift of transformations) {
          if (!reduceMotion?.matches) {
            if(shift.evangeline){warmPurpleNative(shift.intoNight?'eva-dusk':'eva-dawn',narrativeWantsHD());preparePurpleManorFx();}
            else if(shift.hydraQueen){
              warmHydraQueenShift();
              warmGreenLegendary(greenLegendaryShift(shift.intoNight),narrativeWantsHD());
              prepareLegendaryImage(getLegendarySummon(shift.intoNight?'dec13-green-016':'dec13-green-015')?.url);
            }
            else prepareEresaShift();
          }
          if (shifts.length >= 4) shifts.shift();
          shifts.push({ ...shift, start: performance.now() });
          wake();
        }
      }
      const event = next.activeEvent;
      if (document.hidden || !event || event.id === previous.activeEvent?.id) return;
      if(!reduceMotion?.matches&&(event.type==='MINION_SUMMONED'||event.type==='MINION_DIED')){
        const start=performance.now();
        const center=(instanceId:string)=>getTargetCenter({kind:'MINION',instanceId});
        if(event.type==='MINION_SUMMONED'){
          const kind=event.royalRite??(event.cardId==='dec12-black-032'?'crown':undefined);
          const at=kind&&getSlotCenter(event.playerId,event.slotIndex,'CREATURE');
          if(kind&&at)rites.push({kind,at,start,from:event.royalSource?center(event.royalSource)??undefined:undefined});
        }else{
          const from=center(event.instanceId)??getSlotCenter(event.ownerId,event.slotIndex,'CREATURE');
          if(from&&event.royalFate)rites.push({kind:event.royalFate,at:from,start});
          if(from)for(const id of event.harvestedBy??[]){
            const at=center(id);
            if(at)rites.push({kind:'harvest',at,from,start});
          }
        }
        if(rites.length>16)rites.splice(0,rites.length-16);
        if(rites.length)wake();
      }
      if(!allowLegendaryEvent(next.settings.disableLegendaryAnimations,event))return;
      if(event.type==='TIME_DRAGON_AWAKENED'&&!reduceMotion?.matches){
        const clip=edenLegendaryCardClip(TIME_DRAGON+'-wake');
        const at=getTargetCenter({kind:'MINION',instanceId:event.instanceId})??getSlotCenter(event.playerId,event.slotIndex,'CREATURE');
        if(clip){
          warmEdenLegendary(clip,narrativeWantsHD());
          if(midasProps.length>=3)midasProps.shift();
          midasProps.push({id:TIME_DRAGON,side:event.playerId,start:performance.now(),edenClip:clip,at:at??undefined,
            portrait:prepareLegendaryImage(getLegendarySummonArtwork(TIME_DRAGON+'-wake'))});
          wake();
        }
      }
      if (!reduceMotion?.matches && (event.type==='FIELD_PLAYED'||event.type==='SCHEDULED_SPELL_IMPACT'||event.type==='SPELL_CAST') &&
          !grokCueAsset[event.cardId] && MIDAS_NATIVE_PROP_IDS.has(event.cardId) && event.cardId!==EXCALIBUR_ID && event.cardId!==UNCLOTHED_KING_ID && event.cardId!==MIDAS_CASTLE_ID){
        warmLegendaryIntro(event.cardId,narrativeWantsHD());
        if(midasProps.length>=3)midasProps.shift();
        midasProps.push({id:event.cardId,side:event.playerId,start:performance.now()});
        wake();
      }
      if (!reduceMotion?.matches && (event.type==='SPELL_CAST'||event.type==='FIELD_PLAYED'||event.type==='ABILITY_ACTIVATED')) {
        const id=event.cardId;
        const field=(id===EMBER_SUNFORGE_ID)&&(event.type==='FIELD_PLAYED'||event.type==='ABILITY_ACTIVATED');
        if (!grokCueAsset[id] && id!==STARS_ID && (field||event.type==='SPELL_CAST'&&(EDEN_SPELL_IDS.has(id)||id===EMBER_ECLIPSE_ID||EMBER_OTHER_AOE_IDS.has(id)))) {
          const clip=edenLegendaryCardClip(event.type==='ABILITY_ACTIVATED'?id+'-activate':id);
          if(clip){
            warmEdenLegendary(clip,narrativeWantsHD());
            if(midasProps.length>=3)midasProps.shift();
            midasProps.push({id,side:event.playerId,start:performance.now(),edenClip:clip,
              at:id===EMBER_SUNFORGE_ID&&event.type==='ABILITY_ACTIVATED'&&event.target ? getTargetCenter(event.target)??undefined:undefined,
              portrait:field&&event.type==='FIELD_PLAYED'?prepareLegendaryImage(getLegendarySummonArtwork(id)):undefined});
            wake();
          }
        }
      }
      if (!reduceMotion?.matches && (event.type==='FIELD_PLAYED'||event.type==='ABILITY_ACTIVATED') && event.cardId==='gbr-v2-blue-162') {
        warmGrokMotion('school');
        if(midasProps.length>=3)midasProps.shift();
        midasProps.push({id:event.cardId,side:event.playerId,start:performance.now(),ritual:event.type==='ABILITY_ACTIVATED'});wake();
      }
      if (!reduceMotion?.matches && (event.type==='FIELD_PLAYED'||event.type==='ABILITY_ACTIVATED') && event.cardId===FROST_ACADEMY_ID) {
        warmGrokMotion('academy');
        const ritual=event.type==='ABILITY_ACTIVATED';
        const key=ritual?'academy-activate':'academy-arrival';
        warmFrostLegendary(key,narrativeWantsHD());
        if(midasProps.length>=3)midasProps.shift();
        midasProps.push({id:event.cardId,side:event.playerId,start:performance.now(),ritual,
          portrait:ritual?undefined:prepareLegendaryImage(getLegendarySummonArtwork(FROST_ACADEMY_ID))});
        wake();
      }
      if (event.type==='FIELD_PLAYED' && event.cardId===EVANGELINE_CHAMBER ||
          event.type==='ABILITY_ACTIVATED' && event.cardId===EVANGELINE_CHAMBER && event.abilityId==='evangeline-chamber') {
        if(!seenChamberEvents.has(event.id)){
          if(seenChamberEvents.size>=128)seenChamberEvents.delete(seenChamberEvents.values().next().value!);
          seenChamberEvents.add(event.id);
          const ritual=event.type==='ABILITY_ACTIVATED';
          const start=performance.now();
          if(ritual)ritualSince[event.playerId]=start;
          if(!reduceMotion?.matches){warmPurpleNative(ritual?'chamber-activate':'chamber-entry',narrativeWantsHD());preparePurpleManorFx();}
          if(midasProps.length>=3)midasProps.shift();
          midasProps.push({id:event.cardId,side:event.playerId,start,ritual});
          wake();
        }
      }
      if(event.type==='HEALING_DONE' && event.sourceCardId===EVANGELINE_CHAMBER && event.amount>0 ||
         event.type==='MINION_SUMMONED' && event.cardId==='dec13-purple-011'){
        const side=event.type==='HEALING_DONE'?event.sourcePlayerId:event.playerId;
        const current=ritualSince[side];
        if(current!==undefined && performance.now()-current<4000 && !seenChamberEvents.has(event.id)){
          if(seenChamberEvents.size>=128)seenChamberEvents.delete(seenChamberEvents.values().next().value!);
          seenChamberEvents.add(event.id);
          if(ritualMarks.length>=8)ritualMarks.shift();
          if(event.type==='HEALING_DONE')ritualMarks.push({side,target:event.target,start:performance.now()});
          else ritualMarks.push({side,target:{kind:'MINION',instanceId:event.instanceId},slot:event.slotIndex??event.boardIndex,start:performance.now()});
          wake();
        }
      }
      if (event.type === 'CARD_PLAYED' && !reduceMotion?.matches) {
        if(event.cardId===TIME_DRAGON)warmEdenLegendary(edenLegendaryCardClip(TIME_DRAGON+'-wake'),narrativeWantsHD());
        warmGreenLegendary(greenLegendaryCardClip(event.cardId),narrativeWantsHD());
        warmFrostLegendary(frostLegendaryCardClip(event.cardId),narrativeWantsHD());
        warmEdenLegendary(edenLegendaryCardClip(event.cardId),narrativeWantsHD());
        warmLegendaryIntro(event.cardId,narrativeWantsHD());
        if(event.cardId===ARMORY_ID||event.cardId===FRIED_RICE_ID)warmColorless();
        if(event.cardId===LEDGER_ID)warmSevenCities(narrativeWantsHD());
        if(event.cardId===TIME_DUEL_ID)warmTimeDuel();
        if (event.cardId === COSMIC_RESET_ID) warmCosmicReset(narrativeWantsHD());
        if (event.cardId === TIME_CHAOS_ID) warmTimeChaos();
        if (event.cardId === TIME_FIELD_ID) warmTimeField();
        if (event.cardId === FOREST_RECLAIM_ID) warmForestReclaim();
        if (event.cardId === PRIMEVAL_FOREST_ID) warmPrimevalForest();
        if (event.cardId === SIN_JUDGE_ID) warmSinJudge();
        if (event.cardId === ARCANE_CODEX_ID) warmArcaneCodex();
        if (event.cardId === ARCANE_SPHERE_ID) warmArcaneSphere();
        if (event.cardId === HYDRA_ONSLAUGHT_ID) warmHydraOnslaught();
        if (event.cardId === HYDRA_FEAST_ID) warmHydraFeast();
        if(event.cardId===DOOM_SPELL_ID)warmDoomBlackHole();
        if(event.cardId===PURPLE_BLACK_HOLE)warmPurpleBlackHole(narrativeWantsHD());
        if(event.cardId===EVANGELINE_VAMPIRE)warmPurpleNative(next.gameState?.timeOfDay==='DAY'?'eva-summon-day':'eva-summon-night',narrativeWantsHD());
        if(event.cardId===ROTTEN_BLOOD_QUEEN)warmPurpleNative('queen-summon',narrativeWantsHD());
        if(event.cardId===EVANGELINE_CHAMBER)warmPurpleNative('chamber-entry',narrativeWantsHD());
        if ([EVANGELINE_VAMPIRE, EVANGELINE_HUMAN, ROTTEN_BLOOD_QUEEN, PURPLE_BLACK_HOLE].includes(event.cardId)) preparePurpleManorFx();
        warmGrayTimeSpell(event.cardId);
        if(!isGeneratedLegendaryCreature(event.cardId)){
          warmCardCutscene(event.cardId);
          prepareLegendaryImage(getLegendarySummon(event.cardId)?.url);
        }
      } else if (event.type === 'MINION_SUMMONED' && !seenSummons.has(event.id)) {
        if (wasCutscenePlayedForEvent(event.id)) {
          if (seenSummons.size >= 128) seenSummons.delete(seenSummons.values().next().value!);
          seenSummons.add(event.id);
          return;
        }
        if (!reduceMotion?.matches && (event.cardId === ERESA_DAY || event.cardId === ERESA_NIGHT)) prepareEresaShift();
        const summon = getLegendarySummon(event.cardId);
        if(summon?.nativeId)warmLegendaryIntro(summon.nativeId,narrativeWantsHD());
        if (!summon) return;
        const greenScene=greenLegendaryArrival(event.cardId);
        const frostScene=event.cardId===QINGLING_ID?'qingling-arrival':undefined;
        const edenScene=(EDEN_CREATURE_IDS.has(event.cardId)||EMBER_CREATURE_CINEMATICS.has(event.cardId)||event.cardId===TIME_DRAGON)?edenLegendaryCardClip(event.cardId):undefined;
        if(edenScene&&!reduceMotion?.matches)warmEdenLegendary(edenScene,narrativeWantsHD());
        if(frostScene&&!reduceMotion?.matches)warmFrostLegendary(frostScene,narrativeWantsHD());
        if(greenScene&&!reduceMotion?.matches)warmGreenLegendary(greenScene,narrativeWantsHD());
        if(seenSummons.size >= 128) seenSummons.delete(seenSummons.values().next().value!);
        seenSummons.add(event.id);
        if (summonFx.length >= 3) summonFx.shift();
        const manorScene=event.cardId===EVANGELINE_HUMAN?'eva-summon-day':event.cardId===EVANGELINE_VAMPIRE?'eva-summon-night':event.cardId===ROTTEN_BLOOD_QUEEN?'queen-summon':undefined;
        if(manorScene&&!reduceMotion?.matches)warmPurpleNative(manorScene,narrativeWantsHD());
        if (next.gameState?.matchId !== trackedMatchId) {
          trackedMatchId = next.gameState?.matchId;
          seenLegendaryCardIds.clear();
        }
        const repeatFast = seenLegendaryCardIds.has(event.cardId);
        seenLegendaryCardIds.add(event.cardId);
        summonFx.push({ instanceId: event.instanceId, side: event.playerId,manorScene,greenScene,frostScene,edenScene,
          knightOath: event.cardId === HEROIC_KNIGHT_ID,
          slot: event.slotIndex ?? event.boardIndex, summon,
          image: reduceMotion?.matches ? undefined : prepareLegendaryImage(summon.url),
          particles: legendaryParticles(event.id), queuedAt: performance.now(), repeatFast });
        wake();
      }
    });

    const unsubscribeGuard = useGameStore.subscribe((next, previous) => {
      if (next.gameState?.matchId !== previous.gameState?.matchId) crests.length = 0;
      // Restore legacy 2D GuardCrestFx unless 3D Combat Emblems are explicitly enabled.
      if (
        document.hidden ||
        (ENABLE_3D_COMBAT_EMBLEMS && engine.isHybrid3d()) ||
        next.damagedTargets === previous.damagedTargets
      ) return;
      for (const event of next.damagedTargets) {
        if (event.kind !== 'guard' || previous.damagedTargets.some(({ id }) => id === event.id)) continue;
        const at = getGuardAnchor(event.target);
        if (at) {
          if (crests.length >= 6) crests.shift();
          crests.push({ id: event.id, at, age: 0 });
        }
      }
      wake();
    });

    let rafId: number | undefined;
    let lastTime = performance.now();
    let lastAmbientDraw = 0;
    let hadActiveFrame = false;

    const hasCombatWork = () =>
      crests.length > 0 || summonFx.length > 0 || spellFx.length > 0 || rites.length > 0 || stars.length > 0 || midasProps.length > 0 || ritualMarks.length > 0 || shifts.length > 0;

    const hasWork = () =>
      engine.getActiveCount() > 0 || hasCombatWork() || engine.isAmbientEnabled();

    // R7: Click-to-skip active legendary summon cinematic after 250ms grace
    const onPointerDownSkip = () => {
      if (summonFx.length === 0) return;
      const now = performance.now();
      let skipped = false;
      for (let i = summonFx.length - 1; i >= 0; i -= 1) {
        const fx = summonFx[i];
        if (fx.startedAt !== undefined && now - fx.startedAt >= 250) {
          summonFx.splice(i, 1);
          skipped = true;
        }
      }
      if (skipped) wake();
    };

    function wake() {
      if (rafId !== undefined || document.hidden || (!hasWork() && !hadActiveFrame)) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    const onVisibility = () => {
      if (!document.hidden) {
        wake();
        return;
      }
      if (rafId !== undefined) window.cancelAnimationFrame(rafId);
      rafId = undefined;
      crests.length = summonFx.length = rites.length = stars.length = spellFx.length = midasProps.length = shifts.length = ritualMarks.length = 0;
      engine.clear();
      if (hadActiveFrame) ctx.clearRect(0, 0, viewportW, viewportH);
      hadActiveFrame = false;
    };

    const tick = (nowMs: number) => {
      rafId = undefined;
      if (document.hidden) return;
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastTime) / 1000));

      const isActive = hasWork();
      // R8: In 2D ambient-only fallback mode, throttle redraws to ~30fps to save CPU
      const ambientOnly = !hasCombatWork() && engine.isAmbientEnabled() && engine.getActiveCount() <= 28;
      if (isActive && ambientOnly && nowMs - lastAmbientDraw < 33) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      if (ambientOnly) lastAmbientDraw = nowMs;
      lastTime = nowMs;

      if (isActive) {
        engine.step(dtSec, nowMs);
        ctx.clearRect(0, 0, viewportW, viewportH);
        engine.render(ctx);
        const compactSpellFx = Math.min(viewportW, viewportH) < 560;
        const particleBudget = newParticleBudget(compactSpellFx || qualityRef.current === 'low');
        const capNonLegendary = presetRef.current !== 'cinematic';
        for (let i = spellFx.length - 1; i >= 0; i--) {
          const fx = spellFx[i], age = nowMs - fx.start;
          const reduce = Boolean(reduceMotion?.matches);
          if(fx.summaryOnly){
            if(age>=grayResultDuration(0,true,fx.outro.length))spellFx.splice(i,1);
            else if(age>=0)drawGrayResult(ctx,fx.outro,age,0,true);
            continue;
          }
          const motionLifetime = spellMotionLifetime(fx.cue, reduce);
          const outro=fx.outro;
          const rawLifetime=outro.length?grayResultDuration(motionLifetime,reduce,outro.length):motionLifetime;
          // R7: Cap non-legendary spell cinematics to <= 1.6s in balanced/minimal presets
          const lifetime = capNonLegendary && !grokCueAsset[fx.cue.cardId??''] && !outro.length && !hasGrayResultOutro(fx.cue) && fx.cue.cinematic !== 'returnArmory' && fx.cue.cinematic !== 'friedRice' && fx.cue.cinematic !== 'sevenCities' && fx.cue.cinematic !== 'sunDice' && fx.cue.cinematic !== 'fateSun' && fx.cue.cinematic !== 'solarWall' && fx.cue.cinematic !== 'hellSun' && fx.cue.cinematic !== 'frostwaterStorm' && fx.cue.cinematic !== 'naturalSelection' && fx.cue.cinematic !== 'wildGathering' && fx.cue.cinematic !== 'animalBarrow' && fx.cue.cinematic !== 'ancientGrove' && fx.cue.cinematic !== 'hedgehogHaven' && fx.cue.cinematic !== 'forestWrath' && fx.cue.cinematic !== 'wildWrath' && fx.cue.cinematic !== 'cathedralJudgment' && fx.cue.cinematic !== 'judgmentShot' && fx.cue.cinematic !== 'edenEdict' && fx.cue.cinematic !== 'tofuFarewell' && fx.cue.cinematic !== 'edenGarden' && fx.cue.cinematic !== 'madnessInfusion' && fx.cue.cinematic !== 'skeletonArmy' && fx.cue.cinematic !== 'forgottenNecropolis' && fx.cue.cinematic !== 'vampireManor' && fx.cue.cinematic !== 'skeletonSword' && fx.cue.cinematic !== 'bloodArmy' && fx.cue.cinematic !== 'restlessDead' && fx.cue.cinematic !== 'noRetreat' && fx.cue.cinematic !== 'unclothedKing' && fx.cue.cinematic !== 'imperialCommand' && fx.cue.cinematic !== 'royalMobilization' && fx.cue.cinematic !== 'excalibur' && fx.cue.cinematic !== 'midasCastle' && fx.cue.cinematic !== 'heroicMonument' ? Math.min(1600, rawLifetime) : rawLifetime;
          if(age<0)continue;
          if (age >= lifetime) spellFx.splice(i, 1);
          else {
            const greenKey=fx.cue.green?.kind==='sanctuary'?'sanctuary-arrival':
              fx.cue.cinematic==='hydraFeast'&&fx.cue.hydraConsumed?'hydra-feast':undefined;
            const hd=narrativeWantsHD();
            const detail=Boolean(greenKey&&!reduce&&drawGreenLegendary(ctx,greenKey,age,fx.cue.at,viewportW,viewportH,hd,
              Math.min(viewportW*.90,greenKey==='hydra-feast'?820:650),Math.min(viewportH*.73,520)));
            if(age<motionLifetime) drawSpellMotion(ctx,fx.cue,age,qualityRef.current,reduce,
              (greenKey || fx.cue.green || (fx.cue.cardId&&(fx.cue.cardId===LEDGER_ID||fx.cue.cardId===PURPLE_BLACK_HOLE||hasBakedSpellIntro(fx.cue.cardId)))) ? narrativeFxMobile() : compactSpellFx,particleBudget,detail);
            if(outro.length)drawGrayResult(ctx,outro,age,motionLifetime,reduce);
          }
        }
        for(let i=stars.length-1;i>=0;i--){
          const star=stars[i];
          if(reduceMotion?.matches||!drawStar(ctx,star,nowMs-star.start,viewportW,viewportH,compactSpellFx||qualityRef.current==='low'))stars.splice(i,1);
        }
        for(let i=rites.length-1;i>=0;i--){
          const scale=Math.max(.42,Math.min(1.3,viewportW/1120,viewportH/700));
          if(reduceMotion?.matches||!drawRoyal(ctx,rites[i],nowMs,scale,compactSpellFx||qualityRef.current==='low'))rites.splice(i,1);
        }
        for(let i=midasProps.length-1;i>=0;i--){
          const fx=midasProps[i],age=nowMs-fx.start;
          const maxMidasMs = capNonLegendary ? 1600 : 2400;
          const t=age/maxMidasMs;
          if (fx.edenClip) {
            const dur = capNonLegendary ? Math.min(1600, edenLegendaryDuration(fx.edenClip,0)) : edenLegendaryDuration(fx.edenClip,0);
            if(reduceMotion?.matches||age>=dur){midasProps.splice(i,1);continue;}
            const fallback={x:viewportW*.5,y:viewportH*(fx.side==='player'?.66:.34)};
            if (!fx.resolvedAt) {
              fx.resolvedAt = fx.at??((fx.id===EDEN_GARDEN_ID||fx.id===EMBER_SUNFORGE_ID)?(getSlotCenter(fx.side,0,'FIELD')??fallback)
                :(fx.id===EMBER_ECLIPSE_ID||EMBER_OTHER_AOE_IDS.has(fx.id))?{x:viewportW*.5,y:viewportH*.48}
                :fx.id===EDEN_WARNING_ID?(getTargetCenter({kind:'HERO',playerId:fx.side})??fallback):fallback);
            }
            const at = fx.resolvedAt;
            if(fx.portrait)drawFrostAcademyPortrait(ctx,fx.portrait,age,at,viewportW,viewportH);
            drawEdenLegendary(ctx,fx.edenClip,age,at,viewportW,viewportH,narrativeWantsHD(),
              Math.min(viewportW*.95,880),Math.min(viewportH*.73,560));
            continue;
          }
          if(fx.id==='gbr-v2-blue-162'){
            if(reduceMotion?.matches||age>=3400){midasProps.splice(i,1);continue;}
            fx.resolvedAt??=getSlotCenter(fx.side,0,'FIELD')??{x:viewportW*.5,y:viewportH*(fx.side==='player'?.66:.34)};
            drawGrokPrimary(ctx,'school',fx.resolvedAt,Math.min(viewportW*.92,viewportH*1.32,760),age,3400,false,fx);
            continue;
          }
          if (fx.id===FROST_ACADEMY_ID) {
            const key=fx.ritual?'academy-activate':'academy-arrival';
            const dur = frostLegendaryDuration(key,0);
            if (reduceMotion?.matches||age>=dur) { midasProps.splice(i,1);continue; }
            if (!fx.resolvedAt) {
              fx.resolvedAt = getSlotCenter(fx.side,0,'FIELD') ?? {x:viewportW*.5,y:viewportH*(fx.side==='player'?.66:.34)};
            }
            const at = fx.resolvedAt;
            if(!drawGrokPrimary(ctx,'academy',at,Math.min(viewportW*.94,820,viewportH*1.32),age,dur,false,fx)){
              if(fx.portrait)drawFrostAcademyPortrait(ctx,fx.portrait,age,at,viewportW,viewportH);
              drawFrostLegendary(ctx,key,age,at,viewportW,viewportH,narrativeWantsHD(),Math.min(viewportW*.94,820),Math.min(viewportH*.7,500));
            }
            continue;
          }
          if (fx.id===EVANGELINE_CHAMBER) {
            const reduce=Boolean(reduceMotion?.matches);
            const key=fx.ritual?'chamber-activate':'chamber-entry';
            const rawDur = reduce ? 340 : purpleNativeDuration(key,EVANGELINE_FIELD_MS);
            const dur = capNonLegendary ? Math.min(1600, rawDur) : rawDur;
            if (age>=dur) { midasProps.splice(i,1);continue; }
            if (!fx.resolvedAt) {
              fx.resolvedAt = getSlotCenter(fx.side,0,'FIELD') ?? {x:viewportW*.5,y:viewportH*(fx.side==='player'?.66:.34)};
            }
            const at = fx.resolvedAt;
            const width=Math.min(viewportW*.92,viewportH*1.38,820);
            const center={x:Math.max(width*.28,Math.min(viewportW-width*.28,at.x)),y:at.y};
            if(!drawPurpleNative(ctx,key,age,center,{width,height:width*9/16},narrativeWantsHD(),reduce))
              drawEvangelineChamber(ctx,at,age,compactSpellFx || qualityRef.current==='low',reduce,viewportW,viewportH);
            continue;
          }
          if(t>=1||reduceMotion?.matches){midasProps.splice(i,1);continue;}
          const w=Math.min(viewportW*.87,viewportH*1.18,655),h=w*9/16;
          if (!fx.resolvedAt) {
            const field=fx.id==='dec13-midas-013'?getSlotCenter(fx.side,0,'FIELD'):null;
            fx.resolvedAt = {
              x: Math.min(viewportW-w/2-6,Math.max(w/2+6,field?.x??viewportW/2)),
              y: Math.min(viewportH-h/2-6,Math.max(h/2+6,field?.y??viewportH*.5)),
            };
          }
          drawLegendaryIntro(ctx,fx.id,t,{x:fx.resolvedAt.x,y:fx.resolvedAt.y,w,h},false,narrativeWantsHD());
        }
        for (let i = summonFx.length - 1; i >= 0; i--) {
          const fx = summonFx[i];
          // Store publishes before React commits the new card. Use the actual card
          // center when available; never guess from raw grid indices or mouse position.
          if (!fx.at) {
            const at = getTargetCenter({ kind: 'MINION', instanceId: fx.instanceId }) ??
              (nowMs - fx.queuedAt > 72 ? getSlotCenter(fx.side, fx.slot, 'CREATURE') : null);
            if (at && at.x > 0 && at.y > 0 && at.x < viewportW && at.y < viewportH) {
              fx.at = at;
              fx.startedAt = nowMs;
            } else if (nowMs - fx.queuedAt > 260) summonFx.splice(i, 1);
          }
          if (!fx.at || fx.startedAt === undefined) continue;
          // R7: Repeat summons of the same Legendary in a match play 50% faster (2x playback speed)
          const speedMult = fx.repeatFast && presetRef.current !== 'cinematic' ? 2.0 : 1.0;
          const age = ((nowMs - fx.startedAt) / 1000) * speedMult;
          const long=fx.knightOath?HEROIC_KNIGHT_DURATION:fx.manorScene?purpleNativeDuration(fx.manorScene,LEGENDARY_SUMMON_DURATION*1000)/1000:
            fx.edenScene?Math.max(LEGENDARY_SUMMON_DURATION,edenLegendaryDuration(fx.edenScene,0)/1000):(fx.summon.duration??LEGENDARY_SUMMON_DURATION);
          if (age >= (reduceMotion?.matches ? .45 : long)) {
            summonFx.splice(i, 1);
            continue;
          }
          if(fx.manorScene){
            const w=Math.min(viewportW*.97,viewportH*1.56,1030),h=w*9/16;
            const x=Math.max(w*.36,Math.min(viewportW-w*.36,fx.at.x));
            const y=Math.max(h*.45,Math.min(viewportH-h*.44,fx.at.y-h*.30));
            if(drawPurpleNative(ctx,fx.manorScene,age*1000,{x,y},{width:w,height:h},narrativeWantsHD(),Boolean(reduceMotion?.matches)))continue;
          }
          const reduce=Boolean(reduceMotion?.matches);
          if(fx.knightOath&&!reduce){
            const compact=compactSpellFx||qualityRef.current==='low';
            const {x,y,scale}=knightOathLayout(fx.at,viewportW,viewportH,compact);
            drawHeroicKnightOath(ctx,age,x,y,scale,fx.image,compact);
            continue;
          }
          const greenDrawn=Boolean(fx.greenScene&&!reduce&&drawGreenLegendary(ctx,fx.greenScene,age*1000,fx.at,
            viewportW,viewportH,narrativeWantsHD(),Math.min(viewportW*.92,900),Math.min(viewportH*.76,620)));
          const frostDrawn=Boolean(fx.frostScene&&!reduce&&drawFrostLegendary(ctx,fx.frostScene,age*1000,fx.at,
            viewportW,viewportH,narrativeWantsHD(),Math.min(viewportW*.94,900),Math.min(viewportH*.76,600)));
          const edenDrawn=Boolean(fx.edenScene&&!reduce&&drawEdenLegendary(ctx,fx.edenScene,age*1000,fx.at,
            viewportW,viewportH,narrativeWantsHD(),Math.min(viewportW*.95,900),Math.min(viewportH*.77,620)));
          const summonQuality=(fx.greenScene||fx.frostScene||fx.edenScene)&&!narrativeWantsHD()?'low':qualityRef.current;
          const summonAge=!reduce&&fx.summon.duration?age*LEGENDARY_SUMMON_DURATION/fx.summon.duration:age;
          drawLegendarySummon(ctx, fx.summon, fx.image, fx.particles, fx.at, summonAge, viewportW, viewportH,
            summonQuality, reduce,greenDrawn||frostDrawn||edenDrawn);
        }
        for (let i = shifts.length - 1; i >= 0; i--) {
          const fx = shifts[i], age = nowMs - fx.start;
          const reduce = Boolean(reduceMotion?.matches);
          const key=fx.intoNight?'eva-dusk':'eva-dawn';
          if (age >= (fx.evangeline ? (reduce?evangelineShiftDuration(true):purpleNativeDuration(key,evangelineShiftDuration(false))) : fx.hydraQueen?(reduce?hydraQueenShiftDuration(true):greenLegendaryDuration(greenLegendaryShift(fx.intoNight),hydraQueenShiftDuration(false))):eresaShiftDuration(reduce))) { shifts.splice(i, 1); continue; }
          const at = getTargetCenter({ kind: 'MINION', instanceId: fx.instanceId });
          if (at && at.x > 0 && at.y > 0 && at.x < viewportW && at.y < viewportH) {
            const width=Math.min(viewportW*.85,viewportH*1.35,900);

            if(fx.evangeline && drawPurpleNative(ctx,key,age,at,{width,height:width*9/16},narrativeWantsHD(),reduce))continue;
            if(fx.hydraQueen&&!reduce) {
              const clip=greenLegendaryShift(fx.intoNight);
              const hd=narrativeWantsHD();
              const rendered=drawGreenLegendary(ctx,clip,age,at,viewportW,viewportH,hd,Math.min(viewportW*.90,690),Math.min(viewportH*.76,535));
              if(!rendered)drawHydraQueenShift(ctx,at,age,fx.intoNight,!hd,false,viewportW,viewportH);
              const form=fx.intoNight?'dec13-green-016':'dec13-green-015';
              drawGreenShiftEcho(ctx,prepareLegendaryImage(getLegendarySummon(form)?.url),form,at,age,
                greenLegendaryDuration(clip,hydraQueenShiftDuration(false)),viewportW,viewportH,!hd);
              continue;
            }
            (fx.evangeline ? drawEvangelineShift : fx.hydraQueen ? drawHydraQueenShift : drawEresaShift)(ctx, at, age, fx.intoNight,
              compactSpellFx || qualityRef.current === 'low', reduce, viewportW, viewportH);
          }
        }
        for(let i=ritualMarks.length-1;i>=0;i--){
          const mark=ritualMarks[i],reduce=Boolean(reduceMotion?.matches),t=(nowMs-mark.start)/(reduce?300:900);
          if(t>=1){ritualMarks.splice(i,1);continue;}
          if (!mark.at) {
            mark.at = getTargetCenter(mark.target)??(mark.slot===undefined?undefined:getSlotCenter(mark.side,mark.slot,'CREATURE')??undefined);
            mark.source = getSlotCenter(mark.side,0,'FIELD');
          }
          const at = mark.at;
          const source = mark.source;
          if(!at)continue;
          const ink=mark.target.kind==='HERO'?'#ffd388':'#fc7699',power=Math.sin(Math.PI*t);
          ctx.save();ctx.globalAlpha=power*.7;ctx.strokeStyle=ink;
          if(source&&!reduce){
            ctx.beginPath();ctx.moveTo(source.x,source.y);ctx.quadraticCurveTo((source.x+at.x)*.5,Math.min(source.y,at.y)-45,at.x,at.y);ctx.lineWidth=1.5;ctx.stroke();
          }
          ctx.beginPath();ctx.ellipse(at.x,at.y,12+t*30,7+t*16,0,0,Math.PI*2);ctx.lineWidth=2;ctx.stroke();ctx.restore();
        }
        drawGuardCrests(ctx, crests, qualityRef.current);
        for (let i = crests.length - 1; i >= 0; i--) {
          crests[i].age += dtSec;
          if (crests[i].age >= 0.46) crests.splice(i, 1);
        }
        // R6: Keep creature ATK/HP/Armor stat badges uncovered by 2D VFX (cached 120ms for zero layout thrash)
        clearStatBadges(ctx, { left: 0, top: 0, width: viewportW, height: viewportH }, nowMs);
        hadActiveFrame = true;
      } else if (hadActiveFrame) {
        ctx.clearRect(0, 0, viewportW, viewportH);
        hadActiveFrame = false;
      }

      if (hasWork() || hadActiveFrame) rafId = window.requestAnimationFrame(tick);
    };

    wakeRef.current = wake;
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onPointerDownSkip, { passive: true });
    wake();

    return () => {
      warmDisposed = true;
      clearTimeout(preloadArtworkTimer);
      if (warmDrainTimer !== null) clearTimeout(warmDrainTimer);
      warmQueue.length = 0;
      if (rafId !== undefined) window.cancelAnimationFrame(rafId);
      wakeRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onPointerDownSkip);
      window.removeEventListener('resize', updateViewport);
      resizeObserver?.disconnect();
      unsubscribe();
      unsubscribeGuard();
      unsubscribeSummons();
      engine.clear();
      engineRef.current = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 w-screen h-screen z-40"
    />
  );
}
