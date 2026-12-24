import {planGrayV2ResolvedCinematic} from '../grayV2Cinematic';
import {ARMORY_ID,FRIED_RICE_ID} from '../colorlessLegendary';
import {LEDGER_ID} from '../sevenCities';
import {EXCALIBUR_ID,planExcalibur} from '../excalibur';
import {UNCLOTHED_KING_ID,planUnclothedKing} from '../unclothedKing';
import {ROYAL_MOBILIZATION_ID} from '../royalMobilization';
import {IMPERIAL_COMMAND_ID} from '../imperialCommand';
import { INFERNAL_PILLARS_ID,planInfernalPillar } from '../infernalPillars';
import { FATE_SUN_ID } from '../fateOfSun';
import { SUN_DICE_ID } from '../sunDice';
import { COSMIC_RESET_ID,planCosmicReset } from '../cosmicReset';
import { TIME_FIELD_ID, planTimeFieldImpact } from '../timeField';
import { GRAY_CLAW_ID, planGrayClawImpact } from '../grayTimeSpellFx';
import type { CardDefinition, GameEvent } from '@/engine';
import { planResolvedSpellImpact, planSpellShowcase, type SpellAnchors } from '../spellShowcase';

/** Coverage includes spells that emit their visuals on resolution rather than initiation. */
export function coverageCues(card: CardDefinition, cast: Extract<GameEvent, { type: 'SPELL_CAST' }>, anchors: SpellAnchors) {
  const common={id:cast.id+'-result',playerId:cast.playerId,instanceId:cast.instanceId};
  // Result-only effects need a resolved event, and the deck-shuffle effect a real deck anchor.
  if(card.id==='ccr-green-147')return planSpellShowcase(card,cast,{...anchors,deck:side=>anchors.deck?.(side)??anchors.board(side)});
  if(card.id==='dec12-gray-032'||card.id==='gray-v2-156'){
    const result:GameEvent={...common,type:'GRAY_V2_CONTRACT_RESOLVED',cardId:card.id,choices:card.id==='dec12-gray-032'?['gray-treaty-refuse']:['gray-hourglass-life','gray-hourglass-time']};
    return planGrayV2ResolvedCinematic(result,anchors,[result]);
  }
  if(card.id==='gray-v2-152')return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'GRAY_V2_FATE_ROLLED',outcome:2,pips:4}]);
  if(card.id==='gray-v2-153')return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'GRAY_V2_JACKPOT_RESOLVED',order:[1,2,3,4,5,6,7]}]);
  if(card.id==='gray-v2-154')return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'GRAY_V2_WAGER_ROLLED',seconds:30,guess:'HEADS',result:'TAILS'}]);
  if(card.id==='gray-v2-126')return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'GRAY_V2_SLOTS_ROLLED',symbols:[1,2,3]}]);

  if(card.id===ARMORY_ID)return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'ARMORY_RETURN_RESOLVED',ownerId:cast.playerId==='player'?'ai':'player',slot:0,returned:true,drawn:1}]);
  if(card.id===FRIED_RICE_ID)return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'FRIED_RICE_RESOLVED',color:'RED',amount:3}]);
  if(card.id===LEDGER_ID)return planSpellShowcase(card,cast,anchors,[cast,{...common,type:'LEDGER_RESOLVED',armor:[{side:'player',amount:5},{side:'ai',amount:5}],drawn:2}]);
  if(card.id===EXCALIBUR_ID){
    const cue=planExcalibur({id:cast.id,type:'EXCALIBUR_RESOLVED',playerId:cast.playerId,cardId:card.id,mode:'wave',destroyed:[0]},anchors);return cue?[cue]:[];
  }
  if(card.id===UNCLOTHED_KING_ID){
    const cue=planUnclothedKing({id:cast.id,type:'KING_MANA_RESOLVED',playerId:cast.playerId,cardId:card.id,mode:'max',amount:4},anchors);return cue?[cue]:[];
  }
  if(card.id===ROYAL_MOBILIZATION_ID)return planSpellShowcase(card,cast,anchors,[cast,{id:cast.id+'-result',type:'ROYAL_MOBILIZATION_RESOLVED',playerId:cast.playerId,cardId:card.id,instanceId:cast.instanceId,summons:[0],missed:6,buffs:[]}]);
  if(card.id===IMPERIAL_COMMAND_ID)return planSpellShowcase(card,cast,anchors,[cast,{id:cast.id+'-result',type:'IMPERIAL_COMMAND_RESOLVED',playerId:cast.playerId,cardId:card.id,instanceId:cast.instanceId,drawn:3,discounts:[4,3,2]}]);
  if(card.id===INFERNAL_PILLARS_ID){
    const cue=planInfernalPillar({type:'INFERNAL_PILLAR_ERUPTED',id:cast.id,playerId:cast.playerId,ownerId:cast.playerId,cardId:card.id,instanceId:cast.instanceId,slotIndex:3,index:0,power:12},anchors);
    return cue?[cue]:[];
  }
  if(card.id===FATE_SUN_ID)return planSpellShowcase(card,cast,anchors,[cast,
    {type:'FATE_SUN_RESOLVED',id:cast.id+'-roll',playerId:cast.playerId,cardId:card.id,instanceId:cast.instanceId,result:'heads',guesses:{player:'heads',ai:'tails'}}]);
  if(card.id===SUN_DICE_ID)return planSpellShowcase(card,cast,anchors,[cast,
    {type:'SUN_DICE_ROLLED',id:cast.id+'-roll',playerId:cast.playerId,cardId:card.id,instanceId:cast.instanceId,face:4}]);
  if (card.id === GRAY_CLAW_ID) {
    const cue=planGrayClawImpact(cast,anchors);
    return cue ? [cue] : [];
  }
  if(card.id===COSMIC_RESET_ID){
    const cue=planCosmicReset({type:'COSMIC_CLOCK_RESET_RESOLVED',id:cast.id,playerId:cast.playerId,
      mode:'gray-life',hp:40,maxHp:40,clockMs:110000},{...anchors,clock:()=>null});
    return cue?[cue]:[];
  }
  if(card.id===TIME_FIELD_ID){
    const cue=planTimeFieldImpact([{type:'CREATURE_PHASED_OUT',id:cast.id,sourceSpellId:card.id,
      cardId:'squire_token',instanceId:'fixture-target',ownerId:cast.playerId,turns:1}],anchors);
    return cue?[cue]:[];
  }
  if (card.id !== 'glo-ctl-red-15') return planSpellShowcase(card, cast, anchors);
  const target = { kind: 'MINION', instanceId: 'fixture-target' } as const;
  const at = anchors.target(target);
  const cue = at && planResolvedSpellImpact({
    type: 'DAMAGE_DEALT', id: cast.id, sourcePlayerId: cast.playerId,
    sourceCardId: card.id, target, amount: 8, remainingHp: 0,
  }, at);
  return cue ? [cue] : [];
}
