import {tofuPoints} from './tofuCampaignRules';
import {queenBands} from './midasQueenCost';
import { MIDAS_KING_ID, MIDAS_QUEEN_ID, MIDAS_MINE_ID, midasRebelEffects, isMidasWorker } from './midasCampaignRules';
import { cloneManaPool, createEmptyManaPool, MANA_COLOR_ORDER } from './manaBasics';
import {priceGrayV2Disturb} from './grayV2FutureCost';
import {emberPrice} from './redEmber';
import {findCardDefView as findCardDef} from './cardRegistry';
import {
  MAX_MANA_PER_COLOR,
  type CardDefinition,
  type CardInstance,
  type GameState,
  type PlayerId,
  type ManaColor,
  type ManaCost,
  type ManaPool,
  type PlayerState,
} from './types';

export { cloneManaPool, createEmptyManaPool, MANA_COLOR_ORDER };

/** A colored variable cost does not necessarily require choosing a positive X. */
export function getMinimumX(cost: ManaCost): number {
  return cost.minX ?? (cost.xColor ? 1 : 0);
}

/** Cost of a coated physical card when displayed outside the hand; never include hand discounts. */
export function withMidasCoatingCost(def:CardDefinition,instance?:{midasCoatingCost?:number}):CardDefinition {
  const amount=instance?.midasCoatingCost??0;
  return amount?{...def,cost:def.cost+amount,manaCost:{...def.manaCost,colored:{...def.manaCost.colored,YELLOW:(def.manaCost.colored.YELLOW??0)+amount}}}:def;
}

/** Effective printed pips for a particular card instance; never changes the catalog. */
export function withInstanceManaCost(
  def: CardDefinition,
  instance?: Parameters<typeof instanceManaCost>[1] & {instanceId?:string},
  state?:GameState,
  ownerId?:PlayerId,
  emberFuel=0,
):CardDefinition{
  let price=instanceManaCost(def,instance,state,ownerId);
  if(instance?.grayV2CostShift&&def.id!==MIDAS_QUEEN_ID){
    const shift=instance.grayV2CostShift,colored={...price.manaCost.colored};let generic=price.manaCost.generic,actual=0;
    if(shift>0){const color=price.colors.find(c=>(colored[c]??0)>0)??price.colors[0];if(color)colored[color]=(colored[color]??0)+shift;else generic+=shift;actual=shift;}
    else{let left=-shift;for(const c of MANA_COLOR_ORDER){const n=Math.min(left,colored[c]??0);if(n){colored[c]=(colored[c]??0)-n;if(!colored[c])delete colored[c];left-=n;actual-=n;}}const n=Math.min(left,generic);generic-=n;actual-=n;}
    price={...price,cost:Math.max(0,price.cost+actual),manaCost:{...price.manaCost,colored,generic}};
  }
  if(!state||!ownerId||!instance)return price;
  const quoted=emberPrice(price,def,state,ownerId,emberFuel);
  const yellow=quoted.manaCost.colored.YELLOW??0;
  const personal=Math.min(yellow,Math.max(0,quoted.cost-1),def.id===MIDAS_QUEEN_ID?0:instance.monumentYellowDiscount??0);
  const discount=personal + Math.min(yellow-personal,state.players[ownerId].imperialDiscounts?.[0]??0);
  const tax=(q:CardDefinition)=>instance.instanceId?priceGrayV2Disturb(q,def,state,ownerId,instance.instanceId):q;
  if(!discount)return tax(quoted);
  const colored={...quoted.manaCost.colored};
  if(yellow>discount)colored.YELLOW=yellow-discount;else delete colored.YELLOW;
  return tax({...quoted,cost:quoted.cost-discount,manaCost:{...quoted.manaCost,colored}});
}
export function instanceManaCost(
  def: CardDefinition,
  instance?: Pick<CardInstance, 'grayV2CostShift' | 'coloredManaDiscount' | 'temporaryBlueManaDiscount' | 'storedBlueMana' | 'fixedManaPip' | 'coreWhiteGenericCost' | 'midasGauntletBonus' | 'midasTradeChance' | 'midasCoatingCost' | 'frostFreeCastTurn' | 'timeReturnX' | 'reservedWaterHeal' | 'monumentYellowDiscount'> & {instanceId?:string},
  state?: GameState,
  ownerId?: PlayerId,
): CardDefinition {
  if (def.storeBlueManaOnFirstCast && instance?.storedBlueMana) return {
    ...def, cost:0, manaCost:{colored:{},generic:0},
    effects:[{type:'REFRESH_BLUE_MANA',amount:2}],
    description:'เก็บมานาแล้ว: ร่ายฟรีใน Main Phase ของคุณเพื่อรีเฟรชมานาฟ้า 2 หน่วย',
    descriptionEn:'Mana stored: Cast for free during your Main Phase to refresh 2 blue mana.',
  };
  if (!instance) return def;
  const fieldOwner=state&&ownerId?state.players[ownerId]:undefined;
  if(fieldOwner&&def.tofuCampaignRow===25&&tofuPoints(fieldOwner)<=10)instance={...instance,coloredManaDiscount:{...instance.coloredManaDiscount,WHITE:(instance.coloredManaDiscount?.WHITE??0)+4}};
  const discount=state?.activePlayer===ownerId&&fieldOwner?.field?.cardId==='million-year-003'&&fieldOwner.myrDiscount;
  if(discount&&def.colors.length===2&&def.colors.includes('GREEN')&&def.colors.includes('GRAY'))
    instance={...instance,coloredManaDiscount:{...instance.coloredManaDiscount,GREEN:(instance.coloredManaDiscount?.GREEN??0)+1,GRAY:(instance.coloredManaDiscount?.GRAY??0)+1}};
  if(fieldOwner?.field?.cardId==='gbr-v2-blue-162'&&
    (def.id==='dec11-blue-046'||def.id==='dec13-frost-021')&&
    fieldOwner.hand.some(c=>c.instanceId===instance?.instanceId))
    instance={...instance,coloredManaDiscount:{...instance.coloredManaDiscount,BLUE:(instance.coloredManaDiscount?.BLUE??0)+1}};
  if(def.id==='gray-v2-093'){const amount=Math.max(0,Math.min(10,instance.timeReturnX??0));return {...def,effects:[{type:'GAIN_COLOR_MANA',color:'GRAY',amount,temporaryUntilTurnEnd:true}],description:'รับมานาเทา '+amount+' หน่วย',descriptionEn:'Gain '+amount+' Gray mana.'};}
  if(instance.coreWhiteGenericCost!==undefined){const cost=Math.max(0,instance.coreWhiteGenericCost-(instance.coloredManaDiscount?.GENERIC??0));return {...def,cost,manaCost:{colored:{},generic:cost,...(def.manaCost.hasX&&{hasX:true,minX:def.manaCost.minX,maxX:def.manaCost.maxX})}};}
  if(def.id==='ccr-blue-058'&&instance.reservedWaterHeal!==undefined){
    const amount=instance.reservedWaterHeal;
    return {...def,effects:amount>0?[{type:'HEAL_HERO',amount}]:[],
      description:`ฟื้น HP ฮีโร่เรา ${amount} หน่วย`,descriptionEn:`Heal your hero for ${amount} HP.`};
  }
  if(def.id==='dec13-time-013'&&instance.timeReturnX!==undefined)return {...def,cost:0,manaCost:{colored:{},generic:0},maxManaX:undefined};
  if (state && instance.frostFreeCastTurn === state.turnNumber) return {...def,cost:0,manaCost:{colored:{},generic:0}};
  if (def.id==='dec13-midas-003' && instance.midasGauntletBonus) {
    const amount=instance.midasGauntletBonus;
    def={...def,description:'มอบ +'+amount+'/+'+amount+' ให้ครีเชอร์ฝ่ายเรา 1 ตัวถาวร',
      descriptionEn:'Give an allied creature +'+amount+'/+'+amount+' permanently.',effects:[{type:'BUFF_MINION',attack:amount,health:amount}]};
  }
  if(def.id==='dec13-midas-022'&&instance.midasTradeChance){
    const chance=instance.midasTradeChance;
    def={...def,description:def.description.replace('5% ที่จะได้รับ',chance+'% ที่จะได้รับ')};
  }
  const pip=instance.fixedManaPip;
  if(pip) {
    const tax=Math.max(0,-(instance.coloredManaDiscount?.BLACK??0));
    const colored:Partial<Record<ManaColor,number>>=pip==='GENERIC'?{}:{[pip]:1};
    if(tax)colored.BLACK=(colored.BLACK??0)+tax;
    return {...def,cost:1+tax,manaCost:{colored,generic:pip==='GENERIC'?1:0}};
  }
  const own=ownerId && state?.players[ownerId];
  if(def.id===MIDAS_QUEEN_ID){const bands=queenBands(instance,own||undefined);const cost=bands.x+bands.y;return {...def,cost,manaCost:{colored:cost?{YELLOW:cost}:{},generic:0}};}
  const royal=def.id==='dec13-purple-001'||def.id==='dec12-black-086';
  if(own&&royal){
    const delta=def.id==='dec13-purple-001'?own.manorEvangelineCostDelta??0:own.manorValerianCostDelta??0;
    const cost=Math.max(0,def.cost+delta-(instance.coloredManaDiscount?.BLACK??0));
    return {...def,cost,manaCost:{colored:cost?{BLACK:cost}:{},generic:0}};
  }
  if(own&&(def.id==='dec12-black-079'||def.id==='dec13-purple-008')){
    const discount=def.id==='dec12-black-079'?own.manorArmorDiscount??0:own.manorDressDiscount??0;
    const cost=Math.max(0,def.cost-discount-(instance.coloredManaDiscount?.BLACK??0));
    return {...def,cost,manaCost:{colored:cost?{BLACK:cost}:{},generic:0}};
  }
  if(own&&def.id==='manor-v2-015'){
    const count=own.graveyard.filter(c=>{const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&d.name.includes('คฤหาสน์แวมไพร์');}).length;
    const cost=Math.max(0,def.cost-count-(instance.coloredManaDiscount?.BLACK??0));
    return {...def,cost,manaCost:{colored:cost?{BLACK:cost}:{},generic:0}};
  }
  const historyDiscount = def.historyBlueDiscount === 'OWN_BLUE_SPENT' && ownerId
    ? state?.players[ownerId].blueManaSpent ?? 0
    : def.historyBlueDiscount === 'CREATURE_FREEZE_APPLICATIONS'
      ? state?.creatureFreezeApplications ?? 0 : 0;
  const exileDiscount = (def.historyExileDiscount ? state?.permanentExileCount ?? 0 : 0)+(def.id==='gray-v2-153'&&state&&ownerId?7*Math.floor(state.stats.cardsPlayed[ownerId]/7):0);
  const midasDiscount = own && def.id===MIDAS_KING_ID ? def.cost-(own.midasKingCost??120) : 0;
  const isWorker = isMidasWorker(def.id);
  const workerDiscount = own&&isWorker&&own.altars?.some(a=>a?.cardId===MIDAS_MINE_ID)
    ? midasRebelEffects(own.midasRebel??0).workerCostDiscount : 0;
  const coatingCost = instance.midasCoatingCost??0;
  const hedgehogDiscount=own&&def.id==='gbr-v2-green-150'&&own.board.some(m=>m?.cardId==='dec11-grn-king-hedgehog'&&!m.myrSeal&&!m.diveState&&m.health>0)?4:0;
  const named = def.namedCreatureManaDiscount;
  const zones = own;
  const nightBlackDiscount = state?.timeOfDay==='NIGHT' ? def.nightBlackDiscount??0 : 0;
  const bloodQueenDiscount = def.id==='dec13-purple-018' && own ? Math.max(0,own.hero.maxHp-own.hero.hp) : 0;
  const namedDiscount = named && zones
    ? [...zones.hand, ...zones.deck, ...zones.graveyard].filter(({cardId}) => {
        const match = findCardDef(cardId);
        return match?.type === 'CREATURE' && match.name.includes(named.nameIncludes);
      }).length : 0;
  if (!instance.coloredManaDiscount && !instance.temporaryBlueManaDiscount && !historyDiscount && !namedDiscount && !exileDiscount && !midasDiscount && !workerDiscount && !coatingCost && !bloodQueenDiscount && !nightBlackDiscount && !hedgehogDiscount) return def;
  const colored = { ...def.manaCost.colored };
  if(coatingCost)colored.YELLOW=(colored.YELLOW??0)+coatingCost;
  const savedGeneric = Math.min(def.manaCost.generic, instance.coloredManaDiscount?.GENERIC ?? 0);
  let saved = savedGeneric;
  for (const color of MANA_COLOR_ORDER) {
    const required = colored[color] ?? 0;
    const discount = Math.min(required, (instance.coloredManaDiscount?.[color] ?? 0) +
      (color === 'BLUE' ? (instance.temporaryBlueManaDiscount ?? 0) + historyDiscount : 0) +
      (color === named?.color ? namedDiscount : 0) + (color==='GREEN'?hedgehogDiscount:0) + (color === 'GRAY' ? exileDiscount : 0) + (color === 'YELLOW' ? midasDiscount+workerDiscount : 0) + (color==='BLACK'?bloodQueenDiscount+nightBlackDiscount:0));
    if (discount === 0) continue;
    saved += discount;
    if (required === discount) delete colored[color];
    else colored[color] = required - discount;
  }
  return { ...def, cost: Math.max(0, def.cost + coatingCost - saved), manaCost: { ...def.manaCost, colored, generic: def.manaCost.generic - savedGeneric } };
}

/**
 * Returns the permanent mana gained per turn-start mana pick based on the current round:
 * - Rounds 1–9: +1
 * - Rounds 10–19: +2
 * - Rounds 20–29: +3
 * - Rounds 30+: +4
 */
export function getTurnManaGain(roundNumber: number): number {
  if (roundNumber >= 30) return 4;
  if (roundNumber >= 20) return 3;
  if (roundNumber >= 10) return 2;
  return 1;
}

/**
 * Sums total available mana across all 7 colors from a ManaPool or PlayerState.
 */
export function getTotalAvailableMana(poolOrPlayer: ManaPool | PlayerState): number {
  const pool = 'manaPool' in poolOrPlayer ? poolOrPlayer.manaPool : poolOrPlayer;
  return (
    (pool.YELLOW ?? 0) +
    (pool.WHITE ?? 0) +
    (pool.BLUE ?? 0) +
    (pool.BLACK ?? 0) +
    (pool.RED ?? 0) +
    (pool.GREEN ?? 0) +
    (pool.GRAY ?? 0)
  );
}

/**
 * Checks whether a ManaPool can pay a given ManaCost (plus optional X value).
 */
export function canAffordManaCost(
  pool: ManaPool,
  cost: ManaCost,
  xValue = 0,
): boolean {
  if (!Number.isInteger(xValue) || xValue < 0) {
    return false;
  }

  let remainingTotal = 0;
  for (const color of MANA_COLOR_ORDER) {
    const avail = pool[color] ?? 0;
    const required = Math.max(0, cost.colored[color] ?? 0);
    if (avail < required) {
      return false;
    }
    remainingTotal += avail - required;
  }

  const effectiveX = cost.hasX ? xValue : 0;
  if (cost.xColor && pool[cost.xColor] - (cost.colored[cost.xColor] ?? 0) < effectiveX) return false;
  const genericRequired = Math.max(0, cost.generic) + effectiveX;
  return remainingTotal >= genericRequired;
}

/**
 * Returns the maximum non-negative integer X payable from `pool` for a ManaCost with `hasX`.
 * Returns 0 if `cost.hasX` is false or the base cost cannot be afforded.
 */
export function getMaxAffordableX(pool: ManaPool, cost: ManaCost): number {
  if (!cost.hasX || !canAffordManaCost(pool, cost, 0)) {
    return 0;
  }

  let remainingTotal = 0;
  for (const color of MANA_COLOR_ORDER) {
    const avail = pool[color] ?? 0;
    const required = Math.max(0, cost.colored[color] ?? 0);
    remainingTotal += avail - required;
  }

  const maxAfterGeneric = Math.max(0, remainingTotal - Math.max(0, cost.generic));
  const limit=cost.maxX??Infinity;
  return cost.xColor
    ? Math.min(limit,maxAfterGeneric,pool[cost.xColor] - (cost.colored[cost.xColor] ?? 0))
    : Math.min(limit,maxAfterGeneric);
}

export interface AutoTapResult {
  manaPool: ManaPool;
  tappedLands: ManaPool;
  spent: ManaPool;
  totalSpent: number;
}

/**
 * Pays a ManaCost (colored requirements first, then generic + X using smart auto-tap
 * that drains the most abundant colors first while preserving priority colors on ties).
 * Throws if `pool` cannot afford the cost.
 */
export function spendManaAutoTap(
  pool: ManaPool,
  tapped: ManaPool,
  cost: ManaCost,
  xValue = 0,
  priorityColors: readonly ManaColor[] = [],
): AutoTapResult {
  if (!canAffordManaCost(pool, cost, xValue)) {
    throw new Error('Cannot afford mana cost');
  }

  const nextPool = cloneManaPool(pool);
  const nextTapped = cloneManaPool(tapped);
  const spent = createEmptyManaPool();
  let totalSpent = 0;

  // 1. Spend colored pip requirements first
  for (const color of MANA_COLOR_ORDER) {
    const req = Math.max(0, cost.colored[color] ?? 0);
    if (req > 0) {
      nextPool[color] -= req;
      nextTapped[color] += req;
      spent[color] += req;
      totalSpent += req;
    }
  }

  // 2. Spend generic + X mana one pip at a time from the highest-remaining pool
  const effectiveX = cost.hasX ? Math.max(0, xValue) : 0;
  if (cost.xColor && effectiveX > 0) {
    nextPool[cost.xColor] -= effectiveX;
    nextTapped[cost.xColor] += effectiveX;
    spent[cost.xColor] += effectiveX;
    totalSpent += effectiveX;
  }
  let genericRemaining = Math.max(0, cost.generic) + (cost.xColor ? 0 : effectiveX);
  const prioritySet = new Set<ManaColor>(priorityColors);

  while (genericRemaining > 0) {
    let bestColor: ManaColor | null = null;
    for (const color of MANA_COLOR_ORDER) {
      const avail = nextPool[color];
      if (avail <= 0) continue;
      if (bestColor === null) {
        bestColor = color;
        continue;
      }
      const bestAvail = nextPool[bestColor];
      if (avail > bestAvail) {
        bestColor = color;
      } else if (avail === bestAvail) {
        // On ties, prefer spending non-priority colors first so deck colors stay open
        const colorIsPriority = prioritySet.has(color);
        const bestIsPriority = prioritySet.has(bestColor);
        if (!colorIsPriority && bestIsPriority) {
          bestColor = color;
        }
      }
    }

    if (!bestColor) {
      throw new Error('Auto-tap failed: insufficient generic mana');
    }

    nextPool[bestColor] -= 1;
    nextTapped[bestColor] += 1;
    spent[bestColor] += 1;
    totalSpent += 1;
    genericRemaining -= 1;
  }

  return {
    manaPool: nextPool,
    tappedLands: nextTapped,
    spent,
    totalSpent,
  };
}

/**
 * Returns a cloned PlayerState with turn-start untap, resource-use reset & mana refill applied:
 * - Refills manaPool from maxManaPool (clamped to MAX_MANA_PER_COLOR)
 * - Resets tappedLands, manaPickedThisTurn, and resourceUsesThisTurn
 * - Untaps all creatures & active Field, clears summoning sickness, resets activatedUsedThisTurn
 */
export function manaCapFor(player:Pick<PlayerState,'blueManaCapBonus'>,color:ManaColor) {
  return MAX_MANA_PER_COLOR+(color==='BLUE'?(player.blueManaCapBonus??0):0);
}
export function applyTurnStartManaAndUntap(player: PlayerState): PlayerState {
  const refilledPool = createEmptyManaPool();
  const cappedMax = createEmptyManaPool();

  for (const color of MANA_COLOR_ORDER) {
    const val = Math.min(manaCapFor(player,color), Math.max(0, player.maxManaPool[color] ?? 0));
    cappedMax[color] = val;
    refilledPool[color] = val;
  }

  return {
    ...player,
    hero: {
      ...player.hero,
      colors: [...player.hero.colors],
      statuses: { ...player.hero.statuses },
    },
    manaPool: refilledPool,
    maxManaPool: cappedMax,
    tappedLands: createEmptyManaPool(),
    manaPickedThisTurn: false,
    fieldAbilityUsesThisTurn: undefined,
    flameHeroTargetedThisTurn: undefined,
    resources: cloneManaPool(player.resources),
    resourceUsesThisTurn: createEmptyManaPool(),
    deck: player.deck.map((c) => ({ ...c })),
    hand: player.hand.map((c) => ({ ...c })),
    graveyard: player.graveyard.map((c) => ({ ...c })),
    phasedOut: player.phasedOut.map((p) => ({
      ...p,
      minion: {
        ...p.minion,
        keywords: [...p.minion.keywords],
        tempKeywords: [...p.minion.tempKeywords],
        statuses: { ...p.minion.statuses },
        combatWear: p.minion.combatWear ? { ...p.minion.combatWear } : undefined,
        skipUntapOwnerTurns: p.minion.skipUntapOwnerTurns && p.minion.skipUntapOwnerTurns > 0 ? p.minion.skipUntapOwnerTurns - 1 : undefined,
      },
    })),
    deckColors: [...player.deckColors],
    board: player.board.map((m) =>
      m
        ? {
            ...m,
            keywords: [...m.keywords],
            tempKeywords: [...m.tempKeywords],
            statuses: { ...m.statuses },
            combatWear: m.combatWear ? { ...m.combatWear } : undefined,
            tapped: m.diveState?.dueAfter!==undefined || (m.skipUntapOwnerTurns ?? 0) > 0 || !!m.millionYearDevourMarks?.length,
            skipUntapOwnerTurns: m.skipUntapOwnerTurns && m.skipUntapOwnerTurns > 0 ? m.skipUntapOwnerTurns - 1 : undefined,
            summoningSickness: false,
            activatedUsedThisTurn: false,
          }
        : null,
    ),
    field: player.field
      ? {
          ...player.field,
          ...(player.field.ownerTurnAbilityCooldown && {ownerTurnAbilityCooldown:Math.max(0,player.field.ownerTurnAbilityCooldown-1)}),
          tapped: false,
          activatedUsedThisTurn: false,
        }
      : null,
  };
}
