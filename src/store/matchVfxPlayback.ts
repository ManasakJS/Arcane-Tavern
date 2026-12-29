/**
 * Lazy-loaded Match VFX Event Playback Orchestrator.
 * Extracted out of useGameStore.ts so the initial Lobby bundle never downloads
 * 54+ card-specific VFX modules, sprite atlases, or Grok motion globs.
 */
import {planRedLiteSpell,redLiteTier} from '@/vfx/redLite';
import {JURASSIC_ID,planMillionYearEntry,planMillionYearResult,millionYearDuration} from '@/vfx/millionYearVfx';
import {GRAY_V2_CINEMATIC_IDS,GRAY_V2_CINEMATIC_REDUCED_MS} from '@/vfx/grayV2Cinematic';
import{MONUMENT_ID,monumentDuration,planMonumentEntry,planMonumentResult}from '@/vfx/heroicMonument';
import {MIDAS_CASTLE_ID,castleDuration,planMidasCastleEntry,planMidasCastleRoll} from '@/vfx/midasCastle';
import {EXCALIBUR_ID,EXCALIBUR_MS,EXCALIBUR_REDUCED_MS,planExcalibur} from '@/vfx/excalibur';
import {ROYAL_MOBILIZATION_ID,MOBILIZE_MS,MOBILIZE_REDUCED_MS} from '@/vfx/royalMobilization';
import {IMPERIAL_COMMAND_ID,IMPERIAL_MS,IMPERIAL_REDUCED_MS} from '@/vfx/imperialCommand';
import {UNCLOTHED_KING_ID,kingDuration,planUnclothedKing} from '@/vfx/unclothedKing';
import {NO_RETREAT_ID,NO_RETREAT_MS,NO_RETREAT_REDUCED_MS,noRetreatResult} from '@/vfx/noRetreat';
import {contractMarkAmount,planContractGain,planContractUse} from '@/vfx/bloodContract';
import {RESTLESS_DEAD_ID,RESTLESS_DEAD_MS,RESTLESS_DEAD_REDUCED_MS,planRestlessDead} from '@/vfx/restlessDead';
import {BLOOD_ARMY_ID,BLOOD_ARMY_MS,BLOOD_ARMY_REDUCED_MS,planBloodArmy} from '@/vfx/bloodArmy';
import {SKELETON_SWORD_ID,SKELETON_SWORD_MS,SKELETON_SWORD_REDUCED_MS,planSkeletonSword} from '@/vfx/skeletonSword';
import {VAMPIRE_MANOR_ID,manorDuration,planManorEntry,planManorResult} from '@/vfx/vampireManor';
import {NECROPOLIS_ID,necropolisDuration,planNecropolisEntry,planNecropolisTransfer} from '@/vfx/forgottenNecropolis';
import {SKELETON_ARMY_ID,SKELETON_ARMY_MS,SKELETON_ARMY_REDUCED_MS,planSkeletonArmy} from '@/vfx/skeletonArmy';
import {MADNESS_ID,madnessDuration,planMadness} from '@/vfx/madnessInfusion';
import {GARDEN_ID,GARDEN_ENTER_MS,GARDEN_TAP_MS,GARDEN_REDUCED_MS,gardenBankDelta,gardenTapResult,planGardenEntry,planGardenTap,planGardenBank} from '@/vfx/edenGarden';
import {TOFU_FAREWELL_ID,FAREWELL_MS,FAREWELL_REDUCED_MS,farewellResult} from '@/vfx/tofuFarewell';
import {EDEN_EDICT_ID,EDICT_MS,EDICT_REDUCED_MS,edictResult} from '@/vfx/edenEdict';
import {CATHEDRAL_JUDGMENT_ID,JUDGMENT_INTRO_MS,JUDGMENT_REDUCED_MS,judgmentLedger,isJudgmentHit,planJudgmentShot} from '@/vfx/cathedralJudgment';
import {WILD_WRATH_ID,WILD_WRATH_MS,WILD_WRATH_REDUCED_MS,wildWrathResult} from '@/vfx/wildWrath';
import {FOREST_WRATH_ID,WRATH_MS,WRATH_REDUCED_MS,forestWrathResult} from '@/vfx/forestWrath';
import { VAMPIRE_MANOR_MAID_ID } from '@/vfx/legendarySummon';
import {
  cancelActiveCutscene,
  actualCreatureFormCinematic,
  collectCreatureFormCinematics,
  creatureCinematicIdForEvent,
  hasPlayedGrokCreatureInBatch,
  markCutscenePlayedForEvent,
  playCardCutscene,
  shouldPlayCardCutscene,
  wasCutscenePlayedForEvent,
} from '@/vfx/cardCutscenes';
import { LEDGER_ID, LEDGER_ARMOR_MS, ledgerResolvedEvents } from '@/vfx/sevenCities';
import { TIME_DUEL_ID,TIME_DUEL_IMPACT_MS } from '@/vfx/timeDuel';
import { COSMIC_RESET_ID, planCosmicReset } from '@/vfx/cosmicReset';
import { TIME_FIELD_ID, isTimeFieldPhase, planTimeFieldImpact } from '@/vfx/timeField';
import { FOREST_RECLAIM_ID, FOREST_RECLAIM_IMPACT_MS } from '@/vfx/forestReclaim';
import { PRIMEVAL_FOREST_ID, PRIMEVAL_FOREST_IMPACT_MS } from '@/vfx/primevalForest';
import { SIN_JUDGE_ID, SIN_JUDGE_VERDICT_MS } from '@/vfx/sinJudge';
import { ARCANE_CODEX_ID, codexHandCardPoint, getNewCodexHandIds } from '@/vfx/arcaneCodex';
import { planResolvedSpellImpact, planSpellShowcase } from '@/vfx/spellShowcase';
import {allowLegendaryAnimation, isLegendaryTokenSummon, legendaryAnimationDelay} from '@/vfx/legendaryAnimationPolicy';
import {planGrayV2ResolvedCinematic} from '@/vfx/grayV2Cinematic';
import { HYDRA_GOD_SANCTUARY, planGreenSpell } from '@/vfx/greenSpellFx';
import { ARCANE_SPHERE_ID, ARCANE_SPHERE_IMPACT_MS } from '@/vfx/arcaneSphere';
import {HEDGEHOG_HAVEN_ID,HAVEN_MS,HAVEN_REDUCED_MS,havenResult,havenLacerations} from '@/vfx/hedgehogHaven';
import {ANCIENT_GROVE_ID,GROVE_MS,GROVE_REDUCED_MS,groveSummonEvents,planAncientGrove} from '@/vfx/ancientGrove';
import {ANIMAL_BARROW_ID,BARROW_MS,BARROW_REDUCED_MS,barrowResolutionEvents,planAnimalBarrow} from '@/vfx/animalBarrow';
import {WILD_GATHERING_ID,WILD_GATHERING_MS,WILD_GATHERING_REDUCED_MS} from '@/vfx/wildGathering';
import {NATURAL_SELECTION_ID,NATURAL_SELECTION_MS,NATURAL_SELECTION_REDUCED_MS,selectionResults} from '@/vfx/naturalSelection';
import {FROSTWATER_ID,FROSTWATER_FIRST_MS,FROSTWATER_FLIGHT_MS,planFrostwaterStrike} from '@/vfx/frostwaterSwords';
import {HELL_SUN_ID,HELL_SUN_MS,HELL_SUN_REDUCED_MS} from '@/vfx/hellSun';
import {INFERNAL_PILLARS_ID,INFERNAL_PILLAR_RISE_MS,planInfernalPillar} from '@/vfx/infernalPillars';
import {SOLAR_WALL_ID,SOLAR_WALL_MS,SOLAR_WALL_REDUCED_MS,planSolarWallPenalty} from '@/vfx/solarWall';
import { FATE_SUN_ID,FATE_SUN_MS,FATE_SUN_REDUCED_MS,FATE_SUN_LAND_MS,planFateSun } from '@/vfx/fateOfSun';
import { SUN_DICE_ID, SUN_DICE_MS, SUN_DICE_REDUCED_MS, SUN_DICE_LAND_MS, planSunDiceRoll } from '@/vfx/sunDice';
import { DOOM_EXILE_VISUAL_MS, DOOM_SPELL_ID } from '@/vfx/doomBlackHole';
import { PURPLE_BLACK_HOLE_EXILE_VISUAL_MS } from '@/vfx/purpleBlackHole';
import { PURPLE_BLACK_HOLE } from '@/vfx/purpleManorCinematics';
import { GRAY_CLAW_ID, planGrayClawImpact } from '@/vfx/grayTimeSpellFx';
import {STARS_ID,flightMs} from '@/vfx/sevenFallingStars';
import {
  findCardDef,
  getOpponentId,
} from '@/engine';
import type {
  GameEvent,
  GameState,
  ManaColor,
  MinionInstance,
  PlayerId,
  StatusKind,
  TargetRef,
} from '@/engine';
import { TIME_DRAGON } from '@/components/grayTimeIds';
import { sfx } from '@/audio/sfx';
import {
  getBoardSideCenter,
  getDeckCenter,
  getFieldCenter,
  getGraveyardCenter,
  getLandCenter,
  getMatchClockCenter,
  getSlotCenter,
  getTargetCenter,
  reactToCardHit,
  reactToHeroHit,
  resolveCardVfxElement,
  vfxBus,
  vfxClock,
  type VfxElement,
} from '@/vfx';
import type { FloatingIndicator, GameStoreState } from './useGameStore';

export { cancelActiveCutscene };

export interface MatchVfxPlaybackContext {
  get: () => GameStoreState;
  set: (
    partial:
      | Partial<GameStoreState>
      | ((state: GameStoreState) => Partial<GameStoreState>),
  ) => void;
  isSessionActive: (sessionId: number) => boolean;
  isInstantMode: () => boolean;
  isOpponentRevealPinned: () => boolean;
  setOpponentRevealExpired: (expired: boolean) => void;
  nextAoePulseSeq: () => number;
  getAoePulseSeq: () => number;
  buffedMinionSeq: Map<string, number>;
  getOnOnlineMatchEnded: () => (() => void) | undefined;
  scheduleTimeout: (fn: () => void, delayMs: number, sessionId: number) => ReturnType<typeof setTimeout>;
  sleepForSession: (ms: number, sessionId: number) => Promise<boolean>;
  pushFloatingIndicator: (indicator: FloatingIndicator, sessionId: number) => void;
  triggerEmote: (playerId: PlayerId, text: string, sessionId: number, playSound?: boolean) => void;
  applyVisualEventToDisplayState: (
    current: GameState,
    event: GameEvent,
    finalState: GameState,
  ) => GameState;
  findMinionOnAnyBoard: (state: GameState, instanceId: string) => MinionInstance | undefined;
  pruneHoveredCard: (
    hovered: GameStoreState['hoveredCard'],
    state: GameState,
  ) => GameStoreState['hoveredCard'];
  pruneInspectedCard: (
    inspected: GameStoreState['inspectedCard'],
    state: GameState,
  ) => GameStoreState['inspectedCard'];
}

function getEventDurationMs(event: GameEvent): number {
  switch (event.type) {
    case 'KING_MANA_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return kingDuration(event.mode,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'MILLION_YEAR_RESOLVED':
      if(typeof document==='undefined'||document.hidden||event.mode==='threshold'||event.mode==='start')return 0;
      return millionYearDuration(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'MONUMENT_VFX':
      if(event.mode==='point'||event.mode==='double'||typeof document==='undefined'||document.hidden)return 0;
      return monumentDuration(event.mode,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'MIDAS_CASTLE_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return castleDuration('roll',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'RESTLESS_DEAD_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?RESTLESS_DEAD_REDUCED_MS:RESTLESS_DEAD_MS;
    case 'BLOOD_ARMY_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?BLOOD_ARMY_REDUCED_MS:BLOOD_ARMY_MS;
    case 'SKELETON_SWORD_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SKELETON_SWORD_REDUCED_MS:SKELETON_SWORD_MS;
    case 'VAMPIRE_MANOR_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return manorDuration(event.choice,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'NECROPOLIS_ZONE_TRANSFER':
      if(typeof document==='undefined'||document.hidden||event.count===0)return 0;
      return event.mode==='recycle'?necropolisDuration(event.mode,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches):0;
    case 'SKELETON_ARMY_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SKELETON_ARMY_REDUCED_MS:SKELETON_ARMY_MS;
    case 'MADNESS_INFUSION_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return madnessDuration(event.outcome,!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    case 'FROSTWATER_SWORD_STRUCK':
      if(typeof document==='undefined'||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 0;
      return event.index===0?FROSTWATER_FIRST_MS:FROSTWATER_FLIGHT_MS;
    case 'INFERNAL_PILLAR_ERUPTED':
      if(typeof document==='undefined'||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 0;
      return INFERNAL_PILLAR_RISE_MS;
    case 'FATE_SUN_RESOLVED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?FATE_SUN_REDUCED_MS:FATE_SUN_MS;
    case 'SUN_DICE_ROLLED':
      if(typeof document==='undefined'||document.hidden)return 0;
      return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SUN_DICE_REDUCED_MS:SUN_DICE_MS;

    case 'COMBAT_STRIKE':
      return 210;
    case 'ATTACK_DECLARED':
      return 230;
    case 'DAMAGE_DEALT':
      return 200;
    case 'HEALING_DONE':
      return 200;
    case 'ARMOR_GAINED':
      return 150;
    case 'STATUS_APPLIED':
      return 140;
    case 'STATUS_TRIGGERED':
      return 180;
    case 'COMBAT_WEAR_APPLIED':
      return 100;
    case 'MINION_BUFFED':
      return 220;
    case 'MINION_SUMMONED':
      return 200;
    case 'FIELD_PLAYED':
      if(event.cardId===JURASSIC_ID){if(typeof document==='undefined'||document.hidden)return 0;return millionYearDuration(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===MONUMENT_ID){if(typeof document==='undefined'||document.hidden)return 0;return monumentDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===MIDAS_CASTLE_ID){if(typeof document==='undefined'||document.hidden)return 0;return castleDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===VAMPIRE_MANOR_ID){if(typeof document==='undefined'||document.hidden)return 0;return manorDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===NECROPOLIS_ID){if(typeof document==='undefined'||document.hidden)return 0;return necropolisDuration('enter',!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);}
      if(event.cardId===GARDEN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?GARDEN_REDUCED_MS:GARDEN_ENTER_MS;}
      return 240;
    case 'ABILITY_ACTIVATED':
      if(event.cardId===GARDEN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?GARDEN_REDUCED_MS:GARDEN_TAP_MS;}
      return 200;
    case 'FINAL_TRIGGER_FIRED':
      return 240;
    case 'CREATURE_PHASED_OUT':
    case 'CREATURE_PHASED_IN':
      return 220;
    case 'RESOURCE_USED':
      return 190;
    case 'STATUS_EVOLVED':
    case 'POISON_LETHAL':
      return 220;
    case 'TIME_OF_DAY_CHANGED':
      return 380;
    case 'TURN_MANA_PICKED':
      return 120;
    case 'METEOR_IMPACT':
      return 450;
    case 'SCHEDULED_SPELL_IMPACT':
      if(event.cardId===EXCALIBUR_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?EXCALIBUR_REDUCED_MS:EXCALIBUR_MS;}
      return event.cardId === GRAY_CLAW_ID ? 240 : 0;
    case 'SPELL_CAST':
      if(GRAY_V2_CINEMATIC_IDS.has(event.cardId)){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?GRAY_V2_CINEMATIC_REDUCED_MS:2100;}
      if(event.cardId===TOFU_FAREWELL_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?FAREWELL_REDUCED_MS:FAREWELL_MS;}
      if(event.cardId===EDEN_EDICT_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?EDICT_REDUCED_MS:EDICT_MS;}
      if(event.cardId===CATHEDRAL_JUDGMENT_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?JUDGMENT_REDUCED_MS:JUDGMENT_INTRO_MS;}
      if(event.cardId===ROYAL_MOBILIZATION_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?MOBILIZE_REDUCED_MS:MOBILIZE_MS;}
      if(event.cardId===IMPERIAL_COMMAND_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?IMPERIAL_REDUCED_MS:IMPERIAL_MS;}
      if(event.cardId===NO_RETREAT_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?NO_RETREAT_REDUCED_MS:NO_RETREAT_MS;}
      if(event.cardId===WILD_WRATH_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?WILD_WRATH_REDUCED_MS:WILD_WRATH_MS;}
      if(event.cardId===FOREST_WRATH_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?WRATH_REDUCED_MS:WRATH_MS;}
      if(event.cardId===HEDGEHOG_HAVEN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?HAVEN_REDUCED_MS:HAVEN_MS;}
      if(event.cardId===WILD_GATHERING_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?WILD_GATHERING_REDUCED_MS:WILD_GATHERING_MS;}
      if(event.cardId===NATURAL_SELECTION_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?NATURAL_SELECTION_REDUCED_MS:NATURAL_SELECTION_MS;}
      if(event.cardId===HELL_SUN_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?HELL_SUN_REDUCED_MS:HELL_SUN_MS;}
      if(event.cardId===SOLAR_WALL_ID){if(typeof document==='undefined'||document.hidden)return 0;return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?SOLAR_WALL_REDUCED_MS:SOLAR_WALL_MS;}
      if (typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        if(event.cardId===PURPLE_BLACK_HOLE) return PURPLE_BLACK_HOLE_EXILE_VISUAL_MS;
        if(event.cardId===ARCANE_SPHERE_ID) return ARCANE_SPHERE_IMPACT_MS;
        if(event.cardId===LEDGER_ID)return LEDGER_ARMOR_MS;
        if(event.cardId===TIME_DUEL_ID)return TIME_DUEL_IMPACT_MS;
        if(event.cardId===FOREST_RECLAIM_ID) return FOREST_RECLAIM_IMPACT_MS;
        if(event.cardId===PRIMEVAL_FOREST_ID) return PRIMEVAL_FOREST_IMPACT_MS;
        if(event.cardId===SIN_JUDGE_ID) return SIN_JUDGE_VERDICT_MS;
      }
      return event.cardId === DOOM_SPELL_ID ? DOOM_EXILE_VISUAL_MS : 220;
    case 'BATTLECRY_TRIGGERED':
      return event.cardId === 'inferno_hellkite' ||
        event.cardId === 'leviathan_tempest'
        ? 220
        : 0;
    case 'CREATURE_BOUNCED':
      return 220;
    case 'CREATURE_TAPPED':
      return 90;
    case 'BLOCKERS_CONFIRMED':
      return 220;
    case 'MINION_DIED':
      return 220;
    case 'TURN_STARTED':
      return 460;
    case 'CARD_BURNED':
      return 380;
    case 'FATIGUE_DAMAGE':
      return 300;
    case 'CARD_DRAWN':
      return 110;
    case 'GAME_OVER':
      return 300;
    default:
      return 0;
  }
}

const AOE_SPELL_IDS = new Set([
  'flame_sweep',
  'volcanic_burst',
  'meteor_cataclysm',
  'toxic_spore_burst',
  'wild_heart_infusion',
]);

export async function runMatchEventQueue(
  ctx: MatchVfxPlaybackContext,
  beforeState: GameState,
  finalState: GameState,
  events: GameEvent[],
  sessionId: number,
): Promise<void> {
    let visualState = ctx.get().displayState ?? beforeState;
    let starIndex=0,judgmentIndex=0;
    const judgmentHits=events.filter(isJudgmentHit).length;
    const barrowMarks=barrowResolutionEvents(beforeState,events);
    const groveMarks=groveSummonEvents(beforeState,events);
    const havenHits=havenLacerations(beforeState,events);
    const restlessSources=new Set(events.flatMap(e=>e.type==='RESTLESS_DEAD_RESOLVED'?[e.instanceId]:[]));
    const bloodArmySources=new Set(events.flatMap(e=>e.type==='BLOOD_ARMY_RESOLVED'?[e.instanceId]:[]));
    const armySources=new Set(events.flatMap(e=>e.type==='SKELETON_ARMY_RESOLVED'?[e.instanceId]:[]));
    const madnessSources=new Set(events.flatMap(e=>e.type==='MADNESS_INFUSION_RESOLVED'?[e.instanceId]:[]));
    const frostwaterSources=new Set(events.flatMap(e=>e.type==='FROSTWATER_SWORD_STRUCK'?[e.instanceId]:[]));
    const frostwaterStatusIds=new Set(events.flatMap(e=>e.type==='FROSTWATER_SWORD_STRUCK'&&e.statusEventId?[e.statusEventId]:[]));
    const pillarSources=new Set(events.flatMap(e=>e.type==='INFERNAL_PILLAR_ERUPTED'?[e.instanceId]:[]));
    const fieldPhases=events.filter(isTimeFieldPhase);
    const ledgerArmor = new Map<string, boolean>();
    for (const cast of events) if (cast.type==='SPELL_CAST' && cast.cardId===LEDGER_ID) {
      const {armor}=ledgerResolvedEvents(cast,events);
      armor.forEach((mark,i)=>ledgerArmor.set(mark.id,i===0 && armor.length===2 &&
        events[events.findIndex(e=>e.id===mark.id)+1]?.id===armor[1].id));
    }

    // Polished 4-stage 3D status pipelines (currently 'freeze' & 'wet') own their own launch/impact visuals —
    // suppress overlapping legacy PROJECTILE (and BLUE resource IMPACT_BURST) targeting the same unit in this batch.
    const POLISHED_STATUS_VFX = new Set<StatusKind>(['freeze', 'wet', 'burn']);
    const targetKeyOf = (ref: TargetRef): string =>
      ref.kind === 'HERO' ? `HERO:${ref.playerId}` : `MINION:${ref.instanceId}`;
    const polishedStatusTargetKeys = new Set<string>();
    for (const ev of events) {
      if (ev.type === 'STATUS_APPLIED' && POLISHED_STATUS_VFX.has(ev.status)) {
        polishedStatusTargetKeys.add(targetKeyOf(ev.target));
      }
    }

    // Detect AoE Freeze (>= 3 minions frozen in one action) -> upgrade to unified 4-Stage Full-Board Blizzard Freeze!
    const batchFreezeEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'STATUS_APPLIED' }> =>
        e.type === 'STATUS_APPLIED' && e.status === 'freeze' && e.target.kind === 'MINION' && !frostwaterStatusIds.has(e.id),
    );
    const batchFreezeEventIds = new Set<string>();
    const batchFreezeTargetIds: string[] = [];
    let blizzardSide: PlayerId | 'BOTH' = 'ai';
    let blizzardEmitted = false;
    if (batchFreezeEvents.length >= 3) {
      let hitsAi = false;
      let hitsPlayer = false;
      for (const fe of batchFreezeEvents) {
        batchFreezeEventIds.add(fe.id);
        if (fe.target.kind === 'MINION') {
          batchFreezeTargetIds.push(fe.target.instanceId);
          const m =
            ctx.findMinionOnAnyBoard(beforeState, fe.target.instanceId) ??
            ctx.findMinionOnAnyBoard(finalState, fe.target.instanceId);
          if (m?.ownerId === 'ai') hitsAi = true;
          else if (m?.ownerId === 'player') hitsPlayer = true;
        }
      }
      blizzardSide = hitsAi && hitsPlayer ? 'BOTH' : hitsPlayer ? 'player' : 'ai';
    }

    // Detect AoE Wet (>= 3 minions soaked in one action) -> upgrade to unified 4-Stage Full-Board Wet Deluge!
    const batchWetEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'STATUS_APPLIED' }> =>
        e.type === 'STATUS_APPLIED' && e.status === 'wet' && e.target.kind === 'MINION' && !frostwaterStatusIds.has(e.id),
    );
    const batchWetEventIds = new Set<string>();
    const batchWetTargetIds: string[] = [];
    let delugeSide: PlayerId | 'BOTH' = 'ai';
    let delugeEmitted = false;
    if (batchWetEvents.length >= 3) {
      let hitsAi = false;
      let hitsPlayer = false;
      for (const we of batchWetEvents) {
        batchWetEventIds.add(we.id);
        if (we.target.kind === 'MINION') {
          batchWetTargetIds.push(we.target.instanceId);
          const m =
            ctx.findMinionOnAnyBoard(beforeState, we.target.instanceId) ??
            ctx.findMinionOnAnyBoard(finalState, we.target.instanceId);
          if (m?.ownerId === 'ai') hitsAi = true;
          else if (m?.ownerId === 'player') hitsPlayer = true;
        }
      }
      delugeSide = hitsAi && hitsPlayer ? 'BOTH' : hitsPlayer ? 'player' : 'ai';
    }

    // Detect AoE Burn (>= 3 minions burned in one action) -> upgrade to unified 4-Stage Full-Board Inferno Burn!
    const batchBurnEvents = events.filter(
      (e): e is Extract<GameEvent, { type: 'STATUS_APPLIED' }> =>
        e.type === 'STATUS_APPLIED' && e.status === 'burn' && e.target.kind === 'MINION',
    );
    const batchBurnEventIds = new Set<string>();
    const batchBurnTargetIds: string[] = [];
    let infernoSide: PlayerId | 'BOTH' = 'ai';
    let infernoEmitted = false;
    const hasInfernoBurnInBatch = batchBurnEvents.length >= 3;
    if (hasInfernoBurnInBatch) {
      let hitsAi = false;
      let hitsPlayer = false;
      for (const be of batchBurnEvents) {
        batchBurnEventIds.add(be.id);
        if (be.target.kind === 'MINION') {
          batchBurnTargetIds.push(be.target.instanceId);
          const m =
            ctx.findMinionOnAnyBoard(beforeState, be.target.instanceId) ??
            ctx.findMinionOnAnyBoard(finalState, be.target.instanceId);
          if (m?.ownerId === 'ai') hitsAi = true;
          else if (m?.ownerId === 'player') hitsPlayer = true;
        }
      }
      infernoSide = hitsAi && hitsPlayer ? 'BOTH' : hitsPlayer ? 'player' : 'ai';
    }

    const playedCreatureCutscenes = new Set<string>();
    const priorChoice=beforeState.pendingBoardKeepChoice;
    const choiceCard=priorChoice?.casterCardId?findCardDef(priorChoice.casterCardId):undefined;
    const redChoice=priorChoice&&choiceCard&&redLiteTier(choiceCard)&&
      finalState.pendingBoardKeepChoice?.sourceInstanceId!==priorChoice.sourceInstanceId&&
      !events.some(e=>e.type==='SPELL_CAST'&&e.instanceId===priorChoice.sourceInstanceId)
      ?{priorChoice,choiceCard}:undefined;
    try {
      if(redChoice&&events.length){
        const mark=redChoice.priorChoice;
        const cues=planRedLiteSpell(redChoice.choiceCard,{
          id:'red-resolution-'+events[0].id,type:'SPELL_CAST',playerId:mark.casterId,
          cardId:redChoice.choiceCard.id,instanceId:mark.sourceInstanceId,
        },{
          hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
          target:getTargetCenter,slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
          board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:410}:null;},
          draw:side=>{const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return r&&r.width>0&&r.height>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;},
          graveyard:getGraveyardCenter,
        },events,true);
        if(cues?.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
      }
      for (const event of events) {
        if (!ctx.isSessionActive(sessionId)) return;

        let starFlight=false,barrowDuration=0;
        const allowLegendary=(cardId:string)=>allowLegendaryAnimation(ctx.get().settings.disableLegendaryAnimations,cardId);
        const grove=groveMarks.get(event.id);
        if(grove&&typeof document!=='undefined'&&!document.hidden){
          const cue=planAncientGrove(grove,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),graveyard:getGraveyardCenter,slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
            board:side=>{const a=getSlotCenter(side,0,'CREATURE'),b=getSlotCenter(side,6,'CREATURE');if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)*7/6};const p=getBoardSideCenter(side);return p?{...p,width:410}:null;},
            resource:side=>{if(side==='player'){const r=document.querySelector('[data-resource-color=GREEN]')?.getBoundingClientRect();if(r&&r.width>0&&r.height>0)return {x:r.left+r.width/2,y:r.top+r.height/2};}return getGraveyardCenter(side)??getTargetCenter({kind:'HERO',playerId:side});}});
          if(cue){vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});if(allowLegendary(ANCIENT_GROVE_ID)){const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);if(!reduced){sfx.play('tap');ctx.scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.18);},2620,sessionId);}if(!await ctx.sleepForSession(reduced?GROVE_REDUCED_MS:GROVE_MS,sessionId))return;}}
        }
        const barrow=barrowMarks.get(event.id);
        if(barrow&&typeof document!=='undefined'&&!document.hidden){
          const cue=planAnimalBarrow(barrow,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),graveyard:getGraveyardCenter,
            board:side=>{const a=getSlotCenter(side,0,'CREATURE'),b=getSlotCenter(side,6,'CREATURE');if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)*7/6};const p=getBoardSideCenter(side);return p?{...p,width:410}:null;},
            draw:side=>{const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return r&&r.width>0&&r.height>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;}});
          if(cue){vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});if(allowLegendary(ANIMAL_BARROW_ID)){const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);barrowDuration=reduced?BARROW_REDUCED_MS:BARROW_MS;if(!reduced){sfx.play('tap');ctx.scheduleTimeout(()=>sfx.play('draw'),2040,sessionId);}}}
        }
        if(event.type==='SPELL_CAST'&&event.cardId===STARS_ID)starIndex=0;
        if(event.type==='DAMAGE_DEALT'&&event.sourceCardId===STARS_ID&&allowLegendary(STARS_ID)&&!ctx.isInstantMode()&&
            typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
          const at=getTargetCenter(event.target);
          const index=starIndex++%7;
          if(at){
            vfxBus.emit({type:'FALLING_STAR',at,index});
            if(!await ctx.sleepForSession(flightMs(index),sessionId))return;
            starFlight=true;
          }
        }
        if(isJudgmentHit(event)&&allowLegendary(CATHEDRAL_JUDGMENT_ID)&&typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
          const own=getBoardSideCenter('player'),foe=getBoardSideCenter('ai'),origin=own&&foe?{x:(own.x+foe.x)/2,y:(own.y+foe.y)/2}:{x:window.innerWidth/2,y:window.innerHeight/2};
          const cue=planJudgmentShot(event,getTargetCenter(event.target),origin,judgmentHits,judgmentIndex++);
          if(cue?.judgmentShot){vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});if(!await ctx.sleepForSession(cue.judgmentShot.flight,sessionId))return;starFlight=true;}
        }
        const prevVisualState = visualState;
        if(event===fieldPhases[0]){
          // Read positions before removing any creature from the displayed board.
          const cue=planTimeFieldImpact(fieldPhases,{
            target:getTargetCenter,
            board:side=>{
              const a=getSlotCenter(side,0,'CREATURE'), b=getSlotCenter(side,6,'CREATURE');
              if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)*7/6};
              const p=getBoardSideCenter(side);
              return p?{...p,width:410}:null;
            },
          });
          if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
        }
        const preTargetCenter =
          event.type === 'MINION_DIED' || event.type === 'CREATURE_BOUNCED'
            ? getTargetCenter({ kind: 'MINION', instanceId: event.instanceId })
            : null;

        // Fullscreen Legendary video cutscene (when registered & enabled):
        // Awaits completion/skip before committing the summon & ETB damage/status VFX to the board.
        if ((event.type === 'MINION_SUMMONED' || event.type === 'TIME_DRAGON_AWAKENED') && !isLegendaryTokenSummon(event)) {
          const baseCinematicId = creatureCinematicIdForEvent(event)!;
          const cinematicId = event.type==='MINION_SUMMONED'
            ? actualCreatureFormCinematic(event.cardId,ctx.findMinionOnAnyBoard(finalState,event.instanceId)?.cardId) ?? baseCinematicId
            : baseCinematicId;
          const reducedMotion =
            typeof window !== 'undefined' &&
            Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
          const documentHidden = typeof document !== 'undefined' && document.hidden;
          if (hasPlayedGrokCreatureInBatch(cinematicId, playedCreatureCutscenes)) {
            markCutscenePlayedForEvent(event.id);
          } else if (
            shouldPlayCardCutscene(cinematicId, {
              vfxPreset: ctx.get().settings.vfxPreset,
              disableLegendaryAnimations:ctx.get().settings.disableLegendaryAnimations,
              reducedMotion,
              instantMode: ctx.isInstantMode(),
              documentHidden,
            })
          ) {
            const cutsceneRes = await playCardCutscene({
              cardId: cinematicId,
              playerId: event.playerId,
              instanceId: event.instanceId,
            });
            if (!ctx.isSessionActive(sessionId)) return;
            if (cutsceneRes.status !== 'fallback') {
              playedCreatureCutscenes.add(cinematicId);
              markCutscenePlayedForEvent(event.id);
            }
          }
        }

        visualState = ctx.applyVisualEventToDisplayState(visualState, event, finalState);

        ctx.set((state) => ({
          activeEvent: event,
          displayState: visualState,
          hoveredCard: ctx.pruneHoveredCard(state.hoveredCard, visualState),
          inspectedCard: ctx.pruneInspectedCard(state.inspectedCard, visualState),
        }));

        switch (event.type) {
          case 'TURN_STARTED': {
            sfx.play('turn_start');
            const bannerId = `banner_${event.id}`;
            const isPlayer = event.activePlayer === 'player';
            ctx.set({
              turnBanner: {
                id: bannerId,
                text: isPlayer ? 'เทิร์นของคุณ' : 'เทิร์นคู่ต่อสู้',
                subtext: isPlayer
                  ? 'Your Turn'
                  : ctx.get().gameMode === 'ONLINE'
                    ? 'Opponent Turn'
                    : 'AI Turn',
                playerId: event.activePlayer,
              },
            });
            ctx.scheduleTimeout(
              () => {
                ctx.set((state) =>
                  state.turnBanner?.id === bannerId ? { turnBanner: null } : {}
                );
              },
              1050,
              sessionId
            );
            break;
          }
          case 'TURN_MANA_PICKED': {
            sfx.play('land_tap');
            const landCenter =
              getLandCenter(event.color, event.playerId) ??
              getBoardSideCenter(event.playerId);
            if (landCenter) {
              vfxBus.emit({
                type: 'LAND_TAP_SHIMMER',
                at: landCenter,
                color: event.color,
              });
            }
            break;
          }
          case 'TIME_DRAGON_AWAKENED':
            sfx.play('play_spell','GRAY',TIME_DRAGON,'cast');
            break;
          case 'TIME_OF_DAY_CHANGED': {
            sfx.play(event.to === 'DAY' ? 'day_shift' : 'night_shift');
            vfxBus.emit({ type: 'DAY_NIGHT_SHIFT', to: event.to });
            break;
          }
          case 'CARD_DRAWN':
            sfx.play('draw');
            break;
          case 'CARD_BURNED': {
            sfx.play('damage');
            const burnCenter =
              getBoardSideCenter(event.playerId) ?? {
                x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                y: event.playerId === 'player' ? 540 : 140,
              };
            vfxBus.emit({ type: 'CARD_BURN', at: burnCenter });
            const alertId = `burn_${event.id}`;
            ctx.set({
              burnedCardAlert: {
                id: alertId,
                playerId: event.playerId,
                cardId: event.cardId,
              },
            });
            ctx.scheduleTimeout(
              () => {
                ctx.set((state) =>
                  state.burnedCardAlert?.id === alertId ? { burnedCardAlert: null } : {}
                );
              },
              1600,
              sessionId
            );
            break;
          }
          case 'FATIGUE_DAMAGE': {
            sfx.play('damage');
            const fatigueAt = getTargetCenter({ kind: 'HERO', playerId: event.playerId });
            if (fatigueAt) {
              vfxBus.emit({
                type: 'IMPACT_BURST',
                at: fatigueAt,
                element: 'shadow',
                intensity: event.amount >= 5 ? 'heavy' : event.amount >= 3 ? 'medium' : 'light',
              });
            }
            ctx.pushFloatingIndicator(
              {
                id: `dmg_${event.id}`,
                target: { kind: 'HERO', playerId: event.playerId },
                amount: event.amount,
                kind: 'damage',
              },
              sessionId
            );
            break;
          }
          case 'CARD_PLAYED': {
            // A5: Subtle mana-spend wisps from mana tray to played card/board (<= 300ms, 2D only)
            if (event.manaSpent > 0) {
              const playedDef = findCardDef(event.cardId);
              const manaColor: ManaColor =
                playedDef && playedDef.color !== 'COLORLESS' && playedDef.color !== 'MULTI'
                  ? playedDef.color
                  : prevVisualState.players[event.playerId].hero.color;
              const manaOrigin = getLandCenter(manaColor, event.playerId);
              const dest = getBoardSideCenter(event.playerId);
              if (manaOrigin && dest) {
                vfxBus.emit({
                  type: 'MANA_SPEND',
                  from: manaOrigin,
                  to: dest,
                  color: manaColor,
                });
              }
            }
            if (event.playerId === 'ai') {
              const revealId = event.id;
              ctx.setOpponentRevealExpired(false);
              ctx.set({
                opponentRevealCard: {
                  id: revealId,
                  cardId: event.cardId,
                  manaSpent: event.manaSpent,
                },
              });
              ctx.scheduleTimeout(
                () => {
                  if (ctx.get().opponentRevealCard?.id !== revealId) return;
                  ctx.setOpponentRevealExpired(true);
                  if (!ctx.isOpponentRevealPinned()) {
                    ctx.set({ opponentRevealCard: null });
                  }
                },
                1400,
                sessionId
              );
            }
            break;
          }
          case 'MINION_SUMMONED': {
            sfx.play('play_minion');
            const element = event.cardId === VAMPIRE_MANOR_MAID_ID ? 'shadow' : 'gold';
            const summonedDef = findCardDef(event.cardId);
            if (!isLegendaryTokenSummon(event) && (summonedDef?.rarity === 'LEGENDARY' || event.cardId === VAMPIRE_MANOR_MAID_ID)) {
              if (!wasCutscenePlayedForEvent(event.id)) {
                sfx.playLegendarySummon(event.cardId);
              }
              const emitLegendaryVfx = () => {
                if (!ctx.isSessionActive(sessionId)) return;
                const pos =
                  getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
                  getSlotCenter(event.playerId, event.slotIndex, 'CREATURE') ??
                  getBoardSideCenter(event.playerId);
                if (pos) {
                  vfxBus.emit({ type: 'BUFF_RING', at: pos, element, isLegendary: true });
                  vfxBus.emit({
                    type: 'IMPACT_BURST',
                    at: pos,
                    element,
                    intensity: 'medium',
                  });
                }
              };
              if (typeof requestAnimationFrame !== 'undefined') {
                requestAnimationFrame(emitLegendaryVfx);
              } else {
                emitLegendaryVfx();
              }
            }
            break;
          }
          case 'FIELD_PLAYED': {
            sfx.play('field_play');
            if(event.cardId===JURASSIC_ID){const cue=planMillionYearEntry(event,{board:side=>{const at=getBoardSideCenter(side);return {x:at?.x??window.innerWidth/2,y:at?.y??window.innerHeight*(side==='player'?.72:.28),width:Math.min(window.innerWidth*.78,720)};},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),graveyard:getGraveyardCenter,deck:getDeckCenter,draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;}
            if(event.cardId===MONUMENT_ID){const cue=planMonumentEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;}
            if(event.cardId===MIDAS_CASTLE_ID){const cue=planMidasCastleEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;}
            if(event.cardId===VAMPIRE_MANOR_ID){
              const cue=planManorEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===NECROPOLIS_ID){
              const cue=planNecropolisEntry(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===GARDEN_ID){
              const cue=planGardenEntry(event,{board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD')});
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===HYDRA_GOD_SANCTUARY){
              const cues=planGreenSpell(event,{
                hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
                board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:380}:null;},
                target:getTargetCenter,
                slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
                field:getFieldCenter,
              },events);
              if(cues?.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
            }
            break;
          }
          case 'ABILITY_ACTIVATED': {
            if(event.cardId===MONUMENT_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===MIDAS_CASTLE_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===VAMPIRE_MANOR_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===NECROPOLIS_ID&&event.sourceKind==='FIELD'){sfx.play('tap');break;}
            if(event.cardId===GARDEN_ID&&event.sourceKind==='FIELD'){
              sfx.play('tap');const result=gardenTapResult(prevVisualState,finalState,event,events);
              const cue=result&&planGardenTap(event,{board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),gardenHand:marks=>marks.flatMap(mark=>{const at=codexHandCardPoint(mark.instanceId);return at?[{at,amount:mark.amount}]:[];})},result);
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            if(event.cardId===TIME_DRAGON){sfx.play('tap');break;}
            const abCard = findCardDef(event.cardId);
            sfx.play('play_spell', abCard?.color);
            const abElement = resolveCardVfxElement(event.cardId);
            const from =
              event.sourceKind === 'FIELD'
                ? (getFieldCenter(event.instanceId) ?? getBoardSideCenter(event.playerId))
                : (getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
                  getBoardSideCenter(event.playerId));
            const to = event.target ? getTargetCenter(event.target) : null;
            const skipLegacyProj = Boolean(event.target && polishedStatusTargetKeys.has(targetKeyOf(event.target)));
            if (from && to && !skipLegacyProj) {
              vfxBus.emit({
                type: 'PROJECTILE',
                from,
                to,
                element: abElement,
                durationMs: 190,
              });
            } else if (from && !skipLegacyProj) {
              vfxBus.emit({ type: 'BUFF_RING', at: from, element: abElement });
            }
            break;
          }
          case 'FINAL_TRIGGER_FIRED': {
            sfx.play('final_trigger', undefined, event.cardId, 'final');
            const pos =
              getTargetCenter({ kind: 'MINION', instanceId: event.sourceInstanceId }) ??
              getBoardSideCenter(event.playerId);
            if (pos) {
              vfxBus.emit({
                type: 'REANIMATE_RISE',
                at: pos,
                element: resolveCardVfxElement(event.cardId),
              });
            }
            break;
          }
          case 'CREATURE_PHASED_OUT':
          case 'CREATURE_PHASED_IN': {
            if(isTimeFieldPhase(event)&&event!==fieldPhases[0])break;
            sfx.play('phase_out');
            if(isTimeFieldPhase(event))break;
            const pos =
              getTargetCenter({ kind: 'MINION', instanceId: event.instanceId }) ??
              getBoardSideCenter(event.ownerId);
            if (pos) {
              vfxBus.emit({ type: 'BUFF_RING', at: pos, element: 'temporal' });
            }
            break;
          }
          case 'RESOURCE_GAINED': {
            const cue=planContractGain(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'RESOURCE_USED': {
            sfx.play('resource_use');
            const contractApplied=contractMarkAmount(event,prevVisualState,events);
            if(contractApplied!==null){
              const cue=planContractUse(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter},contractApplied);
              if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
            }
            const heroPos = getTargetCenter({ kind: 'HERO', playerId: event.playerId });
            const to = event.target ? getTargetCenter(event.target) : heroPos;
            if (to) {
              if (event.removedByOpponent) {
                vfxBus.emit({ type: 'IMPACT_BURST', at: to, element: 'shadow', intensity: 'light' });
              } else if (event.color === 'RED') {
                // Flame resource deals hostile damage / burn — emit fire projectile + impact burst, never BUFF_RING
                if (heroPos) {
                  vfxBus.emit({ type: 'PROJECTILE', from: heroPos, to, element: 'fire', durationMs: 240 });
                }
                vfxBus.emit({ type: 'IMPACT_BURST', at: to, element: 'fire', intensity: 'medium' });
              } else if (event.color === 'BLUE') {
                const oppId: PlayerId = event.playerId === 'player' ? 'ai' : 'player';
                const boardState = ctx.get().displayState ?? ctx.get().gameState;
                const targetMinionId = event.target?.kind === 'MINION' ? event.target.instanceId : null;
                const isEnemyTarget =
                  event.target?.kind === 'HERO'
                    ? event.target.playerId === oppId
                    : targetMinionId !== null
                      ? Boolean(boardState?.players[oppId].board.some((m) => m?.instanceId === targetMinionId))
                      : false;
                if (isEnemyTarget) {
                  const hasPolishedStatus = Boolean(
                    event.target && polishedStatusTargetKeys.has(targetKeyOf(event.target)),
                  );
                  if (!hasPolishedStatus) {
                    if (heroPos) {
                      vfxBus.emit({ type: 'PROJECTILE', from: heroPos, to, element: 'frost', durationMs: 240 });
                    }
                    vfxBus.emit({ type: 'IMPACT_BURST', at: to, element: 'frost', intensity: 'light' });
                  }
                } else if (!event.target) {
                  vfxBus.emit({ type: 'BUFF_RING', at: to, element: 'frost' });
                }
                // Friendly minion BLUE buff emits BUFF_RING via BUFF_APPLIED (avoids double ring)
              } else if (event.color === 'BLACK') {
                vfxBus.emit({ type: 'REANIMATE_RISE', at: to, element: 'shadow' });
              } else if (event.color === 'GRAY') {
                vfxBus.emit({ type: 'BUFF_RING', at: to, element: 'temporal' });
              } else if (event.color === 'GREEN' && !event.target) {
                vfxBus.emit({ type: 'BUFF_RING', at: to, element: 'nature' });
              }
              // YELLOW (armor), WHITE (heal), and targeted GREEN (buff) emit their dedicated ARMOR_SHIELD / HEAL_MOTES / BUFF_RING events
            }
            break;
          }
          case 'COSMIC_CLOCK_RESET_RESOLVED': {
            sfx.play('play_spell','GRAY',COSMIC_RESET_ID,'cast');
            const cue=planCosmicReset(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              clock:getMatchClockCenter,board:getBoardSideCenter});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'SCHEDULED_SPELL_IMPACT': {
            if(event.cardId===EXCALIBUR_ID){const result=events.find((e):e is Extract<GameEvent,{type:'EXCALIBUR_RESOLVED'}>=>e.type==='EXCALIBUR_RESOLVED'&&e.playerId===event.playerId);if(result){const cue=planExcalibur(result,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.67,580)}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});}break;}
            if (event.cardId !== GRAY_CLAW_ID) break;
            const cue = planGrayClawImpact(event, {
              hero: (side) => getTargetCenter({ kind: 'HERO', playerId: side }),
              board: (side) => {
                const first = getSlotCenter(side, 0, 'CREATURE');
                const last = getSlotCenter(side, 6, 'CREATURE');
                if (first && last && Math.abs(first.x - last.x) > 24) {
                  return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2,
                    width: Math.abs(last.x - first.x) * 7 / 6 };
                }
                const row = getBoardSideCenter(side);
                return row ? { ...row, width: Math.min(window.innerWidth * .67, 580) } : null;
              },
            });
            if (cue) vfxBus.emit({ type: 'SPELL_SHOWCASE', cues: [cue] });
            break;
          }
          case 'KING_MANA_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planUnclothedKing(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.67,580)}:null;}});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'MILLION_YEAR_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMillionYearResult(event,{board:side=>{const at=getBoardSideCenter(side);return {x:at?.x??window.innerWidth/2,y:at?.y??window.innerHeight*(side==='player'?.72:.28),width:Math.min(window.innerWidth*.78,720)};},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),graveyard:getGraveyardCenter,deck:getDeckCenter,draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'MONUMENT_VFX': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMonumentResult(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;}});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'MIDAS_CASTLE_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMidasCastleRoll(event,{board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},hero:side=>getTargetCenter({kind:'HERO',playerId:side}),field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),slot:(side,i)=>getSlotCenter(side,i,'CREATURE')});if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});break;
          }
          case 'RESTLESS_DEAD_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planRestlessDead(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),graveyard:getGraveyardCenter,
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;}});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'BLOOD_ARMY_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planBloodArmy(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;}});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'SKELETON_SWORD_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planSkeletonSword(event,{hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter,
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;},graveyard:getGraveyardCenter});
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){sfx.play('tap');ctx.scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.20);},3250,sessionId);}
            break;
          }
          case 'VAMPIRE_MANOR_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planManorResult(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},
              field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),
              draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'NECROPOLIS_ZONE_TRANSFER': {
            if(typeof document==='undefined'||document.hidden||event.count===0)break;
            const cue=planNecropolisTransfer(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.78,720)}:null;},
              field:id=>getFieldCenter(id)??getSlotCenter(event.playerId,0,'FIELD'),graveyard:getGraveyardCenter,deck:getDeckCenter,
              draw:side=>{const box=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return box&&box.width>0?{x:box.left+box.width/2,y:box.top+box.height*.4}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            break;
          }
          case 'SKELETON_ARMY_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planSkeletonArmy(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              graveyard:getGraveyardCenter,
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(event.summons.length&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');ctx.scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.18);},1700,sessionId);
            }
            break;
          }
          case 'MADNESS_INFUSION_RESOLVED': {
            if(typeof document==='undefined'||document.hidden)break;
            const cue=planMadness(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              slot:(side,i)=>getSlotCenter(side,i,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.8,760)}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(event.outcome==='paid'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');ctx.scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.13);},2600,sessionId);
            }
            break;
          }
          case 'FROSTWATER_SWORD_STRUCK': {
            if(typeof document==='undefined'||document.hidden)break;
            const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            const cues=planFrostwaterStrike(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),target:getTargetCenter,
              board:side=>{const p=getBoardSideCenter(side);return p?{...p,width:Math.min(window.innerWidth*.8,760)}:null;},
            },events).filter(c=>!reduced||c.cinematic==='frostwaterStorm');
            if(cues.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
            if(!reduced&&[0,4,8,13].includes(event.index)){sfx.play(event.status==='freeze'?'freeze':'tap');vfxClock.addBoardTrauma(event.index===13?.20:.10);}
            break;
          }
          case 'INFERNAL_PILLAR_ERUPTED': {
            const cue=planInfernalPillar(event,{
              slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
              board:side=>{const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.80,720)}:null;},
            });
            if(cue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            // Existing DAMAGE_DEALT events own real damage numbers and hit effects.
            // Empty slots have a pillar but no fake damage popup.
            if(!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&[0,7].includes(event.index)){
              sfx.play('block');vfxClock.addBoardTrauma(.18);
            }
            break;
          }
          case 'FATE_SUN_RESOLVED': {
            const own=getBoardSideCenter(event.playerId),opponent=getBoardSideCenter(event.playerId==='player'?'ai':'player');
            const a=getSlotCenter(event.playerId,0,'CREATURE'),b=getSlotCenter(event.playerId,6,'CREATURE');
            const width=a&&b&&Math.abs(a.x-b.x)>24?Math.abs(a.x-b.x)*7/6:Math.min(window.innerWidth*.86,820);
            const center={x:window.innerWidth/2,y:window.innerHeight/2};
            vfxBus.emit({type:'SPELL_SHOWCASE',cues:[planFateSun(event,own??center,opponent??center,width)]});
            if(typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');
              ctx.scheduleTimeout(()=>sfx.play('tap'),470,sessionId);
              ctx.scheduleTimeout(()=>sfx.play('tap'),820,sessionId);
              ctx.scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.28);},FATE_SUN_LAND_MS,sessionId);
            }
            break;
          }
          case 'SUN_DICE_ROLLED': {
            const own=getBoardSideCenter(event.playerId);
            const opponent=getBoardSideCenter(event.playerId==='player'?'ai':'player');
            const a=getSlotCenter(event.playerId,0,'CREATURE'),b=getSlotCenter(event.playerId,6,'CREATURE');
            const width=a&&b&&Math.abs(a.x-b.x)>24?Math.abs(a.x-b.x)*7/6:Math.min(window.innerWidth*.86,820);
            const center={x:window.innerWidth/2,y:window.innerHeight/2};
            const cue=planSunDiceRoll(event,own??center,opponent??center,width);
            vfxBus.emit({type:'SPELL_SHOWCASE',cues:[cue]});
            if(typeof document!=='undefined'&&!document.hidden&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
              sfx.play('tap');
              for(const delay of [320,660,990])ctx.scheduleTimeout(()=>sfx.play('tap'),delay,sessionId);
              ctx.scheduleTimeout(()=>{sfx.play('block');vfxClock.addBoardTrauma(.24);},SUN_DICE_LAND_MS,sessionId);
            }
            break;
          }
          case 'GRAY_V2_CONTRACT_RESOLVED':
          case 'GRAY_V2_OUTSIDE_RETURNED':
          case 'GRAY_V2_BRIDE_WORK_PROGRESS':
          case 'GRAY_V2_TIMELINE_TRIGGER': {
            const cues=planGrayV2ResolvedCinematic(event,{
              hero:side=>getTargetCenter({kind:'HERO',playerId:side}),
              target:getTargetCenter,slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
              board:side=>{const first=getSlotCenter(side,0,'CREATURE'),last=getSlotCenter(side,6,'CREATURE');
                if(first&&last&&Math.abs(first.x-last.x)>24)return {x:(first.x+last.x)/2,y:(first.y+last.y)/2,width:Math.abs(first.x-last.x)*7/6};
                const at=getBoardSideCenter(side);return at?{...at,width:Math.min(window.innerWidth*.67,580)}:null;},
              deck:getDeckCenter,field:getFieldCenter,graveyard:getGraveyardCenter,
              draw:side=>{const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();return r&&r.width>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;}
            },events);
            if(cues.length)vfxBus.emit({type:'SPELL_SHOWCASE',cues});
            break;
          }
          case 'SPELL_CAST': {
            const spellCard = findCardDef(event.cardId);
            if(event.cardId===ANCIENT_GROVE_ID&&groveMarks.size){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===RESTLESS_DEAD_ID&&restlessSources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===BLOOD_ARMY_ID&&bloodArmySources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===UNCLOTHED_KING_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===SKELETON_SWORD_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===SKELETON_ARMY_ID&&armySources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===MADNESS_ID&&madnessSources.has(event.instanceId)){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===SUN_DICE_ID||event.cardId===FATE_SUN_ID||(event.cardId===INFERNAL_PILLARS_ID&&pillarSources.has(event.instanceId))||(event.cardId===FROSTWATER_ID&&frostwaterSources.has(event.instanceId))){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}

            if(event.cardId===COSMIC_RESET_ID||event.cardId==='dec12-gray-032'||event.cardId==='gray-v2-156')break;
            if(event.cardId===STARS_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            if(event.cardId===TIME_FIELD_ID){sfx.play('play_spell',spellCard?.color,event.cardId,'cast');break;}
            const newLocalCodices = event.cardId===ARCANE_CODEX_ID && event.playerId==='player'
              ? getNewCodexHandIds(beforeState,finalState) : [];
            sfx.play('play_spell', spellCard?.color, event.cardId, 'cast');
            const spellCues = spellCard ? planSpellShowcase(spellCard, event, {
              hero: (side) => getTargetCenter({ kind: 'HERO', playerId: side }),
              target: getTargetCenter,
              slot:(side,index)=>getSlotCenter(side,index,'CREATURE'),
              field: getFieldCenter,
              graveyard: getGraveyardCenter,
              deck:getDeckCenter,
              resource:(side,color)=>{if(side==='player'){const box=document.querySelector('[data-resource-color='+color+']')?.getBoundingClientRect();if(box&&box.width>0&&box.height>0)return {x:box.left+box.width/2,y:box.top+box.height/2};}return getTargetCenter({kind:'HERO',playerId:side});},
              draw:(side,localId)=>{
                if(side==='player' && localId){const p=codexHandCardPoint(localId);if(p)return p;}
                const r=document.querySelector(side==='player'?'[data-player-hand]':'[data-opponent-hand]')?.getBoundingClientRect();
                return r&&r.width>0&&r.height>0?{x:r.left+r.width/2,y:r.top+r.height*.4}:null;
              },
              farewellResult:event.cardId===TOFU_FAREWELL_ID?farewellResult(prevVisualState,finalState,event.playerId,event.instanceId,events)??undefined:undefined,
              edictResult:event.cardId===EDEN_EDICT_ID?edictResult(beforeState,finalState,event.playerId,event.instanceId,events)??undefined:undefined,
              edictHand:marks=>marks.flatMap(mark=>{const at=codexHandCardPoint(mark.instanceId);return at?[{at,color:mark.color,amount:mark.amount}]:[];}),
              judgmentLedger:event.cardId===CATHEDRAL_JUDGMENT_ID?judgmentLedger(beforeState,event.playerId):undefined,
              noRetreatResult:event.cardId===NO_RETREAT_ID?noRetreatResult(prevVisualState,event.playerId,event.instanceId,events)??undefined:undefined,
              wildWrathResult:event.cardId===WILD_WRATH_ID?wildWrathResult(prevVisualState,event.playerId,event.instanceId,events)??undefined:undefined,
              wrathResult:event.cardId===FOREST_WRATH_ID?forestWrathResult(beforeState,event.playerId,event.instanceId,events)??undefined:undefined,
              havenResult:event.cardId===HEDGEHOG_HAVEN_ID?havenResult(beforeState,finalState,event.playerId,event.instanceId,events)??undefined:undefined,
              naturalSelection:event.cardId===NATURAL_SELECTION_ID?selectionResults(beforeState,finalState,event.playerId,event.instanceId,events):undefined,
              codexHand: newLocalCodices.length ? () => newLocalCodices.flatMap(({instanceId,tier})=>{
                const at=codexHandCardPoint(instanceId);
                return at ? [{at,tier}] : [];
              }) : undefined,
              owner: (ref) => ref.kind === 'HERO' ? ref.playerId
                : ref.kind === 'MINION' ? ctx.findMinionOnAnyBoard(prevVisualState, ref.instanceId)?.ownerId : undefined,
              flanks: (side) => {
                const first = getSlotCenter(side, 0, 'CREATURE');
                const last = getSlotCenter(side, 6, 'CREATURE');
                const width = first && last ? Math.min(128, Math.max(60, Math.abs(first.x - last.x) / 6)) : 85;
                return [first, last].flatMap(at => at ? [{ ...at, width }] : []);
              },
              board: (side) => {
                const first = getSlotCenter(side, 0, 'CREATURE');
                const last = getSlotCenter(side, 6, 'CREATURE');
                if (first && last && Math.abs(first.x - last.x) > 24) {
                  const dx = Math.abs(first.x - last.x);
                  return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, width: dx * 7 / 6 };
                }
                const row = getBoardSideCenter(side);
                return row ? { ...row, width: Math.min(window.innerWidth * .67, 580) } : null;
              },
            }, events) : [];
            if (spellCues.length) {
              vfxBus.emit({ type: 'SPELL_SHOWCASE', cues: spellCues });
              break;
            }
            const spellElement: VfxElement = resolveCardVfxElement(event.cardId);
            const casterCenter = getTargetCenter({ kind: 'HERO', playerId: event.playerId });

            if (event.targets?.length || event.target) {
              for (const target of event.targets ?? (event.target ? [event.target] : [])) {
                const targetCenter = getTargetCenter(target);
                if (casterCenter && targetCenter) {
                  if (event.cardId === 'lightning_bolt') {
                    vfxBus.emit({
                      type: 'LIGHTNING_BOLT',
                      from: casterCenter,
                      to: targetCenter,
                      branches: 3,
                    });
                  } else if (
                    event.cardId === 'valiant_stance' ||
                    event.cardId === 'giant_growth'
                  ) {
                    vfxBus.emit({
                      type: 'BUFF_RING',
                      at: targetCenter,
                      element: spellElement,
                    });
                  } else if (!polishedStatusTargetKeys.has(targetKeyOf(target))) {
                    vfxBus.emit({
                      type: 'PROJECTILE',
                      from: casterCenter,
                      to: targetCenter,
                      element: spellElement,
                      durationMs: 210,
                    });
                  }
                }
              }
            } else if (AOE_SPELL_IDS.has(event.cardId)) {
              const isFriendlyBuffAoe = event.cardId === 'wild_heart_infusion';
              const targetSide = isFriendlyBuffAoe
                ? event.playerId
                : getOpponentId(event.playerId);
              const hasAtmosphere = event.cardId === 'flame_sweep';
              const origin =
                casterCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 560 : 140,
                };
              if (!(hasInfernoBurnInBatch && spellElement === 'fire')) {
                vfxBus.emit({
                  type: 'AOE_WAVE',
                  origin,
                  side: targetSide,
                  element: spellElement,
                  hasAtmosphere,
                });
              }
              // R4: Only emit per-minion BUFF_RING here for friendly AoE buffs; hostile AoEs emit IMPACT_BURST on DAMAGE_DEALT (eliminates double AoE impact bursts)
              if (isFriendlyBuffAoe) {
                for (const boardMinion of prevVisualState.players[targetSide].board) {
                  if (!boardMinion) continue;
                  const mCenter = getTargetCenter({
                    kind: 'MINION',
                    instanceId: boardMinion.instanceId,
                  });
                  if (mCenter) {
                    vfxBus.emit({
                      type: 'BUFF_RING',
                      at: mCenter,
                      element: spellElement,
                    });
                  }
                }
              }
              // R4: Skip redundant DOM aoePulseSide gradient when AtmosphereFx already paints the full-lane sweep
              if (!hasAtmosphere) {
                const pulseSeq = ctx.nextAoePulseSeq();
                ctx.set({ aoePulseSide: targetSide });
                ctx.scheduleTimeout(
                  () => {
                    if (ctx.getAoePulseSeq() === pulseSeq) {
                      ctx.set({ aoePulseSide: null });
                    }
                  },
                  420,
                  sessionId
                );
              }
            } else {
              // A6: Non-showcase, non-targeted spell origin glint (250ms)
              const handEl =
                typeof document !== 'undefined'
                  ? document.querySelector(event.playerId === 'player' ? '[data-player-hand]' : '[data-opponent-hand]')
                  : null;
              const handRect = handEl?.getBoundingClientRect();
              const origin =
                handRect && handRect.width > 0 && handRect.height > 0
                  ? { x: handRect.left + handRect.width * 0.5, y: handRect.top + handRect.height * 0.35 }
                  : casterCenter ?? getBoardSideCenter(event.playerId);
              if (origin) {
                vfxBus.emit({ type: 'SPELL_ORIGIN', at: origin, element: spellElement });
              }
            }
            break;
          }
          case 'BATTLECRY_TRIGGERED': {
            const sourceCenter = getTargetCenter({
              kind: 'MINION',
              instanceId: event.sourceInstanceId,
            });
            const bcElement = resolveCardVfxElement(event.cardId);
            if (event.cardId === 'ccr-black-014' && sourceCenter) {
              const hero = getTargetCenter({kind:'HERO',playerId:event.playerId});
              if (hero) vfxBus.emit({type:'PROJECTILE',from:sourceCenter,to:hero,element:'shadow',durationMs:260});
            }
            if (event.cardId === 'core-refresh-blk-020' && sourceCenter) {
              const grave = getGraveyardCenter(event.playerId);
              if (grave) vfxBus.emit({type:'PROJECTILE',from:grave,to:sourceCenter,element:'shadow',durationMs:360});
              vfxBus.emit({type:'BUFF_RING',at:sourceCenter,element:'shadow'});
            }
            if (event.target) {
              const targetCenter = getTargetCenter(event.target);
              if (sourceCenter && targetCenter) {
                if (event.cardId === 'war_hornblower') {
                  vfxBus.emit({ type: 'BUFF_RING', at: targetCenter, element: 'gold' });
                } else if (!polishedStatusTargetKeys.has(targetKeyOf(event.target))) {
                  vfxBus.emit({
                    type: 'PROJECTILE',
                    from: sourceCenter,
                    to: targetCenter,
                    element: bcElement,
                    durationMs: 190,
                  });
                }
              }
            }
            if (event.cardId === 'inferno_hellkite' && !hasInfernoBurnInBatch) {
              const origin =
                sourceCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 460 : 280,
                };
              // R4: AtmosphereFx handles 'inferno' lane sweep; pass hasAtmosphere=true and skip redundant DOM pulse
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: 'ALL_ENEMIES',
                element: 'fire',
                hasAtmosphere: true,
              });
            } else if (event.cardId === 'leviathan_tempest') {
              const targetSide = getOpponentId(event.playerId);
              const origin =
                sourceCenter ??
                getBoardSideCenter(event.playerId) ?? {
                  x: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 640,
                  y: event.playerId === 'player' ? 460 : 280,
                };
              // R4: AtmosphereFx handles 'frost' lane sweep; pass hasAtmosphere=true and skip redundant DOM pulse
              vfxBus.emit({
                type: 'AOE_WAVE',
                origin,
                side: targetSide,
                element: 'frost',
                hasAtmosphere: true,
              });
            }
            break;
          }
          case 'BLOCKERS_CONFIRMED': {
            const hasAny = Object.values(event.blockers).some((list) => list.length > 0);
            if (hasAny) {
              sfx.play('block');
            }
            break;
          }
          case 'CREATURE_TAPPED': {
            sfx.play('tap');
            break;
          }
          case 'CREATURE_BOUNCED': {
            sfx.play('draw');
            if (preTargetCenter) {
              vfxBus.emit({ type: 'BUFF_RING', at: preTargetCenter, element: 'frost' });
            }
            break;
          }
          case 'COMBAT_STRIKE':
          case 'ATTACK_DECLARED': {
            const attacker = ctx.findMinionOnAnyBoard(prevVisualState, event.attackerInstanceId);
            const card = attacker ? findCardDef(attacker.cardId) : undefined;
            sfx.play('attack', card?.color);
            const from = getTargetCenter({ kind: 'MINION', instanceId: event.attackerInstanceId });
            const to = getTargetCenter(event.target);
            if (to) {
              const owner = attacker?.ownerId ?? ('playerId' in event ? event.playerId : undefined);
              vfxBus.emit({
                type: 'COLOR_STRIKE',
                color: card?.color ?? 'COLORLESS',
                damage: event.type === 'COMBAT_STRIKE' ? event.amount : (attacker?.attack ?? 1),
                from: from ?? { x: to.x, y: to.y + (owner === 'player' ? 45 : -45) },
                to,
              });
            }
            // Only the declared blocker gets the shield flash; the retaliation is a normal hit.
            if (
              event.type === 'COMBAT_STRIKE' &&
              event.target.kind === 'MINION' &&
              prevVisualState.combat?.blockers[event.attackerInstanceId]?.includes(event.target.instanceId)
            ) {
              ctx.pushFloatingIndicator({
                id: `guard_${event.id}`, target: event.target, amount: 0, kind: 'guard',
              }, sessionId);
            }
            ctx.set({ attackingMinionId: event.attackerInstanceId, attackTargetRef: event.target });
            break;
          }
          case 'DAMAGE_DEALT': {
            const fullyAbsorbed = event.amount === 0 && (event.armorAbsorbed ?? 0) > 0;
            const prefs = ctx.get().settings;
            const reducedMotion = typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            if (fullyAbsorbed) {
              sfx.play('block');
              ctx.pushFloatingIndicator({
                id: `guard_armor_${event.id}`, target: event.target,
                amount: event.armorAbsorbed ?? 0, kind: 'guard',
              }, sessionId);
              break;
            }
            if (event.amount <= 0) break;
            sfx.play('damage');
            const dmgAt = getTargetCenter(event.target);
            const dmgElement = resolveCardVfxElement(event.sourceCardId);
            const intensity: 'light' | 'medium' | 'heavy' =
              event.amount >= 6 && prefs.fxQuality === 'high' && !reducedMotion
                ? 'heavy' : event.amount >= 3 && !reducedMotion ? 'medium' : 'light';
            if (dmgAt) {
              vfxBus.emit({ type: 'IMPACT_BURST', at: dmgAt, element: dmgElement, intensity });
              const resolvedImpact = event.sourceCardId===SKELETON_SWORD_ID&&events.some(e=>e.type==='SKELETON_SWORD_RESOLVED'&&e.instanceId===event.sourceInstanceId)?undefined:event.sourceCardId===INFERNAL_PILLARS_ID&&event.sourceInstanceId&&pillarSources.has(event.sourceInstanceId)?undefined:planResolvedSpellImpact(event, dmgAt);
              if (resolvedImpact && !(resolvedImpact.redLite && (redChoice?.priorChoice.sourceInstanceId===event.sourceInstanceId || events.some(e=>e.type==='SPELL_CAST'&&e.cardId===event.sourceCardId&&e.instanceId===event.sourceInstanceId)))) vfxBus.emit({ type: 'SPELL_SHOWCASE', cues: [resolvedImpact] });
            }
            if (event.target.kind === 'MINION') {
              reactToCardHit(event.target, prefs.fxQuality === 'low' ? 2 : event.amount);
            }
            if (event.target.kind === 'HERO') {
              // A3 + A2: Tactile hero recoil + crimson rim + trauma shake scaled by damage
              reactToHeroHit(event.target, event.amount);
              vfxClock.addBoardTrauma(
                event.amount >= 5 ? 0.44 : event.amount >= 3 ? 0.24 : 0.14,
              );
            }
            // A1 + A2: Visual-only micro hit-stop (70ms) and trauma shake on heavy hits (damage >= 5)
            if (event.amount >= 5) {
              vfxClock.triggerHitStop(70, 0.05);
              if (event.target.kind !== 'HERO') {
                vfxClock.addBoardTrauma(0.32);
              }
            }
            ctx.pushFloatingIndicator({
              id: `dmg_${event.id}`, target: event.target, amount: event.amount, kind: 'damage',
            }, sessionId);
            if (
              ctx.get().gameMode === 'BOT' &&
              event.target.kind === 'HERO' &&
              event.target.playerId === 'ai' &&
              event.amount >= 6
            ) {
              ctx.triggerEmote('ai', 'Nice!', sessionId, false);
            }
            break;
          }
          case 'HEALING_DONE': {
            sfx.play('heal');
            const healAt = getTargetCenter(event.target);
            const charge=gardenBankDelta(prevVisualState,event);
            const gardenCue=charge&&planGardenBank(charge,healAt,getFieldCenter(charge.fieldId)??getSlotCenter(charge.side,0,'FIELD'));
            if(gardenCue)vfxBus.emit({type:'SPELL_SHOWCASE',cues:[gardenCue]});
            if (healAt) {
              if(event.sourceCardId===FOREST_RECLAIM_ID) vfxBus.emit({type:'BUFF_RING',at:healAt,element:'nature'});
              vfxBus.emit({
                type: 'HEAL_MOTES',
                at: healAt,
                count: Math.min(18, Math.max(8, event.amount * 3)),
                amount: event.amount,
              });
            }
            ctx.pushFloatingIndicator(
              {
                id: `heal_${event.id}`,
                target: event.target,
                amount: event.amount,
                kind: 'heal',
              },
              sessionId
            );
            break;
          }
          case 'ARMOR_GAINED': {
            if (!ledgerArmor.has(event.id) || !ledgerArmor.get(event.id)) sfx.play('armor');
            const armorAt = ledgerArmor.has(event.id) ? null : getTargetCenter(event.target);
            if (armorAt) {
              vfxBus.emit({
                type: 'ARMOR_SHIELD',
                at: armorAt,
                amount: event.amount,
              });
            }
            ctx.pushFloatingIndicator(
              {
                id: `armor_${event.id}`,
                target: event.target,
                amount: event.amount,
                kind: 'armor',
              },
              sessionId
            );
            break;
          }
          case 'STATUS_APPLIED': {
            if(frostwaterStatusIds.has(event.id)&&allowLegendary(FROSTWATER_ID))break; // The sword owns its exact impact only when enabled.
            if (event.status === 'freeze' && batchFreezeEventIds.has(event.id)) {
              if (!blizzardEmitted) {
                blizzardEmitted = true;
                sfx.play('freeze');
                vfxBus.emit({
                  type: 'BLIZZARD_FREEZE',
                  side: blizzardSide,
                  targetIds: batchFreezeTargetIds,
                });
                vfxClock.addBoardTrauma(0.28);
              }
              break;
            }
            if (event.status === 'wet' && batchWetEventIds.has(event.id)) {
              if (!delugeEmitted) {
                delugeEmitted = true;
                sfx.play('freeze');
                vfxBus.emit({
                  type: 'DELUGE_WET',
                  side: delugeSide,
                  targetIds: batchWetTargetIds,
                });
                vfxClock.addBoardTrauma(0.26);
              }
              break;
            }
            if (event.status === 'burn' && batchBurnEventIds.has(event.id)) {
              if (!infernoEmitted) {
                infernoEmitted = true;
                sfx.play('burn');
                vfxBus.emit({
                  type: 'INFERNO_BURN',
                  side: infernoSide,
                  targetIds: batchBurnTargetIds,
                });
                vfxClock.addBoardTrauma(0.30);
              }
              break;
            }
            sfx.play(
              event.status === 'poison'
                ? 'poison'
                : event.status === 'burn'
                ? 'burn'
                : event.status === 'freeze'
                ? 'freeze'
                : 'bleed'
            );
            const statusAt = getTargetCenter(event.target);
            if (statusAt) {
              const statusSourceAt =
                (event.sourceInstanceId
                  ? getTargetCenter({ kind: 'MINION', instanceId: event.sourceInstanceId })
                  : null) ??
                getTargetCenter({ kind: 'HERO', playerId: event.sourcePlayerId }) ??
                undefined;
              vfxBus.emit({
                type: 'STATUS_PROC',
                at: statusAt,
                status: event.status,
                sourceAt: statusSourceAt,
                targetId: event.target.kind === 'MINION' ? event.target.instanceId : undefined,
              });
            }
            break;
          }
          case 'STATUS_TRIGGERED': {
            sfx.play(
              event.status === 'poison'
                ? 'poison'
                : event.status === 'burn'
                ? 'burn'
                : event.status === 'freeze'
                ? 'freeze'
                : 'bleed'
            );
            const procAt = getTargetCenter(event.target);
            if (procAt) {
              vfxBus.emit({
                type: 'STATUS_PROC',
                at: procAt,
                status: event.status,
                targetId: event.target.kind === 'MINION' ? event.target.instanceId : undefined,
                isTick: true,
              });
            }
            if (event.amount > 0) {
              ctx.pushFloatingIndicator(
                {
                  id: `status_${event.id}`,
                  target: event.target,
                  amount: event.amount,
                  kind: 'damage',
                },
                sessionId
              );
            }
            break;
          }
          case 'STATUS_EVOLVED': {
            sfx.play(event.toStatus === 'combustion' ? 'burn' : 'bleed');
            const evoAt = getTargetCenter(event.target);
            if(evoAt&&havenHits.has(event.id))vfxBus.emit({type:'SPELL_SHOWCASE',cues:[{cardId:HEDGEHOG_HAVEN_ID,cinematic:'havenLaceration',kind:'ritual',motif:'vine',at:evoAt,delay:0,seed:150,scale:1,glow:'#c14d52',accent:'#f3b391',core:'#ffe4af'}]});
            if (evoAt) {
              if (event.toStatus === 'combustion') {
                vfxBus.emit({
                  type: 'BURN_COMBUSTION',
                  at: evoAt,
                  targetId: event.target.kind === 'MINION' ? event.target.instanceId : undefined,
                });
                vfxClock.addBoardTrauma(0.32);
              } else {
                vfxBus.emit({
                  type: 'IMPACT_BURST',
                  at: evoAt,
                  element: 'shadow',
                  intensity: 'heavy',
                });
              }
            }
            // DAMAGE_DEALT drives the single damage number (after armor and modifiers).
            break;
          }
          case 'POISON_LETHAL': {
            sfx.play('poison');
            sfx.play('death');
            const lethalAt = getTargetCenter({ kind: 'MINION', instanceId: event.instanceId });
            if (lethalAt) {
              vfxBus.emit({ type: 'DEATH_SHATTER', at: lethalAt, element: 'nature' });
            }
            break;
          }
          case 'COMBAT_WEAR_APPLIED': {
            const wearAt = getTargetCenter({ kind: 'MINION', instanceId: event.instanceId });
            if (wearAt) {
              vfxBus.emit({
                type: 'IMPACT_BURST',
                at: wearAt,
                element: 'iron',
                intensity: 'light',
              });
            }
            break;
          }
          case 'MINION_BUFFED': {
            sfx.play(event.solarWall?'block':'buff');
            const targetId = event.targetInstanceId;
            const buffAt = getTargetCenter({ kind: 'MINION', instanceId: targetId });
            const buffAmount = Math.max(0, event.attackDelta ?? 0) + Math.max(0, event.healthDelta ?? 0);
            if (buffAt&&event.solarWall) {
              const own=getSlotCenter('player',3,'CREATURE')??getBoardSideCenter('player'),foe=getSlotCenter('ai',3,'CREATURE')??getBoardSideCenter('ai');
              const center=own&&foe?{x:buffAt.x,y:(own.y+foe.y)/2}:undefined;
              vfxBus.emit({type:'SPELL_SHOWCASE',cues:[planSolarWallPenalty(buffAt,{attackDelta:event.attackDelta,healthDelta:event.healthDelta,canceled:event.solarWall.canceled},center)]});
            } else if (buffAt) {
              vfxBus.emit({ type: 'BUFF_RING', at: buffAt, element: 'gold', amount: buffAmount });
            }
            // The wall is a debuff, not the ordinary green buff flash.
            if(event.solarWall)break;
            const buffSeq = (ctx.buffedMinionSeq.get(targetId) ?? 0) + 1;
            ctx.buffedMinionSeq.set(targetId, buffSeq);
            ctx.set((state) => ({
              buffedMinionIds: state.buffedMinionIds.includes(targetId)
                ? state.buffedMinionIds
                : [...state.buffedMinionIds, targetId],
            }));
            ctx.scheduleTimeout(
              () => {
                if (ctx.buffedMinionSeq.get(targetId) !== buffSeq) return;
                ctx.buffedMinionSeq.delete(targetId);
                ctx.set((state) => ({
                  buffedMinionIds: state.buffedMinionIds.filter((id) => id !== targetId),
                }));
              },
              520,
              sessionId
            );
            break;
          }
          case 'MINION_DIED': {
            sfx.play('death');
            if (preTargetCenter) {
              vfxBus.emit({
                type: 'DEATH_SHATTER',
                at: preTargetCenter,
                element: resolveCardVfxElement(event.cardId),
              });
            }
            // A1 + A2: Subtle impact weight on creature destruction
            vfxClock.triggerHitStop(55, 0.08);
            vfxClock.addBoardTrauma(0.2);
            break;
          }
          case 'GAME_OVER': {
            sfx.play(event.winner === 'PLAYER_WIN' ? 'victory' : 'defeat');
            const prefs = ctx.get().settings;
            const reduced =
              typeof window !== 'undefined' &&
              Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
            const runClimax =
              !ctx.get().pveActiveNpcId &&
              prefs.vfxPreset !== 'minimal' &&
              !reduced &&
              typeof document !== 'undefined';
            if (runClimax) {
              const loserSide: PlayerId = event.winner === 'PLAYER_WIN' ? 'ai' : 'player';
              const heroAt =
                getTargetCenter({ kind: 'HERO', playerId: loserSide }) ??
                getBoardSideCenter(loserSide);
              if (heroAt) {
                vfxClock.triggerSlowMo(600, 0.4);
                vfxClock.addBoardTrauma(0.5);
                vfxBus.emit({ type: 'LETHAL_CLIMAX', at: heroAt, winner: event.winner });
                ctx.set({ lethalClimaxPending: true });
                ctx.scheduleTimeout(
                  () => {
                    ctx.set({ lethalClimaxPending: false });
                  },
                  950,
                  sessionId,
                );
              }
            }
            if (ctx.get().gameMode === 'BOT' && !ctx.get().pveActiveNpcId) {
              ctx.triggerEmote('ai', 'Good Game!', sessionId, false);
            } else if (ctx.get().gameMode === 'ONLINE' && ctx.getOnOnlineMatchEnded()) {
              window.setTimeout(() => {
                ctx.getOnOnlineMatchEnded()?.();
              }, 800);
            }
            break;
          }
          default:
            break;
        }

        const skipDelay=frostwaterStatusIds.has(event.id)||event.type==='GAME_OVER'&&ctx.get().pveActiveNpcId ||
          isTimeFieldPhase(event)&&event!==fieldPhases[fieldPhases.length-1] || ledgerArmor.get(event.id)===true;
        const duration = barrowDuration || (skipDelay ? 0 : starFlight ? 45 : legendaryAnimationDelay(ctx.get().settings.disableLegendaryAnimations,event,getEventDurationMs(event)));
        if (duration > 0) {
          const alive = await ctx.sleepForSession(duration, sessionId);
          if (!alive) return;
        }
      }
      // Form changes are authoritative in the before/after state even when the engine
      // has no separate transform event. Only real same-instance registered pairs qualify.
      if (finalState.phase==='PLAYING') {
        const onBoard=(s:GameState)=>Object.values(s.players).flatMap(p=>p.board.filter((m):m is MinionInstance=>!!m));
        for(const form of collectCreatureFormCinematics(onBoard(beforeState),onBoard(finalState))) {
          if(playedCreatureCutscenes.has(form.cardId) || !shouldPlayCardCutscene(form.cardId, {
            vfxPreset:ctx.get().settings.vfxPreset,
            disableLegendaryAnimations:ctx.get().settings.disableLegendaryAnimations,
            reducedMotion:typeof window!=='undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
            documentHidden:typeof document!=='undefined' && document.hidden,
            instantMode:ctx.isInstantMode(),
          })) continue;
          const result=await playCardCutscene({cardId:form.cardId,playerId:form.ownerId,instanceId:form.instanceId});
          if(!ctx.isSessionActive(sessionId))return;
          if(result.status!=='fallback')playedCreatureCutscenes.add(form.cardId);
        }
      }
    } finally {
      if (ctx.isSessionActive(sessionId)) {
        ctx.set((state) => ({
          displayState: finalState,
          isAnimating: false,
          activeEvent: null,
          attackingMinionId: null,
          attackTargetRef: null,
          hoveredCard: ctx.pruneHoveredCard(state.hoveredCard, finalState),
          inspectedCard: ctx.pruneInspectedCard(state.inspectedCard, finalState),
        }));
      }
    }
}
