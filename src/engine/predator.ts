import {myrPredator} from './millionYearCampaign';
import {findCardDef,findCardDefView,getCardDef} from './cardRegistry';
import {allocEventId,allocInstanceId,buffCreature,chooseFreeBoardSlot,placeMinionInSlot,resolveEffects} from './effects';
import {getBoardMinions,getEffectiveCreatureStats} from './positioning';
import {nextInt} from './rng';
import type {GameEvent} from './events';
import type {GameState,Keyword,PlayerId} from './types';
import {hasKeyword} from './validation';

const traits:Keyword[]=['FIRST_STRIKE','TRAMPLE','VIGILANCE','UNTIRING'];
/** Explicit current animal-tribe IDs: includes natural animals and their elemental forms,
 * but excludes Undead (e.g. Zombie Rat), constructs, Humanoids and Mythical Beasts. */
const beasts=new Set([
 'dec11-blue-031','dec11-blue-043','dec11-blue-055','zephyr_hawk','stampede_rhino',
 'ccr-green-023','ccr-green-024','ccr-green-099','ccr-green-101','ccr-green-102',
 'dec13-ember-005','dec13-green-001','dec13-green-002','dec13-green-004',
 'dec13-green-018','dec13-green-019','dec13-green-021','dec13-green-023','dec13-green-024',
 'ex-blue-019','ex-black-001','ex-white-005','ex-red-001','ex-red-010','ex-red-013',
 'ex-multi-012','ex-multi-022','ex-multi-023','ex-multi-027',
 'glo-grn-001','glo-grn-003','glo-grn-004','glo-grn-005','glo-grn-006','glo-grn-007','glo-grn-008',
 'glo-grn-010','glo-grn-011','glo-grn-015','glo-grn-016','glo-grn-018','glo-grn-019','glo-grn-020',
 'glo-grn-002','glo-grn-009','glo-grn-013','glo-grn-017','glo-grn-021','dec13-green-011','dec11-grn-king-hedgehog','glo-pdf-grn-orangutan','dec13-green-003','dec13-green-013','dec13-green-014','glo-tok-grn-raven','glo-tok-grn-lion-cub','glo-tok-grn-mouse','glo-grn-tok-rabbit','glo-tok-grn-beast','glo-pdf-red-rat','wolf_pup_token',
 'red-rework-fire-hawk','red-rework-blazing-serpent','red-rework-fire-turtle',
]);

export const isAnimalCard=(id:string)=>beasts.has(id)||findCardDefView(id)?.tribe==='ANIMAL';

export function triggerPredators(state:GameState,owner:PlayerId,events:GameEvent[],forced=false) {
  if(state.myrSuppressPredators)return;
  const side=state.players[owner];
  if(!forced && side.predatorNaturalTurn===state.turnNumber)return;
  if(!forced && !getBoardMinions(side).some(m=>hasKeyword(m,'PREDATOR',state)&&getEffectiveCreatureStats(state,m).health>0))return;
  if(!forced)side.predatorNaturalTurn=state.turnNumber;
  for(const m of getBoardMinions(side)){
    if(!hasKeyword(m,'PREDATOR',state)||getEffectiveCreatureStats(state,m).health<=0)continue;
    const printed=findCardDef(m.cardId)?.predator;
    const natural=printed&&(m.predatorUses??0)<printed.limit;
    const granted=m.predatorFrenzy==='READY';
    if(!natural&&!granted)continue;
    events.push({id:allocEventId(state),type:'ABILITY_ACTIVATED',playerId:owner,sourceKind:'MINION',
      instanceId:m.instanceId,cardId:m.cardId,abilityId:'predator'});
    if(natural){
      m.predatorUses=(m.predatorUses??0)+1;
      if(printed.mode==='DINOSAUR')myrPredator(state,m,events);
      else if(printed.mode==='BEAR'){
        // Only choose unowned traits, so a paid trigger never rolls a redundant trait.
        const possible=traits.filter(kw=>!m.keywords.includes(kw));
        if(possible.length){
          const roll=nextInt(state.rngState,possible.length);state.rngState=roll.nextState;
          m.keywords.push(possible[roll.value]!);
        }
      }else if(printed.mode==='WOLF'){
        for(const c of side.hand){
          if(!isAnimalCard(c.cardId))continue;
          c.handAttackBonus=(c.handAttackBonus??0)+1;c.handHealthBonus=(c.handHealthBonus??0)+1;
        }
      }else if(printed.mode==='CROCODILE'){
        buffCreature(state,m,0,2,false,undefined,events);
      }else if(printed.mode==='TIGER'){
        if(!m.keywords.includes('TRAMPLE'))m.keywords.push('TRAMPLE');
      }else if(printed.mode==='CAVE_BEAR'){
        buffCreature(state,m,1,1,false,undefined,events);
      }else if(printed.mode==='VULTURE'){
        const slot=chooseFreeBoardSlot(side);
        if(slot!==undefined)placeMinionInSlot(state,owner,getCardDef('glo-tok-grn-raven'),allocInstanceId(state),slot,{isToken:true},events);
      }else if(printed.mode==='SPIDER'){
        buffCreature(state,m,2,0,false,undefined,events);
      }else if(printed.mode==='CARNOTAURUS'){
        buffCreature(state,m,1,1,false,undefined,events);
        if(!m.keywords.includes('TRAMPLE'))m.keywords.push('TRAMPLE');
      }else if(printed.mode==='STEGOSAURUS'){
        const forms=['lava','frenzy','aquatic','diamond'];
        const roll=nextInt(state.rngState,forms.length);state.rngState=roll.nextState;
        resolveEffects(state,owner,getCardDef(m.cardId),m.instanceId,undefined,events,0,[
          {type:'EVOLVE_CREATURE',intoCardId:'million-year-token-stegosaurus-'+forms[roll.value],recipient:'SELF'}
        ]);
      }else if(printed.mode==='WASP'){
        side.hand.push({cardId:'dec13-green-020',instanceId:allocInstanceId(state),createdToken:true});
      }
    }
    if(granted){
      m.predatorFrenzy='SPENT';
      buffCreature(state,m,2,2,false,undefined,events);
    }
  }
}
