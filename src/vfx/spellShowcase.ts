import {planRedLiteSpell, planRedLiteDeferredImpact, type RedLiteMark} from './redLite';
import type {MillionYearMark} from './millionYearVfx';
import {GRAY_V2_CINEMATIC_IDS,planGrayV2Cinematic,type GrayV2Mark} from './grayV2Cinematic';
import {ARMORY_ID,FRIED_RICE_ID,planArmory,planFriedRice,type ArmoryMark,type RiceMark} from './colorlessLegendary';
import type{MonumentMark}from './heroicMonument';
import type {MidasCastleMark} from './midasCastle';
import {EXCALIBUR_ID,type ExcaliburMark} from './excalibur';
import {ROYAL_MOBILIZATION_ID,planMobilize,type MobilizeMark} from './royalMobilization';
import {IMPERIAL_COMMAND_ID,planImperialCommand,type ImperialMark} from './imperialCommand';
import {UNCLOTHED_KING_ID,type KingMark} from './unclothedKing';
import {NO_RETREAT_ID,planNoRetreat,type NoRetreatMark,type NoRetreatResult} from './noRetreat';
import type {ContractPulse} from './bloodContract';
import {RESTLESS_DEAD_ID,type RestlessMark} from './restlessDead';
import {BLOOD_ARMY_ID,type BloodArmyMark} from './bloodArmy';
import type {SkeletonSwordMark} from './skeletonSword';
import type {ManorMark} from './vampireManor';
import type {NecropolisMark} from './forgottenNecropolis';
import {SKELETON_ARMY_ID,type SkeletonArmyMark} from './skeletonArmy';
import {MADNESS_ID,type MadnessMark} from './madnessInfusion';
import type {GardenDiscount,GardenMark} from './edenGarden';
import {TOFU_FAREWELL_ID,planTofuFarewell,type FarewellResult,type FarewellMark} from './tofuFarewell';
import {EDEN_EDICT_ID,planEdenEdict,type EdictDiscount,type EdictResult,type EdictMark} from './edenEdict';
import {CATHEDRAL_JUDGMENT_ID,planCathedralJudgment,type JudgmentLedger,type JudgmentMark,type JudgmentShot} from './cathedralJudgment';
import {WILD_WRATH_ID,planWildWrath,type WildWrathMark,type WildWrathResult} from './wildWrath';
import {FOREST_WRATH_ID,planForestWrath,type WrathMark,type WrathResult} from './forestWrath';
import type { CardDefinition, CardEffect, GameEvent, ManaColor, PlayerId, TargetRef } from '@/engine';
import type { Point } from './types';
import { findCardDef } from '@/engine';
import { LEDGER_ID, planSevenCities } from './sevenCities';
import { TIME_DUEL_ID,planTimeDuel,type DuelDeckMark } from './timeDuel';
import { COSMIC_RESET_ID } from './cosmicReset';
import { TIME_CHAOS_ID, planTimeChaos, type ChaosMark } from './timeChaos';
import { TIME_FIELD_ID } from './timeField';
import { FOREST_RECLAIM_ID } from './forestReclaim';
import { PRIMEVAL_FOREST_ID, type PrimevalMark } from './primevalForest';
import { SIN_JUDGE_ID, type Verdict } from './sinJudge';
import { ARCANE_CODEX_ID, type CodexHandMark } from './arcaneCodex';
import { ARCANE_SPHERE_ID, type SphereHit } from './arcaneSphere';
import { HYDRA_ONSLAUGHT_ID, type HydraStrike } from './hydraOnslaught';
import { HYDRA_FEAST_ID } from './hydraFeast';
import { HELL_SUN_ID,planHellSun,type HellSunRow } from './hellSun';
import {HEDGEHOG_HAVEN_ID,planHedgehogHaven,type HavenMark,type HavenResult} from './hedgehogHaven';
import type {GroveMark} from './ancientGrove';
import type {BarrowMark} from './animalBarrow';
import {WILD_GATHERING_ID,planWildGathering,type WildGatheringMark} from './wildGathering';
import { NATURAL_SELECTION_ID,planNaturalSelection,type NaturalSelectionMark,type NaturalSelectionResult } from './naturalSelection';
import { FROSTWATER_ID,type FrostwaterMark } from './frostwaterSwords';
import { INFERNAL_PILLARS_ID, type PillarMark } from './infernalPillars';
import { SOLAR_WALL_ID,planSolarWall,type SolarWallPenalty } from './solarWall';
import { FATE_SUN_ID,planFateSun,type FateCoinOutcome } from './fateOfSun';
import { SUN_DICE_ID, planSunDiceRoll, type DieFace } from './sunDice';
import { DOOM_SPELL_ID } from './doomBlackHole';
import { PURPLE_BLACK_HOLE } from './purpleManorCinematics';
import { planGrayTimeSpellCast } from './grayTimeSpellFx';
import { planGreenSpell, type GreenArt } from './greenSpellFx';

export type SpellKind = 'bolt' | 'wave' | 'shield' | 'growth' | 'veil' | 'ritual';
export type SpellSignature = 'impact' | 'surge' | 'ward' | 'bloom' | 'restore' | 'bind' | 'rift' | 'mana' | 'insight' | 'countdown' | 'invoke';
type Motif = 'fire' | 'water' | 'frost' | 'shadow' | 'light' | 'vine' | 'steel' | 'time' | 'arcane' | 'lightning';
type Tint = { glow: string; core: string; motif: Motif };
const palette: Record<ManaColor | 'COLORLESS', Tint> = {
  RED: { glow: '#ff6942', core: '#fff0ab', motif: 'fire' },
  BLUE: { glow: '#42c8ff', core: '#c6faff', motif: 'water' },
  GREEN: { glow: '#66ed82', core: '#e5ffa8', motif: 'vine' },
  WHITE: { glow: '#f9ca78', core: '#fffbd6', motif: 'light' },
  YELLOW: { glow: '#ecaf3d', core: '#fff0a3', motif: 'steel' },
  BLACK: { glow: '#c257ff', core: '#f5c4ff', motif: 'shadow' },
  GRAY: { glow: '#91a6ff', core: '#dff4ff', motif: 'time' },
  COLORLESS: { glow: '#9cafca', core: '#f3f7ff', motif: 'arcane' },
};
// Non-impact Legendary rituals still need cast feedback, without faking a hit.
const additionalLegendaryRituals = new Set(['glo-clr-blk-03','dec12-black-036','dec12-black-034', 'dec11-white-052', 'dec11-blue-019', HYDRA_FEAST_ID, 'ex-neutral-035']);
const damage = new Set(['DAMAGE', 'DRAIN_TARGET', 'MANA_CONVERSION', 'X_DAMAGE', 'AOE_ENEMY_MINIONS', 'AOE_ALL_ENEMIES', 'DESTROY_WALLS_AND_DAMAGE_PER_TAPPED', 'ARCANE_SPHERE_DAMAGE', 'HYDRA_GRAVE_DAMAGE', 'COLLAPSE_ENEMY_WET_FREEZE','BOARD_DAMAGE_HEAL_PER_KILLED']);
const guard = new Set(['ARMOR_PER_FULL_HEALTH_ALLY', 'GAIN_ARMOR', 'GAIN_ARMOR_PER_RETURNED', 'ARMOR_HERO_IF_TARGET_KEYWORD',
  'TIMED_CREATURE_ARMOR', 'COMBAT_ARMOR_WITH_ZERO_ATTACK', 'X_GAIN_ARMOR', 'HERO_ARMOR_OR_WALL_HP']);
const growth = new Set(['BUFF_ALL_FRIENDLY', 'BUFF_MINION', 'COMBAT_HEALTH_BUFF', 'INCREASE_MAX_HP',
  'PHASE_OUT_RETURN', 'SPEND_CLOCK_BUFF', 'TEMP_BUFF_MINION', 'BUFF_CENTER_HP', 'BUFF_WALL_FORMATION']);

const activatesDamage = (e: CardEffect) => damage.has(e.type) ||
  (e.type === 'AFFECT_FILTERED_CREATURES' && e.action.kind === 'DAMAGE') ||
  (e.type === 'BOTH_CHOOSE_SURVIVORS' && e.outcome === 'DAMAGE_UNSELECTED');
const activatesBuff = (e: CardEffect) => guard.has(e.type) || growth.has(e.type) ||
  (e.type === 'GRAY_CORE' && e.action === 'TIMED_HEALTH') ||
  (e.type === 'TIMED_KEYWORD' && e.operation === 'GRANT') ||
  (e.type === 'HEAL_TARGET' && !!e.maxHpIfFriendlyDied) ||
  (e.type === 'MOVE_CREATURE_ADJACENT' && e.armor > 0);

function allEffects(card: CardDefinition): CardEffect[] {
  const m = card.multiCreatureTargets;
  const effects = [...card.effects, ...(card.boardSlotPair?.effects ?? []),
    ...(m?.effects ?? []), ...(m?.singleEffects ?? []), ...(m?.afterEffects ?? []),
    ...(m?.orderedRoles?.primary.effects ?? []), ...(m?.orderedRoles?.optional.effects ?? []),
    ...(m?.opposingPair?.friendlyEffects ?? []), ...(m?.opposingPair?.enemyEffects ?? [])];
  return effects.flatMap(e => e.type === 'SACRIFICE_FRIENDLY_FOR' ? [e, ...e.bonusEffects] : [e]);
}

function rowScope(e: CardEffect): 'own' | 'enemy' | 'both' | undefined {
  switch (e.type) {
    case 'SWORD_GRAVE_DISARM':
    case 'WATER_KNIFE_VOLLEY':
    case 'WEAKEN_HIGH_ATTACK_THIS_TURN':
    case 'DESTROY_WALLS_AND_DAMAGE_PER_TAPPED':
    case 'COLLAPSE_ENEMY_WET_FREEZE':
    case 'AOE_ALL_ENEMIES':
    case 'AOE_ENEMY_MINIONS':
    case 'FOREST_RECLAIM_BLEEDING': return 'enemy';
    case 'SIN_JUDGE':
    case 'EXILE_BOARD_BY_COST':
    case 'BOARD_DAMAGE_HEAL_PER_KILLED':
    case 'STRIP_BOARD_ARMOR':
    case 'ARCANE_SPHERE_DAMAGE':
    case 'WHITE_SEVEN_BELLS':
    case 'TRIGGER_OR_APPLY_BOARD_BLEEDING': return 'both';
    case 'BUFF_WALL_FORMATION':
    case 'HEAL_ALL_FRIENDLY_CREATURES': return 'own';
    case 'BUFF_ALL_FRIENDLY': return e.includeEnemies ? 'both' : 'own';
    case 'CAP_COMBAT_ATTACK_UNTIL_CASTER_START':
    case 'BOTH_CHOOSE_SURVIVORS': return 'both';
    case 'AFFECT_FILTERED_CREATURES': return e.scope === 'BOTH' ? 'both' : e.scope === 'ENEMY' ? 'enemy' : 'own';
    case 'REDUCE_ATTACK':
      if (e.target === 'ALL_ENEMY_MINIONS') return 'enemy';
      if (e.target === 'BOTH_FLANKS' || e.target === 'BOTH_ROWS') return 'both';
  }
}

export function spellShowcaseProfile(card: CardDefinition) {
  if (!card.collectible || (card.type !== 'INSTANT' && card.type !== 'SORCERY' && card.type !== 'ALTAR')) return;
  const effects = allEffects(card);
  const selection = card.multiCreatureTargets;
  const direct = effects.some(activatesDamage);
  const buff = !!selection?.sacrificeFirstForHalfBaseStats ||
    selection?.afterResolution?.type === 'GAIN_ARMOR_PER_RETURNED' || effects.some(activatesBuff);
  const area = Boolean(
    (selection && selection.max > 1 && !selection.opposingPair?.sacrificeFriendly && !selection.sacrificeFirstForHalfBaseStats) ||
    (card.boardSlotPair && card.boardSlotPair.scope !== 'ENEMY_CENTER_OR_FLANK') ||
    effects.some(e => rowScope(e) || (e.type === 'DAMAGE' && e.adjacentIfStatus) ||
      (e.type === 'REDUCE_ATTACK' && e.target === 'TARGET_AND_ALLIED_NEIGHBORS')),
  );
  if (!direct && !buff && !area && !effects.some(e=>e.type==='FORBID_COMBAT') && !additionalLegendaryRituals.has(card.id)) return;
  return { effects, direct, buff: Boolean(buff), area };
}

type SpellCast = Extract<GameEvent, { type: 'SPELL_CAST' }>;
export type SpellCue = { kind: SpellKind; at: Point; from?: Point; width?: number; delay: number;
  glow: string; accent: string; core: string; motif: Motif; seed: number; scale: number; impact?: 'hit' | 'sweep';
  signature?: SpellSignature; redLite?: RedLiteMark; cinematic?: 'millionYear' | 'grayV2' | 'returnArmory' | 'friedRice' | 'heroicMonument' | 'midasCastle' | 'excalibur' | 'royalMobilization' | 'imperialCommand' | 'unclothedKing' | 'noRetreat' | 'contractPulse' | 'restlessDead' | 'bloodArmy' | 'skeletonSword' | 'vampireManor' | 'forgottenNecropolis' | 'skeletonArmy' | 'madnessInfusion' | 'edenGarden' | 'tofuFarewell' | 'edenEdict' | 'cathedralJudgment' | 'judgmentShot' | 'wildWrath' | 'forestWrath' | 'hedgehogHaven' | 'havenLaceration' | 'ancientGrove' | 'animalBarrow' | 'wildGathering' | 'naturalSelection' | 'frostwaterStorm' | 'frostwaterSword' | 'hellSun' | 'infernalPillar' | 'solarWall' | 'solarWallHit' | 'fateSun' | 'sunDice' | 'legendaryMeteor' | 'doomBlackHole' | 'purpleBlackHole' | 'grayTime' | 'hydraFeast' | 'hydraOnslaught' | 'arcaneSphere' | 'arcaneCodex' | 'sinJudge' | 'primevalForest' | 'forestReclaim' | 'timeField' | 'timeChaos' | 'cosmicReset' | 'timeDuel' | 'sevenCities'; millionYearMark?:MillionYearMark; grayV2Mark?:GrayV2Mark; grayResult?:import('./grayResultSummary').GrayResultLine[]; armoryMark?:ArmoryMark; riceMark?:RiceMark; monumentMark?:MonumentMark; castleMark?:MidasCastleMark; excaliburMark?:ExcaliburMark; mobilizeMark?:MobilizeMark; imperialMark?:ImperialMark; kingMark?:KingMark; noRetreatMark?:NoRetreatMark; contractMark?:ContractPulse; restlessMark?:RestlessMark; bloodArmyMark?:BloodArmyMark; swordMark?:SkeletonSwordMark; manorMark?:ManorMark; necropolisMark?:NecropolisMark; armyMark?:SkeletonArmyMark; madnessMark?:MadnessMark; gardenMark?:GardenMark; farewellMark?:FarewellMark; edictMark?:EdictMark; judgmentMark?:JudgmentMark; judgmentShot?:JudgmentShot; wildWrathMark?:WildWrathMark; wrathMark?:WrathMark; havenMark?:HavenMark; groveMark?:GroveMark; barrowMark?:BarrowMark; wildGathering?:WildGatheringMark; naturalSelection?:NaturalSelectionMark; frostwaterMark?:FrostwaterMark; hellSunRows?: readonly HellSunRow[]; pillarMark?: PillarMark; solarWallPenalty?: SolarWallPenalty; fateCoin?: FateCoinOutcome; sunDiceFace?: DieFace; ledgerArmor?: readonly Point[]; ledgerArmorValues?:readonly number[]; ledgerDeck?:Point; ledgerDraws?: readonly (()=>Point|null)[]; duelHeroMarks?: readonly Point[]; duelDeckMarks?: readonly DuelDeckMark[]; resetMode?: 'gray-life'|'gray-time'; resetTo?: Point; chaosWaves?: number; chaosMarks?: readonly ChaosMark[]; timeMarks?: readonly Point[]; forestMarks?: readonly Point[]; primevalMarks?: readonly PrimevalMark[]; verdict?: Verdict; codexTargets?: () => readonly CodexHandMark[]; sphereHits?: readonly SphereHit[]; sphereMana?: number; hydraStrikes?: readonly HydraStrike[]; hydraConsumed?: number; doomInfall?: readonly Point[]; cardId?: string; confirmedSelection?: boolean; green?: GreenArt };
export type SpellAnchors = {
  hero: (side: PlayerId) => Point | null;
  board: (side: PlayerId) => (Point & { width: number }) | null;
  deck?: (side:PlayerId)=>Point|null;
  resource?: (side:PlayerId,color:ManaColor)=>Point|null;
  field?: (instanceId:string)=>Point|null;
  draw?: (side:PlayerId, localId?:string)=>Point|null;
  graveyard?: (side: PlayerId) => Point | null;
  codexHand?: () => readonly CodexHandMark[];
  naturalSelection?: NaturalSelectionResult;
  gardenHand?: (marks:readonly GardenDiscount[])=>readonly {at:Point;amount:number}[];
  farewellResult?: FarewellResult;
  edictResult?: EdictResult;
  edictHand?: (marks:readonly EdictDiscount[])=>readonly {at:Point;color:ManaColor;amount:number}[];
  judgmentLedger?: readonly JudgmentLedger[];
  noRetreatResult?: NoRetreatResult;
  wildWrathResult?: WildWrathResult;
  wrathResult?: WrathResult;
  havenResult?: HavenResult;
  flanks?: (side: PlayerId) => (Point & { width: number })[];
  target: (ref: TargetRef) => Point | null;
  slot?: (side:PlayerId, index:number)=>Point|null;
  owner?: (ref: TargetRef) => PlayerId | undefined;
};

export const spellSeed = (text: string) => Array.from(text).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const otherSide = (side: PlayerId): PlayerId => side === 'player' ? 'ai' : 'player';

const restore=new Set(['HEAL_HERO','HEAL_TARGET','RANDOM_HEAL_HERO','HEAL_ALL_FRIENDLY_CREATURES','REMOVE_CREATURE_STATUS']);
const relocation=new Set(['BOUNCE_MINION','MOVE_CREATURE_ADJACENT','PHASE_TARGET_UNTIL_OWNER_TURN','PUT_CREATURE_UNDER_DECK','HOLD_CREATURE_TIME']);
const lock=new Set(['TAP_MINION','FORBID_COMBAT','REDUCE_ATTACK','WEAKEN_HIGH_ATTACK_THIS_TURN','APPLY_STATUS','APPLY_STATUS_BY_TARGET_STATE',
  'SEARING_CENTER_BURN','GRANT_POISON','MARK_GRAVE_RESOURCE_DENIAL','LOCK_CENTER_SLOTS','CAP_COMBAT_ATTACK_UNTIL_CASTER_START',
  'TRIGGER_OR_APPLY_BOARD_BLEEDING','FOREST_RECLAIM_BLEEDING','COLLAPSE_ENEMY_WET_FREEZE','PREVENT_NEXT_HEAL','MARK_DARK_CHAINS','WATER_KNIFE_VOLLEY','SWORD_GRAVE_DISARM']);
const delayed=new Set(['SCHEDULE_METEOR','SCHEDULE_TURN_EFFECTS','SCHEDULE_DRAW_CARDS','REVERSE_RAIN_TICK']);
const mana=new Set(['GAIN_COLOR_MANA','MODIFY_COLOR_MAX_MANA','GAIN_TEMP_MANA','REMOVE_ENEMY_RESOURCE','TIME_FOR_MANA','GAIN_X_GRAVE_RESOURCE',
  'GAIN_GRAVEYARD_RESOURCE','STORE_BLUE_MANA','REFRESH_BLUE_MANA','GAIN_CLOCK_TIME','GAIN_CLOCK_IF_BEHIND_ONCE','MANA_SLINGSHOT','BURN_OWN_GRAVEYARD']);
const takesCards=(e:CardEffect)=>e.type.startsWith('DRAW_')||e.type==='X_DRAW'||e.type==='TAKE_NAMED_CARDS'||e.type==='EXILE_SELECTED_DRAW'||
  e.type==='ADD_GENERATED_CARD_TO_HAND'||e.type==='RANDOM_GENERATED_CARD'||e.type==='TRANSFORM_MEAT_IN_HAND'||e.type==='BUFF_CREATURES_IN_HAND';
function signatureFor(kind:SpellKind, effects:CardEffect[]):SpellSignature {
  const has=(set:Set<string>)=>effects.some(e=>set.has(e.type));
  if(kind==='bolt')return 'impact';
  if(kind==='shield')return 'ward';
  if(has(delayed))return 'countdown';
  if(has(restore))return 'restore';
  if(has(relocation))return 'rift';
  if((kind==='ritual'||kind==='veil')&&has(mana))return 'mana';
  if((kind==='ritual'||kind==='veil')&&effects.some(takesCards))return 'insight';
  if(kind==='wave')return !effects.some(activatesDamage)&&has(lock)?'bind':'surge';
  if(kind==='growth')return 'bloom';
  if(has(lock))return 'bind';
  return 'invoke';
}
function localKind(effects: CardEffect[], fallback: SpellKind = 'veil'): SpellKind {
  if (effects.some(activatesDamage)) return 'bolt';
  if (effects.some(e => guard.has(e.type) || (e.type === 'GRAY_CORE' && e.action === 'TIMED_HEALTH'))) return 'shield';
  if (effects.some(activatesBuff) || effects.some(e=>restore.has(e.type))) return 'growth';
  return fallback;
}
function heroBuff(e: CardEffect) {
  return e.type === 'ARMOR_PER_FULL_HEALTH_ALLY' || e.type === 'INCREASE_MAX_HP' || e.type === 'X_GAIN_ARMOR' ||
    e.type === 'ARMOR_HERO_IF_TARGET_KEYWORD' ||
    (e.type === 'GAIN_ARMOR' && e.target !== 'TARGET');
}

const ASHES_AFTER_BATTLEFIELD = 'glo-ctl-red-15';

/** This spell's affected creatures are not known until both choices resolve. */
export function planResolvedSpellImpact(
  event: Extract<GameEvent, { type: 'DAMAGE_DEALT' }>,
  at: Point,
): SpellCue | undefined {
  const red=planRedLiteDeferredImpact(event,at);if(red)return red;
  if (![ASHES_AFTER_BATTLEFIELD,'gbr-v2-red-103','gbr-v2-red-106','gbr-v2-red-107','gbr-v2-red-108','gbr-v2-red-132'].includes(event.sourceCardId??'') || event.target.kind !== 'MINION' || event.amount <= 0) return;
  return {
    kind: 'wave', motif: 'fire', cardId: event.sourceCardId, at, width: 72, scale: .84,
    delay: 0, impact: 'sweep', signature: 'surge',
    glow: palette.RED.glow, accent: '#e3a098', core: palette.RED.core,
    seed: spellSeed(event.sourceCardId + ':' + event.id),
  };
}

/** GBR casts are shown by their actual resolution events; delayed/choice spells
 * show a ritual first and don't pretend to hit an unselected creature. */
function gbrSpellShowcase(card: CardDefinition, cast: SpellCast, anchors: SpellAnchors, batch: readonly GameEvent[]):SpellCue[]|undefined {
  if(!card.id.startsWith('gbr-v2-') || (card.type!=='SORCERY'&&card.type!=='INSTANT'&&card.type!=='ALTAR'))return;
  const red=card.color==='RED',blue=card.color==='BLUE',row=Number(card.id.slice(-3));
  const own=anchors.board(cast.playerId)??anchors.hero(cast.playerId);
  const foe=anchors.board(otherSide(cast.playerId))??anchors.hero(otherSide(cast.playerId));
  if(!own&&!foe)return [];
  const motif:Motif=red?'fire':blue?([100,130,153].includes(row)?'frost':'water'):'vine';
  const tint=palette[red?'RED':blue?'BLUE':'GREEN'];
  const colors={glow:tint.glow,accent:red?'#ffb442':blue?'#a4dfff':'#d2f978',core:tint.core};
  const cue=(kind:SpellKind,at:Point,signature:SpellSignature,delay=0,extra:Partial<SpellCue>={}):SpellCue=>({
    kind,at,cardId:card.id,motif,...colors,signature,delay,scale:card.rarity==='LEGENDARY'?1.22:1.0,seed:spellSeed(cast.id+delay),...extra,
  });
  if(red&&row===130&&(cast.target||cast.targets?.length===1)){
    const ref=cast.target??cast.targets![0],at=anchors.target(ref);
    if(at){
      const impact=batch.filter((e):e is Extract<GameEvent,{type:'DAMAGE_DEALT'}>=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===card.id&&e.sourceInstanceId===cast.instanceId);
      const damage=impact.reduce((sum,e)=>sum+e.amount,0),armor=impact.reduce((sum,e)=>sum+(e.armorAbsorbed??0),0);
      const grayResult=impact.length?[['ความเสียหาย HP '+damage,'HP damage '+damage],['เกราะที่รับความเสียหาย '+armor,'Armor absorbed '+armor]] as import('./grayResultSummary').GrayResultLine[]:undefined;
      return [cue('bolt',at,'impact',0,{from:{x:at.x+127,y:at.y-267},cinematic:'legendaryMeteor',impact:'hit',grayResult})];
    }
  }
  if(red&&[103,106,107,108].includes(row))return own?[cue('ritual',own,'countdown',0,{motif:'fire',width:180})]:[];
  if(red&&[82,83,84,134,135].includes(row))return own?[cue('ritual',own,'invoke',0,{motif:row<100?'steel':'fire',width:152})]:[];
  const events:GameEvent[]=[];const start=batch.findIndex(e=>e.id===cast.id);
  for(let i=start+1;start>=0&&i<batch.length;i++){
    const e=batch[i];if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED')break;
    if((e.type==='DAMAGE_DEALT'&&e.sourcePlayerId===cast.playerId&&e.sourceCardId===card.id&&(e.amount>0||e.armorAbsorbed))||
      (e.type==='STATUS_APPLIED'&&e.sourcePlayerId===cast.playerId&&(!e.sourceCardId||e.sourceCardId===card.id)))events.push(e);
  }
  const result:SpellCue[]=[];const seen=new Set<string>();
  for(const event of events){
    if(event.type!=='DAMAGE_DEALT'&&event.type!=='STATUS_APPLIED')continue;
    const at=anchors.target(event.target);if(!at)continue;
    // One impact per distinct target and event style; keep crowded 14-slot boards bounded.
    const key=at.x+':'+at.y+':'+event.type+':'+(event.type==='STATUS_APPLIED'?event.status:'hit');
    if(seen.has(key)||result.length>=16)continue;seen.add(key);
    const delay=Math.min(420,result.length*38);
    result.push(event.type==='DAMAGE_DEALT'
      ?cue('bolt',at,'impact',delay,{from:own??undefined,impact:'hit'})
      :cue('veil',at,'bind',delay,{motif:event.status==='freeze'?'frost':event.status==='wet'?'water':event.status==='burn'?'fire':motif}));
  }
  if(result.length)return result;
  const selected=(cast.targets??(cast.target?[cast.target]:[])).map(t=>anchors.target(t)).filter((p):p is Point=>Boolean(p));
  if(selected.length)return selected.slice(0,7).map((at,i)=>cue('veil',at,'invoke',i*35));
  return [cue(row===151&&!blue?'growth':'ritual',own??foe!,row===151&&!blue?'bloom':'invoke',0,{width:140})];
}

export function planSpellShowcase(card: CardDefinition, cast: SpellCast, anchors: SpellAnchors, batch: readonly GameEvent[] = []): SpellCue[] {
  if(GRAY_V2_CINEMATIC_IDS.has(card.id))return planGrayV2Cinematic(cast,anchors,batch);
  if(card.id===ARMORY_ID){const cue=planArmory(cast,anchors,batch);return cue?[cue]:[];}
  if(card.id===FRIED_RICE_ID){const cue=planFriedRice(cast,anchors,batch);return cue?[cue]:[];}
  if(card.id===RESTLESS_DEAD_ID&&batch.some(e=>e.type==='RESTLESS_DEAD_RESOLVED'&&e.instanceId===cast.instanceId))return [];
  if(card.id===BLOOD_ARMY_ID&&batch.some(e=>e.type==='BLOOD_ARMY_RESOLVED'&&e.instanceId===cast.instanceId))return [];
  if(card.id===SKELETON_ARMY_ID&&batch.some(e=>e.type==='SKELETON_ARMY_RESOLVED'&&e.instanceId===cast.instanceId))return [];
  if(card.id===MADNESS_ID&&batch.some(e=>e.type==='MADNESS_INFUSION_RESOLVED'&&e.instanceId===cast.instanceId))return [];
  if(card.id===TOFU_FAREWELL_ID){const cue=planTofuFarewell(anchors.farewellResult??{side:cast.playerId,count:0,maxGain:0,heal:0,boardSlots:[],banned:false},anchors);return cue?[cue]:[];}
  if(card.id===EDEN_EDICT_ID){const cue=planEdenEdict(anchors.edictResult??{side:cast.playerId,heal:0,discounts:[],privateHand:cast.playerId==='player'},anchors);return cue?[cue]:[];}
  if(card.id===CATHEDRAL_JUDGMENT_ID){const cue=planCathedralJudgment(cast.playerId,anchors,anchors.judgmentLedger??[]);return cue?[cue]:[];}
  if(card.id===EXCALIBUR_ID)return [];
  if(card.id===ROYAL_MOBILIZATION_ID){const result=batch.find((e):e is Extract<GameEvent,{type:'ROYAL_MOBILIZATION_RESOLVED'}>=>e.type==='ROYAL_MOBILIZATION_RESOLVED'&&e.instanceId===cast.instanceId&&e.playerId===cast.playerId);const cue=result?planMobilize(result,anchors):null;return cue?[cue]:[];}
  if(card.id===IMPERIAL_COMMAND_ID){const result=batch.find((e):e is Extract<GameEvent,{type:'IMPERIAL_COMMAND_RESOLVED'}>=>e.type==='IMPERIAL_COMMAND_RESOLVED'&&e.instanceId===cast.instanceId&&e.playerId===cast.playerId);const cue=result?planImperialCommand(result,anchors):null;return cue?[cue]:[];}
  if(card.id===UNCLOTHED_KING_ID)return [];
  if(card.id===NO_RETREAT_ID){const cue=planNoRetreat(anchors.noRetreatResult??{side:cast.playerId,buffs:[]},anchors);return cue?[cue]:[];}
  if(card.id===WILD_WRATH_ID){const cue=planWildWrath(anchors.wildWrathResult??{side:cast.playerId,buffs:[]},anchors);return cue?[cue]:[];}
  if(card.id===FOREST_WRATH_ID){const cue=planForestWrath(anchors.wrathResult??{side:cast.playerId,hits:[]},anchors);return cue?[cue]:[];}
  if(card.id===HEDGEHOG_HAVEN_ID&&anchors.havenResult){const cue=planHedgehogHaven(anchors.havenResult,anchors);return cue?[cue]:[];}
  if(card.id===WILD_GATHERING_ID)return planWildGathering(cast.playerId,anchors);
  if(card.id===NATURAL_SELECTION_ID)return planNaturalSelection(cast.playerId,anchors,anchors.naturalSelection??{tiers:[],enhanced:false});
  if(card.id===HELL_SUN_ID){
    const row=(side:PlayerId)=>anchors.board(side)??(anchors.hero(side)?{...anchors.hero(side)!,width:280}:null);
    return planHellSun(row(cast.playerId),row(otherSide(cast.playerId)));
  }
  if(card.id===FROSTWATER_ID&&batch.some(e=>e.type==='FROSTWATER_SWORD_STRUCK'&&e.instanceId===cast.instanceId))return [];
  if(card.id===INFERNAL_PILLARS_ID&&batch.some(e=>e.type==='INFERNAL_PILLAR_ERUPTED'&&e.instanceId===cast.instanceId))return [];
  if(card.id===SOLAR_WALL_ID){
    const own=anchors.board(cast.playerId), enemy=anchors.board(otherSide(cast.playerId));
    return planSolarWall(own??anchors.hero(cast.playerId),enemy??anchors.hero(otherSide(cast.playerId)),Math.max(own?.width??0,enemy?.width??0,280));
  }
  if(card.id===FATE_SUN_ID){
    const result=batch.find((e):e is Extract<GameEvent,{type:'FATE_SUN_RESOLVED'}>=>e.type==='FATE_SUN_RESOLVED'&&e.instanceId===cast.instanceId&&e.playerId===cast.playerId);
    if(!result)return [];
    const own=anchors.board(cast.playerId),foe=anchors.board(otherSide(cast.playerId));
    return [planFateSun(result,own??anchors.hero(cast.playerId),foe??anchors.hero(otherSide(cast.playerId)),Math.max(own?.width??0,foe?.width??0,280))];
  }
  if(card.id===SUN_DICE_ID){
    const rolled=batch.find((e):e is Extract<GameEvent,{type:'SUN_DICE_ROLLED'}>=>e.type==='SUN_DICE_ROLLED'&&e.instanceId===cast.instanceId&&e.playerId===cast.playerId);
    if(!rolled)return [];
    const own=anchors.board(cast.playerId),foe=anchors.board(otherSide(cast.playerId));
    return [planSunDiceRoll(rolled,own??anchors.hero(cast.playerId),foe??anchors.hero(otherSide(cast.playerId)),Math.max(own?.width??0,foe?.width??0,280))];
  }

  const redLite=planRedLiteSpell(card,cast,anchors,batch);if(redLite!==undefined)return redLite;
  const gbr=gbrSpellShowcase(card,cast,anchors,batch);if(gbr!==undefined)return gbr;
  if (card.id === ASHES_AFTER_BATTLEFIELD || card.id === TIME_FIELD_ID || card.id === COSMIC_RESET_ID) return [];
  if(card.id===LEDGER_ID){const cue=planSevenCities(cast,anchors,batch);return cue?[cue]:[];}
  if(card.id===TIME_DUEL_ID){const cue=planTimeDuel(cast,anchors,batch);return cue?[cue]:[];}
  if(card.id===TIME_CHAOS_ID){const cue=planTimeChaos(cast,anchors,batch);return cue?[cue]:[];}
  if(['ccr-green-149','ccr-green-152','ccr-green-153'].includes(card.id)){
    const grave=card.id==='ccr-green-149',thorns=card.id==='ccr-green-152';
    const targetSide=thorns?otherSide(cast.playerId):cast.playerId;
    const at=(grave?anchors.graveyard?.(cast.playerId):null)??anchors.board(targetSide)??anchors.hero(targetSide);
    if(!at)return [];
    return [{kind:grave?'ritual':'wave',cardId:card.id,at,motif:'vine',
      signature:grave?'invoke':thorns?'bind':'surge',width:'width' in at?Number(at.width):180,
      glow:thorns?'#a34c31':'#3c9e50',accent:thorns?'#ffab36':'#98ec69',core:'#f7ffd4',
      delay:0,scale:1.08,seed:spellSeed(cast.id)}];
  }
  if(['ccr-yellow-034','ccr-yellow-037','ccr-yellow-103','ccr-yellow-107','ccr-yellow-128','ccr-black-037','ccr-black-043','ccr-black-045','ccr-green-082'].includes(card.id)){
    const enemy=otherSide(cast.playerId),purple=card.color==='BLACK',nature=card.color==='GREEN';
    const tactical=['ccr-yellow-103','ccr-yellow-107','ccr-yellow-128','ccr-black-045'].includes(card.id);
    const grave=['ccr-black-037','ccr-green-082'].includes(card.id);
    const opponent=['ccr-yellow-034','ccr-black-043','ccr-black-045'].includes(card.id);
    const side=opponent?enemy:cast.playerId;
    const at=(tactical?anchors.deck?.(side):grave?anchors.graveyard?.(side):undefined)??anchors.board(side)??anchors.hero(side);
    if(!at)return [];
    const cue:SpellCue={kind:nature?'growth':card.id==='ccr-black-043'?'wave':'ritual',cardId:card.id,at,
      signature:nature?'bloom':tactical?'mana':opponent?'bind':'invoke',motif:nature?'vine':purple?'shadow':'steel',
      glow:nature?'#44b044':purple?'#913def':'#e3a23f',accent:nature?'#a4f75d':purple?'#ee8edd':'#fbd989',
      core:nature?'#f5ffd2':purple?'#ffe5ff':'#fff2ce',delay:0,scale:opponent?.84:1,seed:spellSeed(cast.id)};
    return [cue,{...cue,kind:nature?'growth':'wave',signature:opponent?'bind':'surge',delay:170,scale:.68,seed:spellSeed(cast.id+1)}];
  }
  if (['ccr-blue-131','ccr-blue-132','ccr-blue-133','ccr-blue-138','ccr-blue-139','ccr-blue-140','ccr-black-083','ccr-black-091','dec11-blue-054'].includes(card.id)){
    const prison=card.id==='dec11-blue-054',caster=cast.playerId,foe=otherSide(caster);
    const own=['ccr-blue-131','ccr-blue-138','ccr-black-083','ccr-black-091'].includes(card.id);
    const shadow=card.color==='BLACK',water=['ccr-blue-131','ccr-blue-132','ccr-blue-138'].includes(card.id);
    const points=prison?[anchors.slot?.(caster,3)??anchors.board(caster),anchors.slot?.(foe,3)??anchors.board(foe)]:
      [(cast.target&&anchors.target(cast.target))??(card.id==='ccr-blue-131'?anchors.deck?.(caster):undefined)??anchors.board(own?caster:foe)];
    return points.flatMap((at,i):SpellCue[]=>at?[{kind:prison?'growth':own?'ritual':'wave',cardId:card.id,at,
      motif:shadow?'shadow':water?'water':'frost',signature:prison?'ward':own?'invoke':'surge',
      glow:shadow?'#8b49eb':water?'#27b8f5':'#5368fa',accent:shadow?'#e69bfa':'#9ee9ff',
      core:shadow?'#f8dfff':'#e5fdff',delay:i*100,scale:prison?1.12:.94,seed:spellSeed(cast.id+':'+i)}]:[]);
  }
  if(['ccr-black-039','ccr-black-073','dec12-black-006','ccr-green-116','ccr-green-124','ccr-blue-042'].includes(card.id)){
    const black=card.color==='BLACK',green=card.color==='GREEN',blood=card.id==='ccr-black-073';
    const at=(cast.target&&anchors.target(cast.target))??anchors.board(blood?otherSide(cast.playerId):cast.playerId)??anchors.hero(cast.playerId);
    return at?[{kind:blood?'wave':green?'growth':card.id==='dec12-black-006'?'shield':'ritual',cardId:card.id,at,
      motif:black?'shadow':green?'vine':'water',signature:blood?'surge':green?'bloom':'ward',delay:0,scale:1.06,
      glow:blood?'#ab1453':black?'#9257d8':green?'#35a257':'#258cce',accent:blood?'#ff7f99':black?'#efabfc':green?'#acf877':'#88ecff',core:'#f7f8ff',seed:spellSeed(cast.id)}]:[];
  }
  if(card.salvageSpell){
    const at=anchors.board(cast.playerId)??anchors.hero(cast.playerId);
    return at?[{kind:'ritual',cardId:card.id,at,motif:'water',signature:'restore',
      glow:'#2baed6',accent:'#85f5dc',core:'#f5ffc4',delay:0,scale:.95,seed:spellSeed(cast.id)}]:[];
  }
  if (card.id === 'ccr-blue-083') {
    const from = anchors.board(cast.playerId) ?? anchors.hero(cast.playerId);
    const first = batch.findIndex(e => e.id === cast.id);
    const cues: SpellCue[] = [];
    if (first >= 0) for (let i = first + 1; i < batch.length && cues.length < 2; i += 1) {
      const event = batch[i];
      if (event.type === 'SPELL_CAST' || event.type === 'CARD_PLAYED') break;
      if (event.type !== 'DAMAGE_DEALT' || event.sourceCardId !== card.id ||
          event.sourceInstanceId !== cast.instanceId || event.target.kind !== 'MINION') continue;
      const at = anchors.target(event.target);
      if (!at) continue;
      cues.push({kind:'bolt',cardId:card.id,at,from:from??undefined,glow:'#48b8fe',
        accent:'#a6e6ff',core:'#effdff',motif:'frost',signature:'impact',
        delay:cues.length*125,scale:.84,seed:spellSeed(event.id),impact:'hit'});
    }
    if (!cues.length && from) cues.push({kind:'ritual',cardId:card.id,at:from,
      glow:'#70bada',accent:'#bde6f7',core:'#effdff',motif:'frost',signature:'bind',
      delay:0,scale:.55,seed:spellSeed(cast.id)});
    return cues;
  }
  if(['ccr-yellow-126','ccr-yellow-104','ccr-yellow-108','ccr-yellow-109','ccr-yellow-110','glo-yel-030','glo-ctl-yel-03','glo-ctl-yel-05','glo-ctl-yel-06','glo-ctl-yel-11'].includes(card.id)){
    const enemy=card.id==='ccr-yellow-110',tribute=card.id==='ccr-yellow-104';
    const at=(cast.target&&anchors.target(cast.target))??(tribute?anchors.hero(cast.playerId):anchors.board(enemy?otherSide(cast.playerId):cast.playerId))??anchors.hero(cast.playerId);
    if(!at)return [];
    const style:SpellCue={kind:(enemy||card.id==='glo-ctl-yel-05')?'wave':(tribute||card.id==='glo-ctl-yel-11')?'shield':'ritual',cardId:card.id,at,
      width:'width' in at?Number(at.width):180,motif:tribute?'light':'steel',
      glow:enemy?'#a66b30':'#ecae48',accent:'#ffdd83',core:'#fff4cb',signature:enemy?'bind':(tribute||card.id==='glo-ctl-yel-11')?'ward':'invoke',
      delay:0,scale:1.06,seed:spellSeed(cast.id)};
    const subjects=batch.flatMap(e=>{
      if(e.type==='MINION_SUMMONED'&&e.playerId===cast.playerId&&['ccr-yellow-126','ccr-yellow-108','glo-yel-030'].includes(card.id))
        return [{at:anchors.slot?.(e.playerId,e.slotIndex),id:e.id}];
      if(e.type==='MINION_BUFFED'&&e.playerId===cast.playerId&&card.id==='glo-ctl-yel-11'&&e.healthDelta===5)
        return [{at:anchors.target({kind:'MINION',instanceId:e.targetInstanceId}),id:e.id}];
      return [];
    }).slice(0,4);
    return [style,...subjects.flatMap((x,i)=>x.at?[{...style,at:x.at,kind:'shield' as const,signature:'ward' as const,
      delay:120+i*80,scale:.78,seed:spellSeed(x.id)}]:[])];
  }
  if(['ccr-blue-033','ccr-blue-034','ccr-blue-059'].includes(card.id)){
    const at=(cast.target&&anchors.target(cast.target))??anchors.hero(cast.playerId);
    if(!at)return [];
    const water=card.id!=='ccr-blue-034',ice=card.id!=='ccr-blue-033';
    return [...(water?[{motif:'water' as const,glow:'#138fc6',accent:'#80fff2'}]:[]),
      ...(ice?[{motif:'frost' as const,glow:'#658ae4',accent:'#d0e4ff'}]:[])].map((style,i)=>({
        kind:'growth',cardId:card.id,at,core:'#f8ffff',signature:'bind',delay:140*i,scale:.98,seed:spellSeed(cast.id+i),...style}));
  }
  if(['ccr-blue-047','ccr-blue-058','ccr-green-110','glo-grn-028'].includes(card.id)){
    const green=card.color==='GREEN',at=green?anchors.board(cast.playerId)??anchors.hero(cast.playerId):anchors.hero(cast.playerId);
    if(!at)return [];
    return [{kind:green?'wave':card.id==='ccr-blue-058'?'growth':'ritual',cardId:card.id,at,
      width:'width' in at?Number(at.width):180,motif:green?'vine':'water',glow:green?'#7f9b39':'#1a9bda',
      accent:green?'#f89274':'#a3ffec',core:'#f6ffe1',signature:green?'surge':card.id==='ccr-blue-058'?'restore':'countdown',
      delay:0,scale:1.12,seed:spellSeed(cast.id)}];
  }
  if(card.id==='ccr-blue-135'){
    const sides=[cast.playerId,otherSide(cast.playerId)];
    return sides.flatMap((side,i)=>{
      const at=anchors.board(side)??anchors.hero(side);
      return at?[{kind:'wave',cardId:card.id,at,width:'width' in at?Number(at.width):250,motif:'water',
        glow:'#488cc5',accent:'#93e2ee',core:'#eafaff',signature:'surge',impact:'sweep',
        scale:1.11,delay:i*90,seed:spellSeed(cast.id+side)}]:[];
    });
  }
  if(['ccr-green-081','ccr-green-084','ccr-green-113','ccr-green-114','ccr-green-117','ccr-green-118','ccr-blue-038','ccr-blue-044'].includes(card.id)){
    const dark=card.id==='ccr-green-117',ocean=card.color==='BLUE';
    const at=(card.id==='ccr-green-084'||card.id==='ccr-green-113'?anchors.board(otherSide(cast.playerId)):undefined)
      ??(card.id==='ccr-green-118'?anchors.graveyard?.(cast.playerId):undefined)
      ??(card.id==='ccr-blue-044'?anchors.deck?.(cast.playerId):undefined)
      ??anchors.board(cast.playerId)??anchors.hero(cast.playerId);
    if(!at)return [];
    const main:SpellCue={kind:card.id==='ccr-green-114'?'ritual':'growth',cardId:card.id,at,
      glow:ocean?'#157ec7':dark?'#a84873':'#4d9c4d',
      accent:ocean?'#99faff':dark?'#f39f72':'#b2fa7d',core:'#ecffcb',
      motif:ocean?'water':dark?'shadow':'vine',
      signature:card.id==='ccr-green-114'||card.id==='ccr-blue-038'?'mana':'bloom',
      delay:0,scale:1.07,seed:spellSeed(cast.id)};
    const sprouts:SpellCue[]=batch.filter((e):e is Extract<GameEvent,{type:'STATUS_APPLIED'}>=>e.type==='STATUS_APPLIED'&&e.sourcePlayerId===cast.playerId&&e.status==='spore')
      .slice(0,6).flatMap((e,i)=>{const target=anchors.target(e.target);return target?[{...main,kind:'ritual',at:target,
        signature:'bind',delay:110+i*55,scale:.64,seed:spellSeed(e.id)}]:[];});
    return [main,...sprouts];
  }
  if(card.id==='ccr-blue-084'){
    const from=anchors.board(cast.playerId)??anchors.hero(cast.playerId);
    const after=batch.slice(Math.max(0,batch.findIndex(e=>e.id===cast.id)+1));
    const hits=after.filter(e=>e.type==='STATUS_APPLIED'&&e.sourcePlayerId===cast.playerId&&(e.status==='wet'||e.status==='freeze')).slice(0,8);
    const cues:SpellCue[]=hits.flatMap((e,i)=>{
      const at=e.type==='STATUS_APPLIED'&&anchors.target(e.target);
      if(!at)return [];
      const wet=e.type==='STATUS_APPLIED'&&e.status==='wet';
      return [{kind:'bolt',cardId:card.id,at,from:from??undefined,motif:wet?'water':'frost',signature:'impact',
        glow:wet?'#1fbbce':'#94b4ff',accent:wet?'#8bffeb':'#dae2ff',core:'#edffff',
        impact:'hit',scale:.91,delay:40+i*104,seed:spellSeed(e.id)}];
    });
    return cues.length?cues:from?[{kind:'ritual',cardId:card.id,at:from,motif:'frost',signature:'invoke',
      glow:'#7bdcff',accent:'#9da6ff',core:'#edf6ff',scale:.85,delay:0,seed:spellSeed(cast.id)}]:[];
  }
  if(['ccr-black-036','ccr-black-038','ccr-black-080','ccr-black-081'].includes(card.id)){
    const castStart=batch.findIndex(e=>e.id===cast.id);
    const following=batch.slice(castStart+1);
    const nextCast=following.findIndex(e=>e.type==='SPELL_CAST');
    const summoned=(nextCast>=0?following.slice(0,nextCast):following).filter((e):e is Extract<GameEvent,{type:'MINION_SUMMONED'}>=>e.type==='MINION_SUMMONED'&&e.playerId===cast.playerId);
    const at=anchors.board(cast.playerId)??anchors.hero(cast.playerId);
    if(!at)return [];
    const styles=card.id==='ccr-black-038'?['#aa3cad','#ff99ce']:card.id==='ccr-black-080'?['#6867e2','#c2b9ff']:
      card.id==='ccr-black-081'?['#53499c','#c0a6ff']:['#792cf2','#b596ff'];
    const base:SpellCue={kind:'ritual',cardId:card.id,at,motif:'shadow',signature:'invoke',glow:styles[0],accent:styles[1],
      core:'#fff0e2',scale:summoned.length>2?1.15:1.02,delay:0,seed:spellSeed(cast.id)};
    const slotCues:SpellCue[]=summoned.flatMap((e,i)=>{
      const where=anchors.slot?.(e.playerId,e.slotIndex);
      if(!where)return [];
      const transformed=e.cardId==='ccr-black-047'||e.cardId==='ccr-black-018';
      return [{...base,kind:transformed?'growth':'ritual',at:where,signature:transformed?'rift':'invoke',
        glow:transformed?styles[1]:styles[0],accent:transformed?'#ffe6d3':styles[1],
        scale:transformed?1.01:.71,delay:150+i*(card.id==='ccr-black-081'?80:135),seed:spellSeed(e.id)}];
    });
    return [base,...slotCues];
  }
  if(card.id==='ccr-green-085'){
    const cues=batch.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='bleeding'&&e.sourcePlayerId===cast.playerId)
      .flatMap((e,i)=>{
        const at=e.type==='STATUS_APPLIED'?anchors.target(e.target):undefined;
        return at?[{kind:'bolt' as const,cardId:card.id,at,from:anchors.hero(cast.playerId)??undefined,motif:'vine' as const,
          glow:'#9ee15b',accent:'#f05572',core:'#f8ffca',signature:'impact' as const,impact:'hit' as const,
          delay:i*120,scale:1.12,seed:spellSeed(e.id)}]:[];
      });
    if(cues.length)return cues;
    const from=anchors.hero(cast.playerId);
    return from?[{kind:'ritual',cardId:card.id,at:from,glow:'#649954',accent:'#f05572',core:'#f8ffca',
      motif:'vine',signature:'invoke',delay:0,scale:.7,seed:spellSeed(cast.id)}]:[];
  }
  if(['ccr-black-074','ccr-black-084','ccr-black-086','ccr-blue-088','ccr-green-070'].includes(card.id)){
    const at=(cast.target&&anchors.target(cast.target))??anchors.hero(cast.playerId);
    if(!at)return [];
    const spirit=card.color==='BLACK',guarding=card.color==='GREEN';
    return [{
      kind:guarding?'shield':'ritual',cardId:card.id,at,
      glow:guarding?'#6ef1a1':spirit?'#9a5cda':'#4bcfff',
      accent:guarding?'#d9ff9a':spirit?'#f4a9ef':'#abf9ff',core:'#fff5e3',
      motif:guarding?'vine':spirit?'shadow':'arcane',
      signature:guarding?'ward':['ccr-black-084','ccr-black-086'].includes(card.id)?'rift':'mana',
      delay:0,scale:guarding?.95:1.1,seed:spellSeed(cast.id),
    }];
  }
  if (['ccr-blue-096','ccr-blue-097','ccr-blue-103'].includes(card.id)) {
    const at=anchors.board(otherSide(cast.playerId)) ?? anchors.hero(cast.playerId);
    if(!at)return [];
    const styles = [
      {motif:'water' as const,glow:'#14a0a8',accent:'#79ffe1',core:'#e1fffc'},
      {motif:'frost' as const,glow:'#686fe4',accent:'#c5e9ff',core:'#f0f7ff'},
    ];
    return (card.id==='ccr-blue-103'?styles:[styles[card.id==='ccr-blue-097'?1:0]]).map((style,i)=>({
      kind:'wave',cardId:card.id,at,width:'width' in at?Number(at.width):280,
      signature:'surge',impact:'sweep',delay:i*125,scale:1.18,seed:spellSeed(cast.id+i),...style}));
  }
  if(card.id==='ccr-black-034'){
    const at=anchors.hero(otherSide(cast.playerId));
    if(at)return [{kind:'growth',cardId:card.id,at,glow:'#a81a62',accent:'#ff75ab',core:'#ffdfed',
      motif:'shadow',signature:'bind',scale:.84,delay:0,seed:spellSeed(cast.id)}];
  }
  if (card.id==='ccr-blue-035'||card.id==='ccr-blue-098') {
    const at=(cast.target && anchors.target(cast.target)) ?? anchors.board(otherSide(cast.playerId));
    if(at)return [{kind:'growth',cardId:card.id,at,glow:'#589dc8',accent:'#b4e7ff',core:'#effcff',
      motif:'frost',signature:'bind',scale:card.id==='ccr-blue-098'?1.04:.74,delay:0,seed:spellSeed(cast.id)}];
  }
  if (card.id==='ccr-green-078') {
    const at=anchors.deck?.(cast.playerId) ?? anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
    if(at)return [{kind:'ritual',cardId:card.id,at,glow:'#56b36e',accent:'#b3e583',core:'#f4ffdb',
      motif:'vine',signature:'insight',scale:.85,delay:0,seed:spellSeed(cast.id)}];
  }
  if (card.id === 'ccr-yellow-078') {
    const field=batch.find(e=>e.type==='FIELD_UNTAPPED'&&e.sourceCardId===card.id);
    const at=field?.type==='FIELD_UNTAPPED' ? anchors.field?.(field.instanceId) ?? anchors.board(field.ownerId) : anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
    return at?[{kind:field?'shield':'ritual',cardId:card.id,at,glow:'#d69c43',accent:'#ffe2a6',core:'#fff6d3',
      motif:'steel',signature:'ward',scale:.94,delay:0,seed:spellSeed(cast.id)}]:[];
  }
  if (card.id === 'ccr-green-147') {
    const at=anchors.deck?.(cast.playerId) ?? anchors.board(cast.playerId);
    if (!at) return [];
    return ['#4cb874','#91dc53','#e5cc6e'].map((glow,i)=>({kind:'growth',cardId:card.id,at,glow,
      accent:'#b4f389',core:'#f2ffcd',motif:'vine',signature:'bloom',scale:.95+i*.17,delay:i*82,seed:spellSeed(cast.id+i)}));
  }
  if (['ccr-blue-049','ccr-blue-050','ccr-blue-056','ccr-blue-095'].includes(card.id)) {
    const at=anchors.draw?.(cast.playerId) ?? anchors.hero(cast.playerId);
    if(!at)return [];
    const dual=card.id==='ccr-blue-056'||card.id==='ccr-blue-095';
    const from=card.id==='ccr-blue-095'?anchors.graveyard?.(cast.playerId)??at:at;
    const styles = [
      {motif:'frost' as const,glow:'#7887f3',accent:'#c2e1ff',core:'#f1f5ff'},
      {motif:'water' as const,glow:'#26bbaa',accent:'#7cf1d8',core:'#e9fff9'},
    ];
    return (dual?styles:[styles[card.id==='ccr-blue-050'?1:0]]).map((style,i)=>({kind:'ritual',cardId:card.id,at,from,
      signature:'insight',scale:.79+i*.12,delay:i*145,seed:spellSeed(cast.id+i),...style}));
  }
  if (card.id === 'ccr-black-044') {
    const at=anchors.graveyard?.(cast.playerId) ?? anchors.board(cast.playerId);
    if (!at) return [];
    return [{kind:'ritual',cardId:card.id,at,glow:'#8441b4',accent:'#dc8fef',core:'#f9e0ff',
      motif:'shadow',signature:'rift',delay:0,scale:1,seed:spellSeed(cast.id)}];
  }
  if (card.id === 'ccr-blue-046') {
    const from=anchors.deck?.(cast.playerId) ?? anchors.hero(cast.playerId);
    if (!from) return [];
    const start=batch.findIndex(e=>e.id===cast.id);
    const draws: string[]=[];
    if (start>=0) for (const e of batch.slice(start+1)) {
      if (e.type==='CARD_PLAYED'||e.type==='SPELL_CAST') break;
      if (e.type==='CARD_DRAWN'&&e.playerId===cast.playerId) draws.push(e.instanceId);
      if (draws.length===2) break;
    }
    return (draws.length?draws:[undefined]).map((id,i)=>({kind:'ritual',cardId:card.id,from,
      at:(id&&anchors.draw?.(cast.playerId,id))||from,glow:'#3abacb',accent:'#8be6ed',core:'#e8ffff',
      motif:'water',signature:'insight',delay:i*130,scale:.9,seed:spellSeed(cast.id+':'+i)}));
  }
  if (card.id === 'ccr-blue-124' || card.id === 'ccr-blue-125') {
    const frost = card.id === 'ccr-blue-125';
    const style = frost
      ? {motif:'frost' as const,glow:'#7197ff',accent:'#bedaff',core:'#f4fbff'}
      : {motif:'water' as const,glow:'#139eae',accent:'#65e6db',core:'#d8fffa'};
    const waveCues: SpellCue[] = [];
    for (const side of [cast.playerId,otherSide(cast.playerId)]) {
      const at = anchors.board(side);
      if (at) waveCues.push({kind:'wave',cardId:card.id,at,width:at.width,
        delay:waveCues.length*115,scale:frost?.97:1.12,signature:'surge',impact:'sweep',
        seed:spellSeed(cast.id+side),...style});
    }
    return waveCues;
  }
  if (card.id === 'ccr-green-043') {
    const at = anchors.deck?.(cast.playerId) ?? anchors.hero(cast.playerId);
    if (at) return [{kind:'ritual',cardId:card.id,at,glow:'#59c773',accent:'#a9e69a',core:'#efffce',
      motif:'vine',signature:'insight',delay:0,scale:.9,seed:spellSeed(cast.id)}];
  }
  if (card.id === 'ccr-yellow-030' && cast.target) {
    const at = anchors.target(cast.target);
    if (!at) return [];
    return [{kind:'growth',cardId:card.id,at,glow:'#b9804d',accent:'#eac18a',core:'#fff3d5',
      motif:'steel',signature:'ward',delay:0,scale:.86,seed:spellSeed(cast.id)}];
  }
  if (card.id === 'ccr-green-039') {
    const from = anchors.deck?.(cast.playerId) ?? anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
    if (!from) return [];
    const castIndex = batch.findIndex(event => event.id === cast.id);
    const drawn = castIndex < 0 ? undefined : batch.slice(castIndex + 1).findIndex(event =>
      event.type === 'CARD_DRAWN' && event.playerId === cast.playerId || event.type === 'SPELL_CAST' || event.type === 'CARD_PLAYED');
    const event = drawn === undefined || drawn < 0 ? undefined : batch[castIndex + 1 + drawn];
    const at = (event?.type === 'CARD_DRAWN' ? anchors.draw?.(cast.playerId,event.instanceId) : null) ??
      anchors.hero(cast.playerId) ?? from;
    return [{kind:'ritual',cardId:card.id,from,at,glow:'#62cf81',accent:'#afed8e',core:'#edffe3',
      motif:'vine',signature:'insight',delay:0,scale:.84,seed:spellSeed(cast.id)}];
  }
  if (card.id === 'ccr-black-031') {
    const hero = anchors.hero(cast.playerId);
    const at = anchors.board(cast.playerId) ?? hero;
    if (!at) return [];
    return [{kind:'ritual',cardId:card.id,from:hero??undefined,at,glow:'#973cca',accent:'#e499e8',core:'#f8d8ff',
      motif:'shadow',signature:'mana',delay:150,scale:1.06,seed:spellSeed(cast.id)}];
  }
  if (card.id === 'ccr-blue-043') {
    const deck = anchors.deck?.(cast.playerId) ?? anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
    if (!deck) return [];
    const start = batch.findIndex(e => e.id === cast.id);
    const received: string[] = [];
    if (start >= 0) for (let i = start + 1; i < batch.length && received.length < 2; i += 1) {
      const event = batch[i];
      if (event.type === 'SPELL_CAST' || event.type === 'CARD_PLAYED') break;
      if (event.type === 'CARD_DRAWN' && event.playerId === cast.playerId) received.push(event.instanceId);
    }
    const at = anchors.draw?.(cast.playerId, received[0]) ?? anchors.hero(cast.playerId) ?? deck;
    const cues: SpellCue[] = [{kind:'ritual',cardId:card.id,at,from:deck,glow:'#48b4e7',accent:'#7ce4ef',
      core:'#d5fff9',motif:'water',signature:'insight',delay:0,scale:1.03,seed:spellSeed(cast.id)}];
    if (received.length === 2) cues.push({...cues[0],at:anchors.draw?.(cast.playerId,received[1])??at,
      delay:175,scale:.8,seed:spellSeed(cast.id+':second')});
    return cues;
  }
  if (card.id === 'core-refresh-blk-077') {
    const center = anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
    const deck = anchors.deck?.(cast.playerId) ?? center;
    if (!deck) return [];
    const harvested = batch.some(e => e.type === 'GRAVEYARD_UPDATED' && e.playerId === cast.playerId &&
      e.removedCardIds?.includes(card.id));
    const from = harvested ? anchors.graveyard?.(cast.playerId) ?? deck : deck;
    const at = anchors.draw?.(cast.playerId) ?? center ?? deck;
    return [{kind:'ritual',cardId:card.id,at,from,glow:'#9168dd',accent:'#c5a5ff',core:'#ecddff',
      motif:'shadow',signature:'insight',delay:0,scale:1.05,seed:spellSeed(cast.id)}];
  }
  const grayTime = planGrayTimeSpellCast(cast, anchors);
  if (grayTime) return grayTime;
  if (card.type !== 'INSTANT' && card.type !== 'SORCERY' && card.type !== 'ALTAR') return [];
  const green = planGreenSpell(cast, anchors, batch);
  if (green) return green;
  const profile = spellShowcaseProfile(card);
  const effects = profile?.effects ?? allEffects(card);
  const direct = profile?.direct ?? effects.some(activatesDamage);
  const foe = otherSide(cast.playerId);
  if (card.id==='dec13-frost-023') {
    const row=anchors.board(foe);
    const hero=anchors.hero(foe);
    const origin=anchors.graveyard?.(cast.playerId)??anchors.hero(cast.playerId);
    if (!row&&!origin) return [];
    const seed=spellSeed(card.id+cast.id);
    const cues:SpellCue[]=[{kind:row?'wave':'ritual',cardId:card.id,at:row??origin!,width:row?.width,
      glow:'#52caff',accent:'#a6f3fb',core:'#e7fcff',motif:'water',seed,delay:0,scale:1.08,signature:'surge'}];
    if (hero&&(row||origin)) {
      const first=batch.findIndex(e=>e.id===cast.id);
      if(first!==-1)for(let i=first+1;i<batch.length&&cues.length<8;i++){
        const event=batch[i];
        if(event.type==='SPELL_CAST'||event.type==='CARD_PLAYED')break;
        if(event.type!=='STATUS_APPLIED'||event.sourceCardId!==card.id||event.sourceInstanceId!==cast.instanceId||
          event.sourcePlayerId!==cast.playerId||event.target.kind!=='HERO'||event.target.playerId!==foe||
          (event.status!=='wet'&&event.status!=='freeze'))continue;
        const cold=event.status==='freeze';
        cues.push({kind:'bolt',cardId:card.id,at:hero,from:row??origin!,
          glow:cold?'#91d9ff':'#4bdbe0',accent:cold?'#d2eeff':'#87fbf4',core:'#eaffff',
          motif:cold?'frost':'water',signature:'bind',scale:cold?.94:.8,
          seed:spellSeed(event.id),delay:225+(cues.length-1)*80});
      }
    }
    return cues;
  }
  if (card.id === FOREST_RECLAIM_ID) {
    const row=anchors.board(foe), at=row??anchors.hero(foe);
    if(!at)return [];
    const start=batch.findIndex(e=>e.id===cast.id), marks:Point[]=[];
    const seen=new Set<string>();
    for(let i=start+1;start>=0&&i<batch.length;i++){
      const e=batch[i];
      if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED'||e.type==='FINAL_TRIGGER_FIRED')break;
      if(e.type!=='STATUS_APPLIED'||e.sourcePlayerId!==cast.playerId||e.status!=='bleeding'||
        e.target.kind!=='MINION'||anchors.owner?.(e.target)!==foe||seen.has(e.target.instanceId))continue;
      const p=anchors.target(e.target);
      if(!p)continue;
      seen.add(e.target.instanceId);marks.push(p);
    }
    return [{kind:'wave',cardId:card.id,cinematic:'forestReclaim',at,width:row?.width,forestMarks:marks,
      signature:'bind',motif:'vine',glow:'#cf6775',accent:'#b2e87b',core:'#ffd1b2',delay:0,scale:1,seed:spellSeed(cast.id)}];
  }
  if (card.id === PRIMEVAL_FOREST_ID) {
    const own=anchors.board(cast.playerId), enemy=anchors.board(foe);
    const at=own&&enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own??enemy??anchors.hero(cast.playerId);
    if(!at)return [];
    const index=batch.findIndex(e=>e.id===cast.id), marks:PrimevalMark[]=[];
    const seen=new Set<string>();
    for(let i=index+1;index>=0&&i<batch.length;i++){
      const e=batch[i];
      if(e.type==='CARD_PLAYED'||e.type==='SPELL_CAST'||e.type==='MINION_DIED'||e.type==='FINAL_TRIGGER_FIRED')break;
      if((e.type!=='STATUS_APPLIED'&&e.type!=='STATUS_TRIGGERED')||e.status!=='bleeding'||e.target.kind!=='MINION')continue;
      if(e.type==='STATUS_APPLIED'&&e.sourcePlayerId!==cast.playerId)continue;
      if(seen.has(e.target.instanceId))continue;
      const p=anchors.target(e.target);
      if(!p)continue;
      seen.add(e.target.instanceId);
      marks.push({at:p,result:e.type==='STATUS_APPLIED'?'grown':e.amount>0?'triggered':'warded'});
    }
    return [{kind:'wave',cardId:card.id,cinematic:'primevalForest',at,primevalMarks:marks,
      width:Math.max(own?.width??0,enemy?.width??0)||400,
      signature:'surge',motif:'vine',glow:'#83df96',accent:'#efae7f',core:'#e7ffd3',delay:0,scale:1,seed:spellSeed(cast.id)}];
  }
  if (card.id === SIN_JUDGE_ID) {
    const own = anchors.board(cast.playerId), enemy = anchors.board(foe);
    const center = own && enemy ? {x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}
      : own ?? enemy ?? anchors.hero(cast.playerId);
    if (!center) return [];
    const start = batch.findIndex(e=>e.id===cast.id);
    const verdict: Verdict={marks:[],hero:anchors.hero(cast.playerId)??undefined,heal:0,backlash:0};
    const marks: Verdict['marks'][number][]=[];
    for(let i=start+1;start>=0&&i<batch.length;i++){
      const e=batch[i];
      if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED')break;
      // Deaths from the resolution, not an area approximation over surviving Legendary creatures.
      if(e.type==='MINION_DIED' && findCardDef(e.cardId)?.rarity!=='LEGENDARY'){
        const at=anchors.target({kind:'MINION',instanceId:e.instanceId});
        if(at)marks.push({at,mercy:e.ownerId===cast.playerId});
      }
      if(e.type==='HEALING_DONE'&&e.sourceCardId===card.id&&e.sourcePlayerId===cast.playerId&&
        e.target.kind==='HERO'&&e.target.playerId===cast.playerId)verdict.heal+=e.amount;
      if(e.type==='DAMAGE_DEALT'&&e.sourceCardId===card.id&&e.sourceInstanceId===cast.instanceId&&
        e.sourcePlayerId===cast.playerId&&e.target.kind==='HERO'&&e.target.playerId===cast.playerId)
        verdict.backlash+=e.amount+(e.armorAbsorbed??0);
    }
    verdict.marks=marks;
    return [{kind:'wave',cinematic:'sinJudge',cardId:card.id,at:center,verdict,
      width:Math.max(own?.width??0,enemy?.width??0)||400,
      signature:'rift',motif:'shadow',glow:'#d290f5',accent:'#ea98c0',core:'#faeaff',
      delay:0,scale:1,seed:spellSeed(cast.id)}];
  }
  if (card.id === ARCANE_CODEX_ID) {
    const own = anchors.board(cast.playerId);
    const at = own ?? anchors.hero(cast.playerId);
    if (!at) return [];
    const cap=card.effects.filter(e=>e.type==='BLUE_CAP').reduce((total,e)=>total+e.amount,0);
    const grayResult=cap?[['ขีดจำกัด Max Mana ฟ้า +'+cap,'Blue Max Mana cap +'+cap]] as import('./grayResultSummary').GrayResultLine[]:undefined;
    return [{kind:'ritual',cinematic:'arcaneCodex',cardId:card.id,at,width:own?.width,grayResult,
      codexTargets:cast.playerId === 'player' && !card.effects.some(effect=>effect.type==='BLUE_CAP') ? anchors.codexHand : undefined,
      signature:'insight',motif:'arcane',glow:'#b2eaff',accent:'#b99bfa',core:'#edf5ff',
      delay:0,scale:1,seed:spellSeed(cast.id)}];
  }
  if (card.id === ARCANE_SPHERE_ID) {
    const own = anchors.board(cast.playerId), enemy = anchors.board(foe);
    const at = own && enemy ? {x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}
      : own ?? enemy ?? anchors.hero(cast.playerId);
    if (!at) return [];
    const start = batch.findIndex(e => e.id === cast.id);
    const paid = batch.slice(0, start < 0 ? 0 : start).find(e => e.type==='CARD_PLAYED' &&
      e.instanceId===cast.instanceId && e.playerId===cast.playerId && e.cardId===card.id);
    const sphereHits: SphereHit[] = [];
    for (let i=start+1; start>=0 && i<batch.length; i++) {
      const e=batch[i];
      if (e.type==='CARD_PLAYED' || e.type==='SPELL_CAST') break;
      if (e.type!=='DAMAGE_DEALT' || e.sourcePlayerId!==cast.playerId || e.sourceInstanceId!==cast.instanceId ||
          e.sourceCardId!==card.id || e.target.kind!=='MINION' || (e.amount<=0 && !e.armorAbsorbed)) continue;
      const p=anchors.target(e.target);
      if(p)sphereHits.push({at:p,guarded:e.amount===0});
    }
    return [{kind:'wave',cardId:card.id,cinematic:'arcaneSphere',at,
      width:Math.max(own?.width??0,enemy?.width??0)||400,
      sphereMana:paid?.type==='CARD_PLAYED'?paid.manaSpent:20,sphereHits,
      signature:'surge',motif:'arcane',glow:'#99caff',accent:'#c8a2ff',core:'#eef7ff',
      delay:0,scale:1.2,seed:spellSeed(cast.id)}];
  }
  if (card.id === HYDRA_ONSLAUGHT_ID) {
    const source = anchors.graveyard?.(cast.playerId) ?? anchors.board(cast.playerId) ?? anchors.hero(cast.playerId);
    if (!source) return [];
    const hits: HydraStrike[] = [];
    const start = batch.findIndex(e => e.id === cast.id);
    if (start >= 0) for (let i = start + 1; i < batch.length; i++) {
      const e = batch[i];
      if (e.type === 'SPELL_CAST' || e.type === 'CARD_PLAYED') break;
      if (e.type !== 'DAMAGE_DEALT' || e.sourceCardId !== card.id || e.sourcePlayerId !== cast.playerId ||
          e.sourceInstanceId !== cast.instanceId || e.target.kind !== 'MINION' || (e.amount <= 0 && !e.armorAbsorbed)) continue;
      const at = anchors.target(e.target);
      if (at) hits.push({ at, guarded: e.amount === 0 });
    }
    // In extreme token decks keep the animation bounded but retain every impacted target.
    const visualHits = hits.slice(0, 17);
    if (hits.length > 24) {
      const seen = new Set(visualHits.map(({at}) => `${at.x},${at.y}`));
      for (const hit of hits.slice(17)) {
        const key = `${hit.at.x},${hit.at.y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        visualHits.push(hit);
      }
    }
    return [{kind:'ritual', cardId:card.id, cinematic:'hydraOnslaught', at:source,
      hydraStrikes:hits.length > 24 ? visualHits.slice(0, 24) : hits,
      signature:'invoke', motif:'vine', glow:'#6bea8e', accent:'#c5ec82', core:'#e2ffb9',
      delay:0, scale:1, seed:spellSeed(cast.id)}];
  }
  if (card.id === HYDRA_FEAST_ID) {
    const enemy = anchors.board(foe);
    const grave = anchors.graveyard?.(cast.playerId) ?? undefined;
    const at = enemy ?? grave ?? anchors.hero(cast.playerId);
    if (!at) return [];
    const start = batch.findIndex(e => e.id === cast.id);
    const hydraStrikes: HydraStrike[] = [];
    let hydraConsumed = 0;
    if (start !== -1) {
      for (let i = start + 1; i < batch.length; i++) {
        const event = batch[i];
        if (event.type==='SPELL_CAST'||event.type==='CARD_PLAYED') break;
        if (event.type === 'GRAVEYARD_UPDATED' && event.playerId === cast.playerId && !hydraConsumed)
          hydraConsumed = event.removedCardIds?.length ?? 0;
        if (event.type==='DAMAGE_DEALT' && event.sourcePlayerId===cast.playerId && event.sourceInstanceId===cast.instanceId &&
          event.sourceCardId===card.id && event.target.kind==='MINION') {
          const p=anchors.target(event.target);
          if(p) hydraStrikes.push({at:p,guarded:event.amount===0});
        }
      }
    }
    return [{kind:'ritual', cardId:card.id, cinematic:'hydraFeast', at, from:grave, width:enemy?.width,
      hydraStrikes, hydraConsumed, signature:'invoke', motif:'vine', glow:'#6bea8e', accent:'#ffd884', core:'#e2ffb9',
      delay:0, scale:1, seed:spellSeed(cast.id)}];
  }
  if (card.id === DOOM_SPELL_ID || card.id === PURPLE_BLACK_HOLE) {
    const own = anchors.board(cast.playerId), enemy = anchors.board(foe);
    const center = own && enemy ? { x: (own.x + enemy.x) / 2, y: (own.y + enemy.y) / 2 }
      : own ?? enemy;
    if (!center) return [];
    const doomInfall: Point[] = [];
    const first = batch.findIndex(e => e.id === cast.id);
    if (first >= 0) for (let i = first + 1; i < batch.length; i++) {
      const event = batch[i];
      if (event.type !== 'CREATURE_LEFT_BOARD' || event.destination !== 'EXILE') break;
      const from = anchors.target({ kind:'MINION', instanceId:event.instanceId });
      if (from) doomInfall.push(from);
    }
    return [{
      kind:'wave', cardId:card.id, cinematic:card.id===PURPLE_BLACK_HOLE?'purpleBlackHole':'doomBlackHole', signature:'rift', motif:'shadow',
      at:center, width:Math.max(own?.width ?? 0, enemy?.width ?? 0), doomInfall,
      ...(card.id===PURPLE_BLACK_HOLE ? {glow:'#b64083', accent:'#e872aa', core:'#ffe4d5'}
        : {glow:'#a775ff', accent:'#e8b9ff', core:'#f6dbff'}), delay:0, scale:1.25, seed:spellSeed(cast.id),
    }];
  }
  const origin = anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
  if (!origin) return [];
  const base = palette[card.colors[0] ?? 'COLORLESS'];
  const second = card.colors[1] ? palette[card.colors[1]] : undefined;
  const seed = spellSeed(card.id + ':' + cast.id);
  const scale = card.rarity === 'LEGENDARY' ? 1.25 : card.rarity === 'EPIC' ? 1.14 : card.rarity === 'RARE' ? 1.06 : .96;
  const cues: SpellCue[] = [];
  const emit = (kind: SpellKind, at: Point, cause: CardEffect[], width?: number, areaHint = false,
    strikeFrom?: Point, withoutImpact = false) => {
    const cold = cause.some(e => (e.type === 'APPLY_STATUS' && e.status === 'freeze') ||
      e.type === 'APPLY_STATUS_BY_TARGET_STATE' || e.type === 'COLLAPSE_ENEMY_WET_FREEZE');
    const element: Motif = card.id === 'lightning_bolt' ? 'lightning' : cold ? 'frost' : base.motif;
    const tint=cold?{glow:'#63ddff',core:'#edfaff'}:base;
    if (cues.some(c => c.kind === kind && c.at.x === at.x && c.at.y === at.y && c.width === width &&
      (!strikeFrom || (c.from?.x === strikeFrom.x && c.from?.y === strikeFrom.y)))) return;
    const force = !areaHint && !withoutImpact && (Boolean(strikeFrom) || cause.some(activatesDamage) || cause.some(e =>
      (e.type === 'AFFECT_FILTERED_CREATURES' && e.action.kind === 'DESTROY') ||
      (e.type === 'BOTH_CHOOSE_SURVIVORS' && e.outcome === 'DESTROY') || e.type === 'DESTROY_MINION'));
    const impact = force && (kind === 'bolt' || kind === 'wave' || kind === 'veil')
      ? (kind === 'wave' ? 'sweep' : 'hit') : undefined;
    cues.push({ kind, at, cardId: card.id, ...(kind === 'bolt' ? { from: strikeFrom ?? origin } : {}), width,
      glow: tint.glow, accent: second?.glow ?? tint.core, core: tint.core,
      motif: element, seed: (seed + cues.length * 653) >>> 0,
      delay: Math.min(cues.length, 4) * 42, scale, signature:signatureFor(kind,cause), ...(impact ? { impact } : {}) });
  };

  const meteorTarget = cast.targets ? (cast.targets.length === 1 ? cast.targets[0] : undefined) : cast.target;
  if (card.id === 'red-rework-meteor' && meteorTarget) {
    const impact = anchors.target(meteorTarget);
    if (impact) {
      emit('bolt', impact, card.effects, undefined, false,
        { x: impact.x + 127, y: impact.y - 267 });
      cues[0].cinematic = 'legendaryMeteor';
      return cues;
    }
  }

  if (card.id === 'meteor_cataclysm') {
    emit('ritual',origin,effects,undefined,true);
    return cues;
  }

  if (additionalLegendaryRituals.has(card.id)) {
    emit('ritual', origin, effects, 128, true);
    return cues;
  }

  // Use the real projected selections, including an explicitly empty on-board
  // selection. Never infer a hit on unselected neighbors or the opposite row.
  const selected = cast.targets ?? (cast.target ? [cast.target] : []);
  const m = card.multiCreatureTargets;
  const duel = m?.coordinatedClash || m?.opposingPair?.duel;
  const opponents = duel && selected.length >= 2 ? selected.filter(r => anchors.owner?.(r) === foe) : [];
  if (opponents.length === 1) {
    const enemyAt = anchors.target(opponents[0]);
    if (enemyAt) selected.filter(r => anchors.owner?.(r) === cast.playerId).forEach((r, i) => {
      const ownAt = anchors.target(r);
      if (!ownAt) return;
      // A clash is caused by the selected creatures, not by the hero casting a bolt.
      emit('bolt', enemyAt, [], undefined, false, ownAt, i > 0);
      if (m?.opposingPair?.duel) emit('bolt', ownAt, [], undefined, false, enemyAt);
    });
  }
  if (!cues.length) selected.forEach((ref, i) => {
    const at = anchors.target(ref);
    if (!at) return;
    const owner = anchors.owner?.(ref);
    if ((m?.opposingPair?.sacrificeFriendly && owner === cast.playerId) ||
        (m?.sacrificeFirstForHalfBaseStats && i === 0)) {
      emit('veil', at, []);
      return;
    }
    const local = m?.orderedRoles ? (i === 0 ? m.orderedRoles.primary.effects : m.orderedRoles.optional.effects)
      : m?.opposingPair ? (owner === cast.playerId ? m.opposingPair.friendlyEffects : m.opposingPair.enemyEffects) ?? m.effects
      : m ? (selected.length === 1 ? m.singleEffects : undefined) ?? m.effects
      : card.boardSlotPair?.effects ?? card.effects.filter(e => !rowScope(e) && !heroBuff(e));
    if (!local.length && m?.sacrificeFirstForHalfBaseStats) { emit('growth', at, []); return; }
    const kind = localKind(local);
    if (kind === 'bolt' && card.boardSlotPair) emit('wave', at, local, 90);
    else {
      const before=cues.length;
      emit(kind, at, local);
      if(card.id==='glo-ctl-gry-10' && cues.length>before) cues[before].confirmedSelection=true;
    }
    if (local.some(e => (e.type === 'DAMAGE' && e.adjacentIfStatus) ||
        (e.type === 'REDUCE_ATTACK' && e.target === 'TARGET_AND_ALLIED_NEIGHBORS'))) {
      // A local ring suggests the range, without playing a hit on every neighbor.
      emit('wave', at, local, 104, true);
    }
  });

  // True row effects use the actual board geometry. A background wave doesn't
  // imply the status/HP of every creature changed (the engine applies filters).
  for (const side of [cast.playerId, foe]) {
    const scoped = effects.filter(e => {
      const scope = rowScope(e);
      return scope === 'both' || (scope === 'own' ? side === cast.playerId : scope === 'enemy' && side === foe);
    });
    const flankOnly = (e: CardEffect) => (e.type === 'REDUCE_ATTACK' && e.target === 'BOTH_FLANKS') ||
      (e.type === 'AFFECT_FILTERED_CREATURES' && e.filter.flank);
    const flankEffects = scoped.filter(flankOnly);
    const rowEffects = scoped.filter(e => !flankOnly(e));
    if (flankEffects.length) {
      for (const flank of anchors.flanks?.(side) ?? []) emit('wave', flank, flankEffects, flank.width);
    }
    const row = rowEffects.length ? anchors.board(side) : null;
    if (row) emit(rowEffects.every(e => e.type === 'BUFF_ALL_FRIENDLY' || e.type === 'HEAL_ALL_FRIENDLY_CREATURES') ? 'growth' : 'wave',
      row, rowEffects, row.width);
  }

  const sourceBuff = effects.filter(heroBuff);
  if (m?.afterResolution?.type === 'GAIN_ARMOR_PER_RETURNED') emit('shield', origin, []);
  if (sourceBuff.length) {
    emit(localKind(sourceBuff, 'growth'), origin, sourceBuff);
    if (sourceBuff.some(e => e.type === 'GAIN_ARMOR' && e.target === 'BOTH_HEROES')) {
      const hero = anchors.hero(foe);
      if (hero) emit('shield', hero, sourceBuff);
    }
  }
  if (!cues.length) {
    // An unresolved/hidden target or an economy spell gets only a caster-side
    // glyph. Never show an unconfirmed impact, including on a fully empty row.
    const kind=selected.length||profile?.area||direct ? 'ritual' : localKind(effects,'ritual');
    emit(kind,origin,effects,undefined,true);
  }
  return cues.slice(0, 8);
}
