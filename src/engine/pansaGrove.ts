import {findCardDefView} from './cardRegistry';
import {allocEventId,allocInstanceId,chooseFreeBoardSlot,placeMinionInSlot,spendSupplementalResource,syncActiveClockPlayer} from './effects';
import {recordPermanentExile} from './grayTimeline';
import {emberLoseHP} from './redEmber';
import {edenBlocksCard} from './whiteEden';
import type {GameEvent} from './events';
import type {GameState,PlayerId} from './types';

export const PANSA_PLANTER='ccr-green-100';
export const PANSA_SEED='ccr-green-103';
export const GIANT_PANSA='ccr-green-104';
export const PANSA_GROVE='ccr-green-148';
export const PANSA_GROWTH=8;

export function advancePansaSeeds(draft:GameState,side:PlayerId,gained:number,events:GameEvent[]) {
  if(gained<=0)return;
  const grave=draft.players[side].graveyard;
  let changed=0;
  for(const seed of grave){
    if(seed.cardId!==PANSA_SEED || (seed.graveyardOriginalOwnerId??side)!==side)continue;
    const total=(seed.pansaGrowth??0)+gained;
    if(total<PANSA_GROWTH){seed.pansaGrowth=total;continue;}
    seed.cardId=GIANT_PANSA;
    delete seed.pansaGrowth;
    changed++;
  }
  if(changed)events.push({id:allocEventId(draft),type:'GRAVEYARD_UPDATED',playerId:side,count:grave.length,
    addedCardIds:Array<string>(changed).fill(GIANT_PANSA),removedCardIds:Array<string>(changed).fill(PANSA_SEED)});
}

export const PANSA_OPTIONS = [
  {id:'pansa-resource',bit:1,th:'จ่ายปุ๋ย',en:'Pay Fertilizer'},
  {id:'pansa-life',bit:2,th:'สละ HP ฮีโร่',en:'Pay hero HP'},
  {id:'pansa-exile',bit:4,th:'นำการ์ดออกจากสุสาน',en:'Exile graveyard cards'},
] as const;
export const PANSA_STOP='pansa-stop';
export function pansaPrice(mask=0) {
  return 12 * 2**PANSA_OPTIONS.filter(o=>(mask&o.bit)!==0).length;
}
export function pansaModeLabels(mask:number,allowed:readonly string[]) {
  const price=pansaPrice(mask);
  return [
    {id:PANSA_STOP,th:'พอแค่นี้',en:'Stop'},
    ...PANSA_OPTIONS.filter(o=>allowed.includes(o.id)).map(o=>({id:o.id,
      th:o.id==='pansa-exile'?`นำการ์ดสุสาน ${price} ใบออกจากเกม`:`${o.th} ${price}`,
      en:o.id==='pansa-exile'?`Exile ${price} graveyard cards`:`${o.en}: ${price}`,
    })),
  ];
}
export function canSummonPansa(s:GameState,side:PlayerId) {
  return chooseFreeBoardSlot(s.players[side])!==undefined&&!edenBlocksCard(s,side,GIANT_PANSA);
}
export function pansaOptions(s:GameState,side:PlayerId,mask=0) {
  if(!canSummonPansa(s,side))return [];
  const p=s.players[side],price=pansaPrice(mask);
  return PANSA_OPTIONS.filter(o=>!(o.bit&mask)&&(o.bit===1?p.resources.GREEN>=price:o.bit===2?p.hero.hp>price:p.graveyard.length>=price));
}
export function summonPansa(s:GameState,side:PlayerId,events:GameEvent[]) {
  const slot=chooseFreeBoardSlot(s.players[side]);
  const def=findCardDefView(GIANT_PANSA);
  if(slot===undefined||!def||edenBlocksCard(s,side,GIANT_PANSA))return;
  placeMinionInSlot(s,side,def,allocInstanceId(s),slot,{isToken:true},events);
}
export function offerPansaPayment(s:GameState,side:PlayerId,source:string,mask:number) {
  const choices=pansaOptions(s,side,mask);
  if(!choices.length||s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
  s.pendingBoardKeepChoice={outcome:'PANSA_MODE',playerId:side,casterId:side,casterCardId:PANSA_GROVE,
    sourceInstanceId:source,limit:1,casterMustMaximize:true,pansaMask:mask,
    eligibleInstanceIds:[PANSA_STOP,...choices.map(o=>o.id)]};
  syncActiveClockPlayer(s);
}
export function resolvePansaPayment(s:GameState,side:PlayerId,selected:string[],events:GameEvent[]) {
  const pending=s.pendingBoardKeepChoice;
  if(!pending||(pending.outcome!=='PANSA_MODE'&&pending.outcome!=='PANSA_EXILE'))throw new Error('No Ancient Grove payment');
  const mask=pending.pansaMask??0,price=pansaPrice(mask);
  delete s.pendingBoardKeepChoice;
  if(pending.outcome==='PANSA_MODE'){
    if(selected[0]===PANSA_STOP)return;
    const opt=pansaOptions(s,side,mask).find(o=>o.id===selected[0]);
    if(!opt)throw new Error('Ancient Grove payment is no longer available');
    if(opt.bit===4){
      s.pendingBoardKeepChoice={...pending,outcome:'PANSA_EXILE',limit:price,eligibleInstanceIds:undefined};
      return;
    }
    if(opt.bit===1)spendSupplementalResource(s,side,'GREEN',price,events);
    else emberLoseHP(s,side,price,events);
    summonPansa(s,side,events);
    offerPansaPayment(s,side,pending.sourceInstanceId,mask|opt.bit);
    return;
  }
  if(selected.length!==price||!pansaOptions(s,side,mask).some(o=>o.bit===4))throw new Error('Pay the exact Ancient Grove graveyard cost');
  const owner=s.players[side],chosen=new Set(selected),removed=owner.graveyard.filter(c=>chosen.has(c.instanceId));
  if(removed.length!==price)throw new Error('Ancient Grove can only consume cards in your graveyard');
  owner.graveyard=owner.graveyard.filter(c=>!chosen.has(c.instanceId));
  for(const card of removed)recordPermanentExile(s,side,card);
  events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:side,count:owner.graveyard.length,removedCardIds:removed.map(c=>c.cardId)});
  summonPansa(s,side,events);
  offerPansaPayment(s,side,pending.sourceInstanceId,mask|4);
}
