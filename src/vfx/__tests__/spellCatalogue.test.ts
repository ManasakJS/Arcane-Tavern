import {buildCardScenario} from '@/engine/cardPractice';
import {GRAY_V2_CINEMATIC_IDS,planGrayV2ResolvedCinematic} from '../grayV2Cinematic';
import {ARMORY_ID,FRIED_RICE_ID} from '../colorlessLegendary';
import {LEDGER_ID} from '../sevenCities';
import {EXCALIBUR_ID,planExcalibur} from '../excalibur';
import {UNCLOTHED_KING_ID,planUnclothedKing} from '../unclothedKing';
import {ROYAL_MOBILIZATION_ID} from '../royalMobilization';
import {IMPERIAL_COMMAND_ID} from '../imperialCommand';
import {NO_RETREAT_ID,noRetreatResult} from '../noRetreat';
import {projectStateForSeat} from '../../../server/projection';
import { INFERNAL_PILLARS_ID,planInfernalPillar } from '../infernalPillars';
import { FATE_SUN_ID } from '../fateOfSun';
import {prepareManorV2Practice} from '@/engine/manorV2Practice';
import { SUN_DICE_ID } from '../sunDice';
import { COSMIC_RESET_ID,planCosmicReset } from '../cosmicReset';
import { TIME_CHAOS_ID } from '../timeChaos';
import { TIME_FIELD_ID, planTimeFieldImpact } from '../timeField';
import { GRAY_CLAW_ID, planGrayClawImpact } from '../grayTimeSpellFx';
import { advanceGrayDragon } from '@/engine/grayDragon';
import { describe, expect, it } from 'vitest';
import {
  canPlayCard, createEmptyManaPool, createEmptyStatuses, createMatch, dispatchAction,
  getAdjacentMoveSlots, getAllCards, getBoardSlotPairOptions, getMultiCreatureSelections,
  getValidTargetsForCard, MAX_CREATURE_SLOTS, resolveMandatoryChoiceOnTimeout,
  type CardDefinition, type GameAction, type GameState, type MinionInstance, type PlayerId,
} from '@/engine';
import { planResolvedSpellImpact, planSpellShowcase, type SpellAnchors } from '../spellShowcase';
import { drawSpellMotion } from '../spellMotion';
import { projectEventsForSeat } from '../../../server/projection';

const seats: PlayerId[] = ['player', 'ai'];
const creatureCatalogue=getAllCards().filter(c=>c.type==='CREATURE'&&!c.retired);
const activated=creatureCatalogue.find(c=>c.activatedAbility)!;
const twoCost=creatureCatalogue.find(c=>c.cost===2)!;
const haste=creatureCatalogue.find(c=>c.keywords.includes('HASTE'))!;

function makeFixture(card: CardDefinition, attackingPlayer: PlayerId, armored = false): GameState {
  if(card.tofuCampaignRow){
    const state=buildCardScenario(card,261);
    const held=state.players.player.hand.find(c=>c.cardId===card.id)!;
    held.instanceId='cast-expansion';
    state.players.player.hand=[held,...state.players.player.hand.filter(c=>c!==held)];
    for(const p of Object.values(state.players))for(const m of p.board)if(m)m.armor=armored?2:0;
    return state;
  }
  const {state} = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', seed: 261 });
  if(card.opponentTurnOnly)attackingPlayer="ai";
  const defendingPlayer = attackingPlayer === 'player' ? 'ai' : 'player';
  const combatCast = card.opponentTurnOnly||card.castWindow || card.creatureTargetFilter?.declaredAttacker || card.creatureTargetFilter?.declaredBlocker;
  state.phase = 'PLAYING';
  state.timeOfDay = card.effects.some(effect => ('onlyAt' in effect) && effect.onlyAt === 'NIGHT') ? 'NIGHT' : 'DAY';
  state.activePlayer = combatCast ? attackingPlayer : 'player';
  state.turnStep = combatCast ? 'COMBAT_TRICKS' : 'MAIN_1';
  state.turnNumber = 8;
  state.roundNumber = 4;
  state.clock.remainingMs = { player: 150_000, ai: 210_000 };
  for (const seat of seats) {
    const side = state.players[seat];
    side.hero.hp = card.effects.some(e=>e.type==='PURPLE_SIDE'&&e.action==='RISK_HEALING')?15:(card.whiteHeroHpBelow!==undefined?card.whiteHeroHpBelow-1:24);
    if(card.id==='ccr-green-149')side.graveyard=Array.from({length:24},(_,i)=>({instanceId:seat+'-animal-grave-'+i,cardId:'ccr-green-023'}));
    if(card.id==='ccr-black-040')side.graveyard=[{instanceId:seat+'-rat-meal',cardId:'dawn_squire'}];
    if(card.graveyardCardX)side.graveyard=Array.from({length:6},(_,i)=>({instanceId:seat+'-purple-grave-'+i,cardId:card.graveyardCardX!}));
    side.manaPool = createEmptyManaPool();
    for (const color of Object.keys(side.manaPool) as Array<keyof typeof side.manaPool>) {
      const mana=Math.max(12,card.manaCost.colored[color]??0);
      side.manaPool[color] = mana;
      side.maxManaPool[color] = mana;
    }
    const board = Array<MinionInstance | null>(MAX_CREATURE_SLOTS).fill(null);
    const variedSlots = seat === 'player' && (card.multiCreatureTargets?.maxFriendlyBoardSize || card.minEnemyBoardLead) ? [0, 1]
      : seat === 'ai' && card.multiCreatureTargets?.minEnemyBoardLead ? [0, 1, 2, 3, 4, 6]
      : [0, 1, Math.floor(MAX_CREATURE_SLOTS / 2), MAX_CREATURE_SLOTS - 1];
    for (const slotIndex of variedSlots) {
      const hp = slotIndex === 1 ? 4 : 2;
      board[slotIndex] = {
        instanceId: `${seat}-fixture-${slotIndex}`,
        cardId: card.creatureTargetFilter?.requiredCardId ?? (card.creatureTargetFilter?.hasActivatedAbility ? activated.id : card.creatureTargetFilter?.exactPrintedCost===2 ? twoCost.id : card.creatureTargetFilter?.requiredManaColor==='WHITE' ? 'dec11-white-002' : card.id==='ccr-green-124' ? 'glo-grn-007' : card.creatureTargetFilter?.requiredNameIncludes==='เต้าหู้' ? 'dec11-white-057' : card.creatureTargetFilter?.requiredNameIncludes==='คฤหาสน์แวมไพร์' ? 'dec12-black-044' : card.id.startsWith('gbr-v2-red-') ? (seat==='player'?'gbr-v2-red-013':'gbr-v2-blue-017') : slotIndex === 1 ? 'glo-gry-005' : 'ember_goblin'),
        ownerId: seat, slotIndex, attack: 6, health: hp, maxHealth: 8, baseAttack: 6, baseHealth: 8,
        armor: armored ? 2 : 0, keywords: card.multiCreatureTargets?.coordinatedClash ? ['FLYING'] : ['FLYING','REACH','WALL','HASTE','FIRST_STRIKE','LIFELINK'], tempAttackBonus: 0, tempHealthBonus: 0,
        tempKeywords: [], statuses: {...createEmptyStatuses(), burn: 1, bleeding: 1, wet: card.creatureTargetFilter?.minStatusStacks?.status==='wet' ? card.creatureTargetFilter.minStatusStacks.amount : 1, freeze: card.multiCreatureTargets?.coordinatedClash ? 0 : 1, poison: 1, sleep: card.multiCreatureTargets?.coordinatedClash ? 0 : 1},
        tapped: !card.multiCreatureTargets?.coordinatedClash, summoningSickness: false, activatedUsedThisTurn: false,
      };
    }
    if (card.id === 'dec12-gray-018' && seat === 'player') board[Math.floor(MAX_CREATURE_SLOTS / 2)] = null;
    side.board = board;
  }
  if (combatCast) {
    const attackers = state.players[attackingPlayer].board.flatMap(m => m ? [m.instanceId] : []);
    const blockers = state.players[defendingPlayer].board.flatMap(m => m ? [m.instanceId] : []);
    state.combat = {
      attackingPlayer, defendingPlayer, attackers,
      blockers: Object.fromEntries(attackers.map((attacker, i) => [attacker, [blockers[i]]])),
      blockedSnapshot: Object.fromEntries(attackers.map(attacker => [attacker, true])),
      priorityPlayer: 'player', tricksPassedBy: [],
    };
  }
  if (card.effects.some(e=>e.type==='HYDRA_GRAVE_DAMAGE'))
    state.players.player.graveyard=Array.from({length:3},(_,i)=>({instanceId:'hydra-choice-'+i,cardId:'dec11-grn-hydra-one-head'}));
  if (card.graveResourceCost) state.players.player.resources[card.graveResourceCost.color] = card.graveResourceCost.amount;
  if(card.id==='dec13-frost-016')state.players.player.resources.BLUE=6;
  state.players.player.hand = [{instanceId: 'cast-expansion', cardId: card.id}];
  if(['ccr-blue-096','ccr-blue-097','ccr-blue-103'].includes(card.id)){
    const fuel=card.id==='ccr-blue-096'?['dec11-blue-046']:card.id==='ccr-blue-097'?['dec13-frost-021']:['dec11-blue-046','dec13-frost-021'];
    for(const cardId of fuel)for(let i=0;i<6;i++)state.players.player.hand.push({cardId,instanceId:`audit-${cardId}-${i}`});
  }

  if(card.id==='gray-v2-120')state.players.player.graveyard=Array.from({length:4},(_,i)=>({instanceId:'gray-auction-'+i,cardId:'dawn_squire'}));
  if(card.id==='gray-v2-153')state.stats.cardsPlayed.player=42;
  if(card.id==='ccr-green-118'){
    state.players.player.graveyard=Array.from({length:8},(_,i)=>({cardId:'ccr-green-023',instanceId:'infection-fuel-'+i}));
    state.players.player.hand.push({cardId:'ccr-green-084',instanceId:'infection-audit-target'});
  }
  if(card.id==='ccr-blue-140')state.players.player.graveyard=Array.from({length:14},(_,i)=>({
    cardId:i<7?'dec11-blue-046':'dec13-frost-021',instanceId:'rending-knife-'+i}));
  if(card.id==='ccr-blue-084')state.players.player.hand.push(
    {cardId:'dec11-blue-046',instanceId:'rain-water-a'},
    {cardId:'dec11-blue-046',instanceId:'rain-water-b'},
    {cardId:'dec13-frost-021',instanceId:'rain-ice-a'},
  );
  if(card.id==='ccr-black-074') state.players.player.graveyard.push({cardId:'dec12-black-002',instanceId:'fixture-bone'});
  if(card.id==='ccr-green-112')state.players.player.hand.push({cardId:'dec13-ember-005',instanceId:'ape-animal'});
  if(card.id==='ccr-black-084')state.players.player.hand.push(
    {cardId:'vampire_initiate',instanceId:'hatch-v1'},{cardId:'dec12-black-007',instanceId:'hatch-v2'});
  if(card.id==='ccr-black-086') state.players.player.hand.push({cardId:'core-refresh-blk-077',instanceId:'fixture-soul'});
  if(card.id==='ccr-blue-088') state.players.player.hand.push({cardId:'ccr-blue-112',instanceId:'fixture-blue'});
  if(card.id==='ccr-black-041')state.players.player.hand.push({cardId:'dawn_squire',instanceId:'bury-fixture'});
  if(card.id==='dec13-eden-005')state.players.player.hand.push(...Array.from({length:4},(_,i)=>({instanceId:'eden-pot-tofu-'+i,cardId:'dec11-white-057'})));
  if(card.id==='dec13-midas-012')state.players.player.field={
    cardId:'dec13-midas-013',instanceId:'midas-fixture-field',ownerId:'player',biome:'CITADEL',tapped:false,activatedUsedThisTurn:false,
  };
  if(card.id==='dec13-midas-015')state.players.player.hand.push(
    {instanceId:'midas-recruit-a',cardId:twoCost.id},{instanceId:'midas-recruit-b',cardId:twoCost.id},
  );
  if(card.id==='dec13-midas-003')state.players.player.hand[0].midasGauntletBonus=12;

  if(card.effects.some(e=>e.type==='TRAIN_MARKED_HAND_CREATURE'))state.players.player.hand.push({instanceId:'training-candidate',cardId:twoCost.id});
  const graveCost=card.effects.find(e=>e.type==='FILL_BOARD_FROM_GRAVE_COST');
  if(graveCost?.type==='FILL_BOARD_FROM_GRAVE_COST')state.players.player.graveyard=
    Array.from({length:graveCost.count},(_,i)=>({instanceId:'fuel-'+i,cardId:twoCost.id}));
  const maid=card.effects.find(e=>e.type==='RECYCLE_MANOR_MAID');
  if(maid?.allowHand) state.players.player.hand.push({instanceId:'maid-to-recycle',cardId:maid.cardId});
  const swords=card.effects.find(e=>e.type==='SWORD_GRAVE_DISARM'||e.type==='WATER_SWORD_SPEED');
  if(swords) state.players.player.graveyard=Array.from({length:swords.count},(_,i)=>({instanceId:'sword-'+i,cardId:swords.cardId}));
  const exile=card.effects.find(e=>e.type==='EXILE_HASTE_FROM_GRAVEYARD');
  if(exile?.type==='EXILE_HASTE_FROM_GRAVEYARD')state.players.player.graveyard=
    Array.from({length:exile.count},(_,i)=>({instanceId:'haste-'+i,cardId:haste.id}));
  if(card.id==='w7-white-037'&&state.players.player.board[0])state.players.player.board[0].cardId='w7-white-033';
  const redRow=card.id.startsWith('gbr-v2-red-')?Number(card.id.slice(-3)):0;
  const redPlayer=state.players.player;
  const redGrave=(cardId:string,count:number)=>Array.from({length:count},(_,i)=>({instanceId:'red-grave-'+i,cardId}));
  if(redRow===66)redPlayer.hand.push({instanceId:'red-discard-1',cardId:'gbr-v2-red-013'},{instanceId:'red-discard-2',cardId:'gbr-v2-red-015'});
  if(redRow===73)redPlayer.graveyard=redGrave('gbr-v2-red-013',4);
  if(redRow===75)redPlayer.graveyard=redGrave('gbr-v2-red-020',4);
  if(redRow===77)redPlayer.hero.armor=8;
  if(redRow===111)redPlayer.graveyard=redGrave('gbr-v2-red-051',7);
  if([104,109,110].includes(redRow))redPlayer.field={cardId:'gbr-v2-red-085',instanceId:'red-fixture-field',ownerId:'player',biome:'VOLCANO',tapped:false,activatedUsedThisTurn:false};
  if(card.id==='core-white-v2-127')state.players.ai.coreWhiteLastHeroDamage={turn:state.turnNumber-1,ids:state.players.ai.board.filter(m=>m!==null).map(m=>m.instanceId)};
  if(card.id==='core-white-v2-128')state.players.ai.coreWhiteLastAttackers={turn:state.turnNumber-1,ids:state.players.ai.board.filter(m=>m!==null).map(m=>m.instanceId)};
  if(card.id.startsWith('midas-campaign-')){
    const p=state.players.player;p.midasCampaignDeck=true;p.midasRebel=8;p.resources.YELLOW=20;
    p.altars=[{cardId:'midas-campaign-004',instanceId:'midas-test-mine'},null,null];
    for(const m of state.players.ai.board)if(m)m.cardId='dawn_squire';
    p.field={cardId:'dec13-midas-013',instanceId:'midas-test-field',ownerId:'player',biome:'CITADEL',tapped:false,activatedUsedThisTurn:false};
    if(p.board[0])p.board[0].cardId='midas-campaign-035';
    if(p.board[1])p.board[1].cardId='midas-campaign-036';
    p.deck.unshift({cardId:'midas-campaign-017',instanceId:'midas-test-recruit'},{cardId:'midas-campaign-036',instanceId:'midas-test-recruit2'});
    p.graveyard.push({cardId:'midas-campaign-035',instanceId:'midas-test-grave'});
  }
  prepareManorV2Practice(state,card);
  return state;
}

function play(card: CardDefinition, state: GameState) {
  const instanceId = state.players.player.hand[0].instanceId;
  let slotIndex: number | undefined;
  const xValue = card.id==='gray-v2-154'?30:card.id==='manor-v2-022'?7:card.id==='dec12-black-081'?4:card.id==='dec13-time-002'?3:card.id==='dec13-time-010'?5:card.manaCost.hasX || card.maxManaX ? 3 : undefined;
  const timeMode=(card.id==='gray-v2-154'||card.id==='dec13-time-002')?'HEADS':card.id==='dec13-time-012'?'OVER':undefined;
  if (card.boardSlotPair?.scope==='TAPPED_FIELD') state.players.player.field={cardId:'dec13-frost-002',instanceId:'audit-tapped-field',ownerId:'player',biome:'STONE',tapped:true,activatedUsedThisTurn:false};
  const check = canPlayCard(state, 'player', instanceId, xValue);
  if (!check.valid) throw Error(check.reason ?? 'Unplayable fixture');
  const targets = card.multiCreatureTargets ? getMultiCreatureSelections(state, 'player', instanceId).sort((a,b)=>b.length-a.length)[0] : undefined;
  const targetPool = check.requiresTarget && !targets ? getValidTargetsForCard(state, 'player', instanceId) : [];
  const target = card.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT')
    ? targetPool.find(t => getAdjacentMoveSlots(state, t).length > 0)
    : targetPool[0];
  if (card.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT') && target) {
    slotIndex = getAdjacentMoveSlots(state, target)[0];
  }
  if (card.targetRequirement !== 'NONE' && !target && !targets) {
    throw Error('No legal target in test setup');
  }
  const action: GameAction = {
    type: 'PLAY_CARD', playerId: 'player', instanceId, slotIndex, target, targets, xValue, timeMode,
    ...(card.cleanseModes?.[0] ? {castMode: card.cleanseModes[0].status} : {}),
    ...(card.boardSlotPair ? {boardSlotPair: getBoardSlotPairOptions('player', card.boardSlotPair, state)[0]} : {}),
  };
  const begun=dispatchAction(state,action);
  if(card.id.startsWith('midas-campaign-')||card.tofuCampaignRow){
    let result=begun;
    for(let i=0;i<8&&(result.state.pendingBoardKeepChoice||result.state.pendingDrawHandChoice);i++){
      const step=resolveMandatoryChoiceOnTimeout(result.state);result={state:step.state,events:[...result.events,...step.events]};
    }
    return result;
  }
  const pending=begun.state.pendingBoardKeepChoice;
  if(pending?.outcome==='APE_BLOW_HAND'||pending?.outcome==='LEECH_BREED_HAND'){
    const paid=resolveMandatoryChoiceOnTimeout(begun.state);
    if(paid.state.pendingBoardKeepChoice?.outcome==='LEECH_BREED_MODE'){
      const delivered=resolveMandatoryChoiceOnTimeout(paid.state);
      return {state:delivered.state,events:[...begun.events,...paid.events,...delivered.events]};
    }
    return {state:paid.state,events:[...begun.events,...paid.events]};
  }
  if (pending?.outcome==='HYDRA_GRAVE') {
    const resolved=dispatchAction(begun.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:(pending.eligibleInstanceIds??[]).slice(0,2)});
    return {state:resolved.state,events:[...begun.events,...resolved.events]};
  }
  return begun;
}


function anchorsFor(state: GameState, mirrored: boolean): SpellAnchors {
  const width = 600;
  const anchor = (side: PlayerId, slot: number) => ({
    x: 95 + slot * 87, y: side === 'player' ? 395 : 190,
  });
  const minions = seats.flatMap(id => state.players[id].board.filter(m => m !== null));
  const owner = (id: PlayerId) => mirrored ? (id === 'player' ? 'ai' : 'player') : id;
  return {
    hero: side => ({ x: side === 'player' ? 680 : 82, y: side === 'player' ? 510 : 72 }),
    board: side => ({ ...anchor(side, 3), width }),
    deck:side=>({x:side==='player'?720:45,y:side==='player'?395:190}),
    slot: (side,index)=>anchor(side,index),
    flanks: side => [0, 6].map(slot => ({ ...anchor(side, slot), width: 92 })),
    owner: ref => ref.kind === 'HERO' ? ref.playerId : (() => {
      const m = minions.find(m => m.instanceId === ref.instanceId);
      return m ? owner(m.ownerId) : undefined;
    })(),
    target(ref) {
      if (ref.kind === 'HERO') return this.hero(ref.playerId);
      const m = minions.find(m => m.instanceId === ref.instanceId);
      return m ? anchor(owner(m.ownerId), m.slotIndex) : null;
    },
  };
}
function validateDraw(cues: ReturnType<typeof planSpellShowcase>) {
  let drawingCalls = 0;
  const c = new Proxy({}, { get: (_target, k) => {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    return (...p: unknown[]) => {
      if (p.some(v => typeof v === 'number' && !Number.isFinite(v))) throw Error('Non-finite canvas coordinate');
      if (k === 'fill' || k === 'stroke') drawingCalls++;
    };
  }}) as CanvasRenderingContext2D;
  for (const cue of cues) {
    for (const elapsed of [0, 100, 220, 395, 620, 830, 1000]) {
      drawSpellMotion(c, cue, elapsed, 'high', false, false);
      drawSpellMotion(c, cue, elapsed, 'low', false, true);
      drawSpellMotion(c, cue, elapsed, 'low', true, true);
    }
  }
  expect(drawingCalls).toBeGreaterThan(0);
}

const reviewed = getAllCards().filter(c => !c.retired && !c.graveyardOnly && !c.startOfGameContract && ![35,36,37,38,64,65,66,67,68].includes(c.tofuCampaignRow??0) && (c.type==='INSTANT' || c.type==='SORCERY'));

describe.each(reviewed.map(card => [card.id, card] as const))('playable spell %s', (_id, card) => {
  it('legally casts and renders from its actual event, for both PvP views and both FX settings', () => {
    const errors: string[] = [];
    for (const attacker of seats) for (const armor of [false, true]) {
      const fixture = makeFixture(card, attacker, armor);
      let played: ReturnType<typeof play>;
      try { played = play(card, fixture); }
      catch (e) { errors.push(e instanceof Error ? e.message : String(e)); continue; }
      if(card.storeBlueManaOnFirstCast){
        expect(played.state.players.player.hand.find(c=>c.instanceId==='cast-expansion')?.storedBlueMana).toBe(true);
        const secondCast=play(card,played.state);
        expect(secondCast.state.players.player.hand.every(c=>c.instanceId!=='cast-expansion')).toBe(true);
        const e=secondCast.events.find(e=>e.type==='SPELL_CAST'&&e.cardId===card.id);
        if(!e||e.type!=='SPELL_CAST')throw Error('No visual event for second stored-mana cast');
        validateDraw(planSpellShowcase(card,e,anchorsFor(played.state,false)));
      }else expect(played.state.players.player.hand.every(c => c.instanceId !== 'cast-expansion')).toBe(true);
      for (const mirrored of [false, true]) {
        const events = mirrored ? projectEventsForSeat(played.events, 'ai') : played.events;
        const cast = events.find(e => e.type === 'SPELL_CAST' && e.cardId === card.id);
        expect(cast).toBeDefined();
        if (!cast || cast.type !== 'SPELL_CAST') throw Error('Missing spell event');
        const anchors = anchorsFor(fixture, mirrored);
        const freshSummon=['ccr-black-036','ccr-black-038','ccr-black-080','ccr-black-081'].includes(card.id);
        let out = planSpellShowcase(card, cast, anchors, (GRAY_V2_CINEMATIC_IDS.has(card.id)||freshSummon || ['ccr-yellow-078','ccr-green-085','ccr-blue-084',ROYAL_MOBILIZATION_ID,IMPERIAL_COMMAND_ID,ARMORY_ID,FRIED_RICE_ID,LEDGER_ID].includes(card.id)) ? events : []);
        if(card.id===NO_RETREAT_ID){
          const visualState=mirrored?projectStateForSeat(fixture,'ai'):fixture;
          const result=noRetreatResult(visualState,cast.playerId,cast.instanceId,events);
          expect(result).not.toBeNull();
          out=planSpellShowcase(card,cast,{...anchors,noRetreatResult:result??undefined},events);
        }
        if(card.id===UNCLOTHED_KING_ID){
          expect(out).toEqual([]);
          const marker=events.find(e=>e.type==='KING_MANA_RESOLVED');
          if(marker?.type!=='KING_MANA_RESOLVED')throw Error('Missing actual King mana event');
          const cue=planUnclothedKing(marker,anchors);out=cue?[cue]:[];
        }
        if(card.id===EXCALIBUR_ID){
          expect(out).toEqual([]);
          const picked=resolveMandatoryChoiceOnTimeout(played.state);
          const batch=mirrored?projectEventsForSeat(picked.events,'ai'):picked.events;
          const marker=batch.find(e=>e.type==='EXCALIBUR_RESOLVED');
          if(marker?.type!=='EXCALIBUR_RESOLVED')throw Error('Missing resolved Excalibur');
          const cue=planExcalibur(marker,anchors);out=cue?[cue]:[];
        }
        if(freshSummon){
          const placed=events.flatMap(e=>e.type==='MINION_SUMMONED'&&e.playerId===cast.playerId?[e]:[]);
          expect(out).toHaveLength(1+placed.length);
          expect(placed.every((e,i)=>out[i+1].at.x===anchors.slot!(e.playerId,e.slotIndex)!.x)).toBe(true);
        }
        if(card.id==='ccr-blue-084'){
          expect(out.filter(e=>e.kind==='bolt')).toHaveLength(3);
          expect(out.map(e=>e.motif)).toEqual(['water','water','frost']);
        }
        if(card.id==='ccr-yellow-078') expect(events.some(e=>e.type==='FIELD_UNTAPPED' && e.ownerId===(mirrored?'ai':'player'))).toBe(true);
        if (card.id === GRAY_CLAW_ID) {
          expect(out).toEqual([]);
          const advanced = structuredClone(played.state);
          const due = advanced.players.player.scheduledGrayDragonClaws?.[0]?.dueTurn;
          expect(due).toBeDefined();
          advanced.turnNumber=due!;
          const impactEvents: Parameters<typeof advanceGrayDragon>[1]=[];
          advanceGrayDragon(advanced,impactEvents);
          const effectEvents=mirrored?projectEventsForSeat(impactEvents,'ai'):impactEvents;
          const marker=effectEvents.find(e=>e.type==='SCHEDULED_SPELL_IMPACT'&&e.cardId===GRAY_CLAW_ID);
          if(marker?.type!=='SCHEDULED_SPELL_IMPACT')throw Error('Missing actual delayed visual event');
          const cue=planGrayClawImpact(marker,anchors);
          out=cue?[cue]:[];
        }
        if(card.id===COSMIC_RESET_ID){
          expect(out).toEqual([]);
          const picked=resolveMandatoryChoiceOnTimeout(played.state);
          const batch=mirrored?projectEventsForSeat(picked.events,'ai'):picked.events;
          const event=batch.find(e=>e.type==='COSMIC_CLOCK_RESET_RESOLVED');
          const cue=event&&planCosmicReset(event,{...anchors,clock:()=>null});
          out=cue?[cue]:[];
        }
        if(card.id==='dec12-gray-032'||card.id==='gray-v2-156'){
          expect(out).toEqual([]); // no contract result before all private choices
          let selected=resolveMandatoryChoiceOnTimeout(played.state);
          if(card.id==='gray-v2-156'){
            expect(selected.events.some(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED')).toBe(false);
            selected=resolveMandatoryChoiceOnTimeout(selected.state);
          }
          const batch=mirrored?projectEventsForSeat(selected.events,'ai'):selected.events;
          const marker=batch.find(e=>e.type==='GRAY_V2_CONTRACT_RESOLVED');
          if(marker?.type!=='GRAY_V2_CONTRACT_RESOLVED')throw Error('Missing actual Gray contract result');
          out=planGrayV2ResolvedCinematic(marker,anchors,batch);
        }
        if(card.id===FATE_SUN_ID){
          expect(out).toEqual([]);
          const first=resolveMandatoryChoiceOnTimeout(played.state);
          expect(first.events.some(e=>e.type==='FATE_SUN_RESOLVED'||e.type==='DAMAGE_DEALT')).toBe(false);
          const second=resolveMandatoryChoiceOnTimeout(first.state);
          const resolved=mirrored?projectEventsForSeat(second.events,'ai'):second.events;
          const marker=resolved.find(e=>e.type==='FATE_SUN_RESOLVED');
          if(marker?.type!=='FATE_SUN_RESOLVED')throw Error('Missing actual coin result');
          out=planSpellShowcase(card,cast,anchors,resolved);
          expect(out[0]?.fateCoin).toEqual({result:marker.result,guesses:marker.guesses});
        }
        if(card.id===INFERNAL_PILLARS_ID){
          expect(planSpellShowcase(card,cast,anchors,events)).toEqual([]);
          const marks=events.filter(e=>e.type==='INFERNAL_PILLAR_ERUPTED');
          expect(marks).toHaveLength(14);
          const cues=marks.map(event=>planInfernalPillar(event,anchors)!);
          expect(cues.every(c=>c?.cinematic==='infernalPillar')).toBe(true);
          validateDraw(cues);
          out=cues.slice(0,1); // one cue per emitted event, not one 14-cue batch
        }
        if(card.id===SUN_DICE_ID){
          const roll=events.find(e=>e.type==='SUN_DICE_ROLLED');
          if(roll?.type!=='SUN_DICE_ROLLED')throw Error('Missing actual dice roll');
          out=planSpellShowcase(card,cast,anchors,events);
          expect(out[0]?.sunDiceFace).toBe(roll.face);
        }
        if(card.id===TIME_CHAOS_ID) {
          out=planSpellShowcase(card,cast,anchors,events);
          expect(out[0]?.chaosWaves).toBeGreaterThanOrEqual(1);
        }
        if(card.id===TIME_FIELD_ID){
          expect(out).toEqual([]);
          const first=resolveMandatoryChoiceOnTimeout(played.state);
          expect(first.events.some(e=>e.type==='CREATURE_PHASED_OUT')).toBe(false);
          const second=resolveMandatoryChoiceOnTimeout(first.state);
          const cue=planTimeFieldImpact(mirrored?projectEventsForSeat(second.events,'ai'):second.events,anchors);
          out=cue?[cue]:[];
        }
        if (card.id === 'glo-ctl-red-15') {
          expect(out).toEqual([]);
          const first = resolveMandatoryChoiceOnTimeout(played.state);
          expect(first.events.some(e => e.type === 'DAMAGE_DEALT')).toBe(false);
          const last = resolveMandatoryChoiceOnTimeout(first.state);
          expect(last.state.pendingBoardKeepChoice).toBeUndefined();
          const resolved = mirrored ? projectEventsForSeat(last.events, 'ai') : last.events;
          out = resolved.flatMap(e => {
            if (e.type !== 'DAMAGE_DEALT') return [];
            const at = anchors.target(e.target);
            const cue = at && planResolvedSpellImpact(e, at);
            return cue ? [cue] : [];
          });
        }
        expect(out.length).toBeGreaterThan(0);
        expect(out.length).toBeLessThanOrEqual(8);
        validateDraw(out);
      }
      return;
    }
    throw Error(card.id + ': ' + [...new Set(errors)].join('; '));
  });
});
