import {manaCapFor} from './mana';
import {getCardDefView,findCardDefView} from './cardRegistry';
import {canAffordManaCost,cloneManaPool,createEmptyManaPool,getTurnManaGain,MANA_COLOR_ORDER,spendManaAutoTap,withInstanceManaCost} from './mana';
import {type ManaColor,type ManaPool,type ManaCost,type GameState,type PlayerId} from './types';

interface OpeningCard {id:string;cost:ManaCost;worth:number}
interface Curve {max:ManaPool;used:number;turns:number;points:number;firstPlays:number}
const blank=createEmptyManaPool();
const width=7;

function visibleOptions(state:GameState,side:PlayerId):OpeningCard[] {
  const player=state.players[side];
  return player.hand.flatMap(instance=>{
    const printed=getCardDefView(instance.cardId);
    // This particular cost rule would consult unrevealed cards in the deck.
    // The opening model deliberately never uses it.
    if(printed.namedCreatureManaDiscount)return [];
    const card=withInstanceManaCost(printed,instance,state,side);
    if(card.cost>5||card.manaCost.hasX||card.castWindow||card.requiresAvailableMana||card.graveResourceCost||
       card.minEnemyBoardLead||card.requiresDayWithBoardAttack||card.whiteHeroHpBelow||card.multiCreatureTargets)return [];
    const body=card.type==='CREATURE';
    const develops=body||card.type==='FIELD'||(card.targetRequirement==='NONE'&&card.effects.some(
      e=>e.type==='SUMMON_TOKEN'||e.type==='DRAW_CARDS'||e.type==='GAIN_MAX_MANA'||e.type==='GAIN_COLOR_MANA'));
    if(!develops)return [];
    const worth=body ? 3+Math.min(6,((card.attack??0)*0.38+(card.health??0)*0.28))+
      (card.keywords.includes('HASTE')?0.4:0) : card.type==='FIELD'?2.1:2.6;
    return [{id:instance.instanceId,cost:card.manaCost,worth}];
  }).slice(0,9);
}

function weigh(a:Curve,b:Curve):number {
  return b.points-a.points || b.turns-a.turns || b.firstPlays-a.firstPlays;
}
function shortlist(values:Curve[]):Curve[] {
  const best:Curve[]=[];
  const seen=new Set<string>();
  values.sort(weigh);
  for(const x of values){
    const key=x.used+':'+MANA_COLOR_ORDER.map(c=>x.max[c]).join(',');
    if(seen.has(key))continue;
    seen.add(key);best.push(x);
    if(best.length>=width)break;
  }
  return best;
}

function plan(
  state:GameState,side:PlayerId,cards:readonly OpeningCard[],colors:readonly ManaColor[],
  first:ManaColor,horizon:number,
):Curve {
  const p=state.players[side];
  const field=p.field&&findCardDefView(p.field.cardId)?.fieldAura;
  const bonus=(color:ManaColor)=>field?.kind==='MANA_BONUS_ON_PICK'&&(!field.targetColor||field.targetColor===color)?field.amount:0;
  let beam:Curve[]=[{max:cloneManaPool(p.maxManaPool),used:0,turns:0,points:0,firstPlays:0}];
  for(let t=0;t<horizon;t++){
    const poolChoices=t===0?[first]:colors;
    const gain=getTurnManaGain(Math.max(1,state.roundNumber)+t);
    const next:Curve[]=[];
    for(const old of beam)for(const color of poolChoices){
      const max=cloneManaPool(old.max);
      max[color]=Math.min(manaCapFor(p,color),max[color]+gain);
      const available=cloneManaPool(t===0?p.manaPool:old.max);
      available[color]=Math.min(manaCapFor(p,color),available[color]+gain+bonus(color));
      next.push({...old,max});
      for(let i=0;i<cards.length;i++){
        const one=cards[i], mask=1<<i;
        if(old.used&mask||!canAffordManaCost(available,one.cost,0))continue;
        const points=old.points+one.worth+(t===0?5:t===1?3.6:2.3);
        const firstPlays=t===0?1:old.firstPlays;
        next.push({max,used:old.used|mask,turns:old.turns+1,points,firstPlays});
        const remains=spendManaAutoTap(available,blank,one.cost,0,p.deckColors).manaPool;
        for(let j=0;j<cards.length;j++){
          const nextMask=1<<j,two=cards[j];
          if(((old.used|mask)&nextMask)||!canAffordManaCost(remains,two.cost,0))continue;
          next.push({max,used:old.used|mask|nextMask,turns:old.turns+1,
            points:points+two.worth*0.87,firstPlays:t===0?2:old.firstPlays});
        }
      }
    }
    beam=shortlist(next);
  }
  return beam[0];
}

/** Opening mulligan uses only already-seen cards. Unknown replacements are never simulated. */
export function hardOpeningMulligan(state:GameState,side:PlayerId):string[]|undefined {
  const p=state.players[side];
  const cards=visibleOptions(state,side);
  if(!cards.length||!p.deckColors.length)return;
  const colors=[...new Set(p.deckColors)].slice(0,4);
  const top=colors.map(c=>plan(state,side,cards,colors,c,3)).sort(weigh)[0];
  if(!top||!top.used)return;
  const keep=new Set(cards.flatMap((card,idx)=>(top.used&(1<<idx))?[card.id]:[]));
  // With a reliable curve, one affordable answer can be worth more than a blind redraw.
  if(top.turns>=2&&p.hand.length>=4){
    const answer=p.hand.find(instance=>{
      if(keep.has(instance.instanceId))return false;
      const def=getCardDefView(instance.cardId);
      return def.type==='INSTANT'&&def.cost<=2&&!def.manaCost.hasX&&
        canAffordManaCost(top.max,def.manaCost,0);
    });
    if(answer)keep.add(answer.instanceId);
  }
  return p.hand.filter(c=>!keep.has(c.instanceId)).map(c=>c.instanceId);
}
