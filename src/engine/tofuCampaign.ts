import {leaveFrostAcademy} from './frostWave';
import {emberFieldLeaves} from './redEmber';
import { findCardDef,getAllCards } from './cardRegistry';
import { allocEventId,allocInstanceId,applyDamage,applyStatus,buffCreature,drawCards,emitManaUpdated,exileCreature,findMinionOnBoard,gainArmor,gainResource,healTarget,placeAltar,placeMinionInSlot,putPhasedCreatureBack,recordExiledBoardCard,phaseCreature,resolveDeaths,resolveEffects,setCreatureTapped,syncActiveClockPlayer,spendSupplementalResource,spendPlayerMana,addCardToGraveyard,checkHeroDeath } from './effects';
import {getBoardMinions,getFreeBoardSlots} from './positioning';
import {manaCapFor} from './mana';
import {midasPlayableMana} from './midas';
import {nextInt,shuffleWithRng} from './rng';
import {recordPermanentExile} from './grayTimeline';
import {edenBlocksCard} from './whiteEden';
import {TOFU_RECIPES,planTofuCooking,inspectCook,classifyCookIngredient,tofuCreatureChance,hasSpecialIngredient,type CookIngredient} from './tofuCookingRules';
import {TOFU_KITCHEN_ID,TOFU_CHEF_ID,tofuCardId,tofuPoints,hasTofuPot,changeTofuPoints,isTofuCreatureDef,isHeavenlyKitchenCreature,TOFU_POINT_COSTS} from './tofuCampaignRules';
import type {CardDefinition,CardInstance,GameState,PlayerState,PlayerId,PendingBoardKeepChoice,TargetRef,ManaColor,CardRarity} from './types';
import type {GameEvent} from './events';
const other=(o:PlayerId):PlayerId=>o==='player'?'ai':'player';
const hero=(playerId:PlayerId):TargetRef=>({kind:'HERO',playerId});
const minion=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
const colors:ManaColor[]=['WHITE','BLUE','RED','GREEN','YELLOW','BLACK','GRAY'];
export type TofuPick='COOK'|'FULL_COURSE'|'PAN'|'ZERO_WASTE'|'RICE'|'FOOD_MODE'|'REFRESH';
export interface TofuCookJob {sourceId:string;dueTurn:number;ingredients:CookIngredient[];usedRows:number[];menus:number[];peculiar:boolean;scores:{row:number;score:number}[];total:number;min:number;max:number;junk:number;all:number;}
export interface TofuCookReport {turn:number;menus:string[];rewards:string[];scores:{row:number;score:number}[];total:number;min:number;max:number;junk:number;all:number;peculiar:boolean;}
const roll=(s:GameState,n:number)=>{const r=nextInt(s.rngState,n);s.rngState=r.nextState;return r.value;};
const pick=<T>(s:GameState,pool:readonly T[]):T|undefined=>pool.length?pool[roll(s,pool.length)]:undefined;
const chance=(s:GameState,pct:number)=>pct>=100||(pct>0&&roll(s,100)<pct);
const board=(p:PlayerState)=>getBoardMinions(p).filter(c=>c.health>0&&!c.myrSeal&&!c.diveState);
const all=()=>getAllCards().filter(c=>!c.retired);
const byRow=(row:number)=>findCardDef(tofuCardId(row));
const tofuPool=(rarity?:CardRarity)=>all().filter(d=>isTofuCreatureDef(d)&&(!rarity||d.rarity===rarity));
const seasoning=(rarity?:CardRarity)=>all().filter(d=>d.name.includes('เครื่องปรุงครัวสวรรค์')&&(!rarity||d.rarity===rarity));
const foodPool=()=>all().filter(d=>d.food&&!d.foodRandomExcluded);
const menuPool=()=>foodPool().filter(d=>d.type==='SORCERY'&&d.name.includes('เมนู'));
const kitchenPool=()=>all().filter(d=>isHeavenlyKitchenCreature(d)&&d.rarity!=='LEGENDARY');
const rowOf=(cardId:string)=>findCardDef(cardId)?.tofuCampaignRow;
function add(s:GameState,o:PlayerId,cardId:string|undefined):boolean {
 if(!cardId||!findCardDef(cardId)||edenBlocksCard(s,o,cardId))return false;
 s.players[o].hand.push({cardId,instanceId:allocInstanceId(s),createdToken:true});return true;
}
const give=(s:GameState,o:PlayerId,pool:CardDefinition[],n:number)=>{for(let i=0;i<n;i++)add(s,o,pick(s,pool)?.id);};
function takeDeck(s:GameState,o:PlayerId,predicate:(d:CardDefinition)=>boolean,count:number){
 const p=s.players[o];for(let i=0;i<count;i++){
  const item=pick(s,p.deck.filter(c=>{const d=findCardDef(c.cardId);return !!d&&predicate(d)&&!edenBlocksCard(s,o,c.cardId)}));
  if(!item)break;p.deck=p.deck.filter(c=>c.instanceId!==item.instanceId);p.hand.push(item);
 }
 const shuffle=shuffleWithRng(p.deck,s.rngState);s.rngState=shuffle.nextState;p.deck=shuffle.items;p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
}
function growHero(s:GameState,o:PlayerId,n:number,e:GameEvent[]){const h=s.players[o].hero;h.maxHp+=n;e.push({id:allocEventId(s),type:'HERO_HP_RESET',playerId:o,hp:h.hp,maxHp:h.maxHp});}
function bestMana(s:GameState,o:PlayerId){const p=s.players[o];const max=Math.max(...colors.map(c=>p.maxManaPool[c]));return pick(s,colors.filter(c=>p.deckColors.includes(c)&&p.maxManaPool[c]===max))??p.hero.color;}
function maxMana(s:GameState,o:PlayerId,col:ManaColor,n:number,e:GameEvent[]){const p=s.players[o];p.maxManaPool[col]=Math.min(manaCapFor(p,col),p.maxManaPool[col]+n);emitManaUpdated(s,o,e);}
function refreshMana(s:GameState,o:PlayerId,col:ManaColor,n:number,e:GameEvent[]){const p=s.players[o];p.manaPool[col]=Math.min(p.maxManaPool[col],p.manaPool[col]+n);emitManaUpdated(s,o,e);}
function heal(s:GameState,o:PlayerId,row:number,n:number,e:GameEvent[],target=hero(o)){healTarget(s,o,tofuCardId(row),target,n,e);}
function damage(s:GameState,o:PlayerId,row:number,target:TargetRef,n:number,e:GameEvent[],source?:string){applyDamage(s,o,source,tofuCardId(row),target,n,e);}
function summon(s:GameState,o:PlayerId,id:string,e:GameEvent[],countMiss=true){const p=s.players[o],d=findCardDef(id),slot=getFreeBoardSlots(p)[0];
 if(!d||d.type!=='CREATURE')return false;
 if(slot===undefined||edenBlocksCard(s,o,id)){if(countMiss&&isTofuCreatureDef(d))changeTofuPoints(p,1);return false;}
 const m=placeMinionInSlot(s,o,d,allocInstanceId(s),slot,{isToken:true},e);
 if(d.keywords.includes('ETB'))resolveDeaths(s,e,resolveEffects(s,o,d,m.instanceId,undefined,e));
 return true;
}
function summonPool(s:GameState,o:PlayerId,pool:CardDefinition[],n:number,e:GameEvent[],countMiss=true){let missing=0;for(let i=0;i<n;i++){const d=pick(s,pool);if(d&&!summon(s,o,d.id,e,countMiss))missing++;}return missing;}
function toIngredient(c:CardInstance):CookIngredient|undefined {const d=findCardDef(c.cardId);if(!d)return undefined;
 return {id:c.instanceId,name:d.name,rarity:d.rarity??'COMMON',food:d.food&&d.type==='SORCERY',creature:d.type==='CREATURE',cookEffect:[28,29,30,50,52,55,78,79,82,83,84].includes(d.tofuCampaignRow??0)};
}
function isSeasoning(c:CardInstance){return findCardDef(c.cardId)?.name.includes('เครื่องปรุงครัวสวรรค์')===true;}
function fullCourseValid(cards:CardInstance[]){const spices=cards.filter(isSeasoning);const tofus=cards.filter(c=>isTofuCreatureDef(findCardDef(c.cardId)));
 return cards.length===8&&spices.length===4&&tofus.length===2&&cards.filter(c=>!isSeasoning(c)&&findCardDef(c.cardId)?.food&&findCardDef(c.cardId)?.type==='SORCERY').length===2&&!cards.some(c=>findCardDef(c.cardId)?.name.includes('เมนู'));
}
export function tofuCookSelectionPreview(s:GameState,o:PlayerId,ids:readonly string[]){
 const cards=s.players[o].hand.filter(c=>ids.includes(c.instanceId)).map(toIngredient).filter((c):c is CookIngredient=>!!c);
 return inspectCook(cards);
}
export function tofuAbilityAvailable(s:GameState,o:PlayerId,row:number):boolean{
 const p=s.players[o];if(row===9)return !p.tofuCookDueTurn&&p.hand.filter(c=>{const i=toIngredient(c);return i&&classifyCookIngredient(i)==='INGREDIENT'}).length>=2;
 if(row===7){const h=p.hand.filter(c=>!findCardDef(c.cardId)?.name.includes('เมนู'));return h.filter(isSeasoning).length>=4&&h.filter(c=>isTofuCreatureDef(findCardDef(c.cardId))).length>=2&&h.filter(c=>!isSeasoning(c)&&findCardDef(c.cardId)?.food&&findCardDef(c.cardId)?.type==='SORCERY').length>=2;}
 if(row===76)return p.resources.WHITE>=(p.field?.cardId===TOFU_KITCHEN_ID?2:3);
 return true;
}
export function tofuModeOptions(p:PendingBoardKeepChoice){
 const row=rowOf(p.casterCardId??'');
 if(p.tofuPick==='REFRESH')return (p.eligibleInstanceIds??[]).map(c=>({id:c,th:'รีเฟรชมานา '+c,en:'Refresh '+c+' mana'}));
 const special=row===39?['จ่ายฟ้า 2: Max Mana +1','Pay Blue 2: +1 max mana']:row===40?['จ่ายเหลือง 2: เกราะ +5','Pay Yellow 2: +5 Armor']:['จ่ายแดง 2: ฟื้น HP 5','Pay Red 2: heal 5 HP'];
 return [{id:'tofu-basic',th:'ฟื้น HP 3–4',en:'Heal 3–4 HP'},...(p.eligibleInstanceIds?.includes('tofu-paid')?[{id:'tofu-paid',th:special[0],en:special[1]}]:[])];
}
function offerMode(s:GameState,o:PlayerId,d:CardDefinition,source:string,mode:TofuPick,ids:string[]){
 s.pendingBoardKeepChoice={casterId:o,playerId:o,sourceInstanceId:source,casterCardId:d.id,outcome:'GRAY_MODE_CHOICE',limit:1,eligibleInstanceIds:ids,casterMustMaximize:true,tofuPick:mode};syncActiveClockPlayer(s);
}
function offer(s:GameState,o:PlayerId,d:CardDefinition,source:string,pickMode:TofuPick,cards:CardInstance[],limit:number){if(!cards.length)return;
 s.pendingBoardKeepChoice={casterId:o,playerId:o,sourceInstanceId:source,casterCardId:d.id,outcome:'GRAY_V2_PICK',limit,privateCards:cards.map(c=>({...c})),tofuPick:pickMode};syncActiveClockPlayer(s);
}
function releaseCook(s:GameState,o:PlayerId,source:string,e:GameEvent[]){const p=s.players[o],m=findMinionOnBoard(s,source)?.minion;
 if(m&&m.ownerId===o){m.activatedUsedThisTurn=false;setCreatureTapped(s,o,m,false,e);}else if(p.field?.instanceId===source){p.field.activatedUsedThisTurn=false;p.field.tapped=false;}
}
function consume(s:GameState,o:PlayerId,cards:CardInstance[]){const p=s.players[o],set=new Set(cards.map(c=>c.instanceId));p.hand=p.hand.filter(c=>!set.has(c.instanceId));p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;for(const c of cards)recordPermanentExile(s,o,c);}
export function tofuChoiceValid(s:GameState,o:PlayerId,pending:PendingBoardKeepChoice,ids:readonly string[]):boolean {
 if(!pending.tofuPick)return true;const p=s.players[o],cards=ids.map(id=>p.hand.find(c=>c.instanceId===id)).filter((c):c is CardInstance=>!!c);
 if(pending.tofuPick==='COOK')return ids.length===0||(cards.length===ids.length&&inspectCook(cards.map(toIngredient).filter((c):c is CookIngredient=>!!c)).valid);
 if(pending.tofuPick==='FULL_COURSE')return ids.length===0||(cards.length===ids.length&&fullCourseValid(cards));
 if(pending.tofuPick==='ZERO_WASTE')return ids.length===0||(ids.length>=2&&ids.length<=8&&ids.length%2===0);
 if(pending.tofuPick==='PAN')return ids.length>=1&&ids.length<=4;
 if(pending.tofuPick==='RICE')return ids.length>=1&&ids.length<=3;
 return ids.length===1;
}
export function tofuDefaultChoice(_s:GameState,_o:PlayerId,p:PendingBoardKeepChoice):string[]{
 const cards=p.privateCards??[];
 if(p.tofuPick==='FOOD_MODE'||p.tofuPick==='REFRESH')return (p.eligibleInstanceIds??[]).slice(0,1);
 if(p.tofuPick==='COOK')return cards.filter(c=>{const i=toIngredient(c);return i&&classifyCookIngredient(i)==='INGREDIENT'}).slice(0,4).map(c=>c.instanceId);
 if(p.tofuPick==='FULL_COURSE')return [...cards.filter(isSeasoning).slice(0,4),...cards.filter(c=>isTofuCreatureDef(findCardDef(c.cardId))).slice(0,2),...cards.filter(c=>!isSeasoning(c)&&findCardDef(c.cardId)?.food&&findCardDef(c.cardId)?.type==='SORCERY').slice(0,2)].map(c=>c.instanceId);
 if(p.tofuPick==='ZERO_WASTE')return cards.slice(0,Math.floor(Math.min(8,cards.length)/2)*2).map(c=>c.instanceId);
 return cards.slice(0,Math.min(p.limit,cards.length)).map(c=>c.instanceId);
}
export function settleTofuChoice(s:GameState,o:PlayerId,pending:PendingBoardKeepChoice,ids:readonly string[],e:GameEvent[]){
 const p=s.players[o],mode=pending.tofuPick;delete s.pendingBoardKeepChoice;
 const cards=ids.map(id=>p.hand.find(c=>c.instanceId===id)).filter((c):c is CardInstance=>!!c);
 if(mode==='COOK'){
   if(!ids.length){releaseCook(s,o,pending.sourceInstanceId,e);return;}
   const ing=cards.map(toIngredient).filter((c):c is CookIngredient=>!!c),usedRows=cards.flatMap(c=>rowOf(c.cardId)??[]);
   const plan=planTofuCooking(ing,s.rngState,{fryMultiplier:usedRows.includes(55)?2:1});if(!plan.valid){releaseCook(s,o,pending.sourceInstanceId,e);return;}
   s.rngState=plan.rngState;consume(s,o,cards);
   p.tofuCookJob={sourceId:pending.sourceInstanceId,dueTurn:s.turnNumber+plan.turns,ingredients:plan.check.ingredients,usedRows,menus:plan.menuRows,peculiar:plan.peculiar,scores:plan.scores,total:plan.total,min:plan.check.min,max:plan.check.max,junk:plan.check.junk.length,all:cards.length}; p.tofuCookDueTurn=p.tofuCookJob.dueTurn;
 }else if(mode==='FULL_COURSE'){
   if(!ids.length){releaseCook(s,o,pending.sourceInstanceId,e);return;}consume(s,o,cards);add(s,o,tofuCardId(17));
 }else if(mode==='PAN'){
   let n=0;for(const id of ids){const m=findMinionOnBoard(s,id)?.minion;if(m?.ownerId===o&&isTofuCreatureDef(findCardDef(m.cardId))){exileCreature(s,id,e);n++;}}
   heal(s,o,55,3*n,e);
 }else if(mode==='ZERO_WASTE'){
   const chosen=p.graveyard.filter(c=>ids.includes(c.instanceId)&&findCardDef(c.cardId)?.food); p.graveyard=p.graveyard.filter(c=>!chosen.includes(c));
   for(const c of chosen)recordPermanentExile(s,o,c); for(let i=0;i<chosen.length/2;i++)add(s,o,pick(s,chosen)?.cardId);
   e.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:o,count:p.graveyard.length});
 }else if(mode==='FOOD_MODE'){
  const row=rowOf(pending.casterCardId??'')??39;
  const c:ManaColor=row===39?'BLUE':row===40?'YELLOW':'RED';
  if(ids[0]==='tofu-paid'&&midasPlayableMana(p)[c]>=2){spendPlayerMana(s,o,{colored:{[c]:2},generic:0},0,e,pending.sourceInstanceId);
   if(row===39)maxMana(s,o,bestMana(s,o),1,e);else if(row===40)gainArmor(s,o,hero(o),5,e);else heal(s,o,row,5,e);
  }else heal(s,o,row,3+roll(s,2),e);
 }else if(mode==='REFRESH'){if(colors.includes(ids[0] as ManaColor))refreshMana(s,o,ids[0] as ManaColor,roll(s,3),e);}
 else if(mode==='RICE')for(const id of ids){const m=findMinionOnBoard(s,id)?.minion;if(m?.ownerId===o)buffCreature(s,m,1,1,false,undefined,e);}
}
function finishCook(s:GameState,o:PlayerId,job:TofuCookJob,e:GameEvent[]){
 const p=s.players[o];const menus:string[]=[],rewards:string[]=[];
 const giveReward=(row:number)=>{const id=tofuCardId(row);if(add(s,o,id))rewards.push(id);};
 const odds=(row:number,menuRow:number)=>tofuCreatureChance(byRow(row)?.rarity??'COMMON',job.ingredients.filter(c=>c.creature&&c.name.includes('เต้าหู้')).length,hasSpecialIngredient(menuRow,job.ingredients), (tofuPoints(p)>=80?15:tofuPoints(p)>=60?5:0)+10*job.usedRows.filter(r=>r>=35&&r<=38).length);
 for(const row of job.menus){
   const id=row===169?pick(s,menuPool().filter(c=>!c.tofuCampaignRow))?.id:tofuCardId(row);
   if(add(s,o,id)&&id)menus.push(id);
   if(!job.peculiar){const recipe=TOFU_RECIPES.find(r=>r.row===row),bonus=pick(s,recipe?.bonusRows??[]);if(bonus!==undefined&&chance(s,odds(bonus,row)))giveReward(bonus);}
 }
 if(!job.peculiar){
   if(board(p).some(m=>m.cardId===TOFU_CHEF_ID)){const matched=job.usedRows.flatMap(row=>({35:[13],36:[12],37:[14],38:[15]} as Record<number,number[]>)[row]??[]);giveReward(pick(s,matched.length?matched:[12,13,14,15])!);}
   for(const row of job.usedRows){
     if(row===52&&chance(s,50))giveReward(62);
     else if(row>=64&&row<=68&&chance(s,row<=66?35:20)){for(let i=0;i<(row<=66?2:1);i++)giveReward(({64:72,65:75,66:73,67:20,68:21} as Record<number,number>)[row]);}
   }
   for(const row of job.usedRows){
     if(row===28)gainArmor(s,o,hero(o),2*(menus.length+rewards.length),e);
     else if(row===29){const n=2*(menus.length+rewards.length);growHero(s,o,n,e);heal(s,o,row,n,e);}
     else if(row===30||row===83)heal(s,o,row,6,e);
     else if(row===82)growHero(s,o,3,e);else if(row===84)gainArmor(s,o,hero(o),4,e);
     else if(row===50){const m=pick(s,board(p).filter(m=>isTofuCreatureDef(findCardDef(m.cardId))));if(m){buffCreature(s,m,0,5,false,undefined,e);applyStatus(s,o,minion(m.instanceId),'moltenArmor',5,e);}}
     else if(row===78||row===79)kitchenware(s,o,row,e);
     else if(row===55){
       p.tofuPendingPan=(p.tofuPendingPan??0)+1;
     }
   }
 }
 p.tofuCookReport={turn:s.turnNumber,menus,rewards,scores:job.scores,total:job.total,min:job.min,max:job.max,junk:job.junk,all:job.all,peculiar:job.peculiar};
}
export function noteTofuDiscard(s:GameState,o:PlayerId,c:CardInstance,e:GameEvent[]){const row=rowOf(c.cardId);if(row===78||row===79)kitchenware(s,o,row,e);}
function kitchenware(s:GameState,o:PlayerId,row:number,e:GameEvent[]){const m=pick(s,board(s.players[o]).filter(m=>isTofuCreatureDef(findCardDef(m.cardId))));if(m)buffCreature(s,m,row===78?3:0,row===79?3:0,false,undefined,e);gainResource(s,o,'YELLOW',1,tofuCardId(row),e);}
export function advanceTofuTurn(s:GameState,o:PlayerId,e:GameEvent[]){
 for(const who of ['player','ai'] as const){const p=s.players[who],job=p.tofuCookJob;
  for(const entry of p.phasedOut)if(entry.tofuReturnTurn!==undefined)entry.turnsRemaining=Math.max(0,Math.ceil((entry.tofuReturnTurn-s.turnNumber)/2));
  const due=p.phasedOut.filter(x=>x.tofuReturnTurn!==undefined&&x.tofuReturnTurn<=s.turnNumber);
  p.phasedOut=p.phasedOut.filter(x=>!due.includes(x));
  for(const entry of due){const slot=getFreeBoardSlots(p)[0];entry.minion.health=entry.minion.maxHealth;if(slot!==undefined)putPhasedCreatureBack(s,who,entry,slot,e);else{recordExiledBoardCard(s,entry.minion);e.push({id:allocEventId(s),type:'CREATURE_LEFT_BOARD',ownerId:who,instanceId:entry.minion.instanceId,cardId:entry.minion.cardId,destination:'EXILE'});}}
  if(job&&job.dueTurn<=s.turnNumber){delete p.tofuCookJob;delete p.tofuCookDueTurn;finishCook(s,who,job,e);}
  if(tofuPoints(p)>=100){const spend=1+roll(s,20);changeTofuPoints(p,-spend);
    const missing=summonPool(s,who,tofuPool(),spend,e,false);
    for(let i=0;i<missing;i++){const m=pick(s,board(p).filter(m=>isTofuCreatureDef(findCardDef(m.cardId))));if(m){const a=roll(s,2);buffCreature(s,m,a,1-a,false,undefined,e);}}
  }
 }
 const p=s.players[o];for(const a of p.altars??[]){
   const row=a&&rowOf(a.cardId);
   if(row===26)give(s,o,foodPool(),2);
   if(row===31)give(s,o,seasoning(),2);
   if(row===57)give(s,o,tofuPool('COMMON'),2);
   if(row===60&&a!.remaining!==undefined&&a!.remaining>0){for(let i=0;i<2;i++)give(s,o,chance(s,60)?seasoning('RARE'):foodPool(),1);a!.remaining!--;}
   if(row===85&&a!.remaining!==undefined&&a!.remaining>0){summonPool(s,o,tofuPool('COMMON'),2,e);a!.remaining!--;}
 }
 for(const m of board(p))if(rowOf(m.cardId)===8&&changeTofuPoints(p,-20)){
  for(let i=0;i<7;i++)summon(s,o,tofuCardId(71),e);
  for(let i=0;i<13&&s.phase==='PLAYING';i++){const target=pick(s,[hero(other(o)),...board(s.players[other(o)]).map(m=>minion(m.instanceId))])!;damage(s,o,8,target,1,e,m.instanceId);resolveDeaths(s,e);checkHeroDeath(s,e);}
 }
}
export function noteTofuExile(s:GameState,o:PlayerId,c:CardInstance){const p=s.players[c.graveyardOriginalOwnerId??o];if(!hasTofuPot(p)||!isTofuCreatureDef(findCardDef(c.cardId))||p.tofuRestedIds?.includes(c.instanceId))return;
 p.tofuRestedIds=[...(p.tofuRestedIds??[]),c.instanceId];changeTofuPoints(p,1);
}
function overflowPot(s:GameState,e:GameEvent[]){
  for(let i=0;i<60&&s.phase==='PLAYING';i++){
    const who=roll(s,2)===0?'player':'ai',h=hero(who),m=pick(s,board(s.players[who]));const r=pick(s,m?[0,1,2,3,4]:[1,2,3])!;
    if(r===0&&m){const a=roll(s,2);buffCreature(s,m,a,1-a,false,undefined,e);}
    else if(r===1)growHero(s,who,1,e);else if(r===2)heal(s,who,11,1,e);else if(r===3)damage(s,other(who),11,h,1,e);else if(m)damage(s,other(who),11,minion(m.instanceId),1,e);
    resolveDeaths(s,e);checkHeroDeath(s,e);
  }
}
export function settleTofuCampaign(s:GameState,e:GameEvent[]){
 if(s.phase!=='PLAYING')return;
 for(const o of ['player','ai'] as const){const p=s.players[o];
  if(!s.pendingBoardKeepChoice&&!s.pendingDrawHandChoice&&(p.tofuPendingPan??0)>0){
   const candidates=board(p).filter(m=>isTofuCreatureDef(findCardDef(m.cardId)));
   if(!candidates.length)delete p.tofuPendingPan;
   else {p.tofuPendingPan!--;offer(s,o,byRow(55)!,allocInstanceId(s),'PAN',candidates.map(m=>({instanceId:m.instanceId,cardId:m.cardId})),4);}
  }
  if(!hasTofuPot(p)){delete p.tofuRestPoints;delete p.tofuRestedIds;continue;}
  if(tofuPoints(p)>=120){changeTofuPoints(p,-60);e.push({id:allocEventId(s),type:'SPELL_CAST',playerId:o,instanceId:allocInstanceId(s),cardId:tofuCardId(11)});overflowPot(s,e);}
  if(tofuPoints(p)>=20&&p.altars?.some(a=>!a)&&!p.altars?.some(a=>a?.cardId===tofuCardId(57))){
   const c=p.hand.find(c=>c.cardId===tofuCardId(57))??p.deck.find(c=>c.cardId===tofuCardId(57));
   if(c&&placeAltar(p,c)){p.hand=p.hand.filter(x=>x.instanceId!==c.instanceId);p.deck=p.deck.filter(x=>x.instanceId!==c.instanceId);p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;}
  }
  for(const m of board(p)){const r=rowOf(m.cardId);if(m.tofuThresholdAwarded||p.tofuAwardedIds?.includes(m.instanceId))continue;
   if(tofuPoints(p)>=40&&(r===20||r===21)){give(s,o,r===20?seasoning('EPIC'):foodPool().filter(d=>d.rarity==='EPIC'),1);m.tofuThresholdAwarded=true;p.tofuAwardedIds=[...(p.tofuAwardedIds??[]),m.instanceId];}
   else if(tofuPoints(p)>=80&&(r===45||r===46)){if(r===45)applyStatus(s,o,minion(m.instanceId),'moltenArmor',1,e);else m.statuses.frostResistance=Math.min(4,(m.statuses.frostResistance??0)+1);m.tofuThresholdAwarded=true;p.tofuAwardedIds=[...(p.tofuAwardedIds??[]),m.instanceId];}
  }
 }
}
export function resolveTofuEffect(s:GameState,o:PlayerId,d:CardDefinition,source:string,target:TargetRef|undefined,e:GameEvent[],row:number,stage:'CAST'|'ACTIVATE'|'START'){
 const p=s.players[o],enemy=s.players[other(o)],m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
 const ally=board(p).filter(x=>isTofuCreatureDef(findCardDef(x.cardId)));
 const cost=TOFU_POINT_COSTS[row]??0;if(stage==='CAST'&&cost>0&&!changeTofuPoints(p,-cost))return;
 const randomHeal=(n:number,min=0)=>heal(s,o,row,min+roll(s,n-min+1),e);
 switch(row){
  case 7:case 9:{if(stage!=='ACTIVATE')break;const candidates=p.hand.filter(c=>{const i=toIngredient(c);return i&&classifyCookIngredient(i)!=='FORBIDDEN'&&(row===9||isSeasoning(c)||i.food||i.creature&&isTofuCreatureDef(findCardDef(c.cardId)));});
    offer(s,o,d,source,row===7?'FULL_COURSE':'COOK',candidates,row===7?8:candidates.length);break;}
  case 8:break; // Cast cost already paid; recurring effect is on owner turn.
  case 11:overflowPot(s,e);break;
  case 16:{if(!target)break;const n=roll(s,16);
    if(target.kind==='HERO'){if(roll(s,2))heal(s,o,row,n,e,target);else damage(s,o,row,target,n,e);}
    else if(m){const val=roll(s,2)?n:-n;if(roll(s,2))buffCreature(s,m,val,0,false,undefined,e);else buffCreature(s,m,0,val,false,undefined,e);}
    break;}
  case 17:give(s,o,menuPool(),10);break;
  case 22:case 23:{
    if(p.field?.cardId===TOFU_KITCHEN_ID){if(row===22)summonPool(s,o,kitchenPool(),2,e);else give(s,o,seasoning('EPIC'),3);break;}
    if(row===23){takeDeck(s,o,d=>d.id===TOFU_KITCHEN_ID,1);break;}
    const item=p.hand.find(c=>c.cardId===TOFU_KITCHEN_ID)??p.deck.find(c=>c.cardId===TOFU_KITCHEN_ID);
    if(item){p.hand=p.hand.filter(c=>c.instanceId!==item.instanceId);p.deck=p.deck.filter(c=>c.instanceId!==item.instanceId);p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
      const prior=p.field;if(prior){leaveFrostAcademy(s,o,prior,e);p.field=null;emberFieldLeaves(s,o,prior,e);addCardToGraveyard(s,o,prior,e,!!findCardDef(prior.cardId)?.collectible);}
      p.field={instanceId:item.instanceId,cardId:item.cardId,ownerId:o,biome:'SANCTUARY',tapped:false,activatedUsedThisTurn:false};delete p.myrDiscount;s.lastFieldPlayedBy=o;
      e.push({id:allocEventId(s),type:'FIELD_PLAYED',playerId:o,instanceId:item.instanceId,cardId:item.cardId,biome:'SANCTUARY',...(prior&&{replacedCardId:prior.cardId})});
    }break;}
  case 24:for(const c of board(p))if(isHeavenlyKitchenCreature(findCardDef(c.cardId)))buffCreature(s,c,3,3,true,undefined,e);break;
  case 25:if(m&&findCardDef(m.cardId)?.rarity!=='LEGENDARY')resolveDeaths(s,e,new Set([m.instanceId]));break;
  case 26:case 27:case 31:case 57:case 60:case 85:break; // persistent Altar hooks
  case 28:{const overflow=Math.max(0,8-(p.hero.maxHp-p.hero.hp));heal(s,o,row,8,e);gainArmor(s,o,hero(o),overflow,e);break;}
  case 29:growHero(s,o,8,e);break;
  case 30:heal(s,o,row,3,e);break;
  case 34:if(m)heal(s,o,row,2,e,minion(m.instanceId));heal(s,o,row,3,e);break;
  case 39:case 40:case 41:{const c:ManaColor=row===39?'BLUE':row===40?'YELLOW':'RED';if(midasPlayableMana(p)[c]>=2)offerMode(s,o,d,source,'FOOD_MODE',['tofu-basic','tofu-paid']);else randomHeal(4,3);break;}
  case 48:case 49:if(stage==='CAST')changeTofuPoints(p,10);else takeDeck(s,o,card=>card.rarity==='COMMON'&&(row===48?card.type==='CREATURE':['SORCERY','INSTANT'].includes(card.type)),1);break;
  case 50:{const a=pick(s,ally);if(a)buffCreature(s,a,0,5,false,undefined,e);break;}
  case 51:if(target)damage(s,o,row,target,5,e);break;
  case 52:drawCards(s,o,3,e);break;
  case 53:case 81:if(m?.ownerId===o&&isHeavenlyKitchenCreature(findCardDef(m.cardId))&&!m.tapped){setCreatureTapped(s,o,m,true,e);if(row===53)takeDeck(s,o,isHeavenlyKitchenCreature,2);else drawCards(s,o,2,e);}break;
  case 54:{const pts=tofuPoints(p);heal(s,o,row,pts>=100?18:pts>=41?12:8,e);break;}
  case 55:offer(s,o,d,source,'PAN',ally.map(m=>({instanceId:m.instanceId,cardId:m.cardId})),4);break;
  case 56:{const held=p.hand.filter(c=>findCardDef(c.cardId)?.name.includes('เมนู')&&['SORCERY','INSTANT'].includes(findCardDef(c.cardId)?.type??''));
    for(const c of held){const menu=findCardDef(c.cardId);if(!menu)continue;
      const r=menu.tofuCampaignRow;let resolved=true;const a=pick(s,board(p));
      if(r===16){const n=1+roll(s,15);if(a&&roll(s,2)){const delta=roll(s,2)?n:-n;if(roll(s,2))buffCreature(s,a,delta,0,false,undefined,e);else buffCreature(s,a,0,delta,false,undefined,e);}else heal(s,o,row,n,e);}
      else if(r===86)drawCards(s,o,1,e);
      else if(r===87||r===88){if(a)buffCreature(s,a,r===87?1+roll(s,2):0,r===88?1+roll(s,2):0,false,undefined,e);else resolved=false;}
      else if(r===89)refreshMana(s,o,bestMana(s,o),1+roll(s,2),e);
      else if(r===90)gainArmor(s,o,hero(o),1+roll(s,2),e);
      else if(r===91)heal(s,o,row,1+roll(s,2),e);
      else if(r===92)maxMana(s,o,bestMana(s,o),1,e);
      else if(r===32||r===33){} // suppress damage
      else if(r===34){if(a)heal(s,o,row,2,e,minion(a.instanceId));heal(s,o,row,3,e);}
      else if(r===61){heal(s,o,row,2,e);refreshMana(s,o,bestMana(s,o),1,e);}
      else if(r===62)drawCards(s,o,1,e);
      else if(r===63){for(const y of board(p).slice(0,3))buffCreature(s,y,1,1,false,undefined,e);}
      else if(c.cardId==='dec12-black-084'){heal(s,o,row,4,e);}
      else if(c.cardId==='dec12-black-085'){if(a)buffCreature(s,a,1,1,false,undefined,e);else resolved=false;}
      else if(c.cardId==='dec13-eden-029'){resolveEffects(s,o,menu,c.instanceId,undefined,e);}
      else if(c.cardId==='dec13-eden-030'){if(a)buffCreature(s,a,-5,-5,false,undefined,e);else resolved=false;}
      else resolved=false; // avoid unsafe recursion or unrelated complex effects.
      if(resolved){e.push({id:allocEventId(s),type:'SPELL_CAST',playerId:o,instanceId:c.instanceId,cardId:c.cardId});p.hand=p.hand.filter(x=>x.instanceId!==c.instanceId);p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;addCardToGraveyard(s,o,c,e,false);growHero(s,o,2,e);}
    }break;}
  case 58:offer(s,o,d,source,'ZERO_WASTE',p.graveyard.filter(c=>findCardDef(c.cardId)?.food&&!findCardDef(c.cardId)?.foodRandomExcluded),8);break;
  case 59:for(const index of [0,enemy.board.length-1]){const m=enemy.board[index];if(m){phaseCreature(s,m.instanceId,e,{turns:3,exileIfBoardFull:true});const entry=enemy.phasedOut.find(c=>c.minion.instanceId===m.instanceId);if(entry)entry.tofuReturnTurn=s.turnNumber+6;}}break;
  case 61:if(target)heal(s,o,row,2,e,target);refreshMana(s,o,bestMana(s,o),1,e);break;
  case 63:offer(s,o,d,source,'RICE',board(p).map(m=>({instanceId:m.instanceId,cardId:m.cardId})),3);break;
  case 76:if(p.resources.WHITE>=(p.field?.cardId===TOFU_KITCHEN_ID?2:3)){spendSupplementalResource(s,o,'WHITE',p.field?.cardId===TOFU_KITCHEN_ID?2:3,e);drawCards(s,o,1,e);}break;
  case 77:for(let i=0;i<(p.field?.cardId===TOFU_KITCHEN_ID?3:2);i++)summon(s,o,tofuCardId(71),e);break;
  case 78:case 79:kitchenware(s,o,row,e);break;
  case 80:maxMana(s,o,'WHITE',1,e);break;
  case 82:growHero(s,o,2,e);break;
  case 83:heal(s,o,row,3,e);break;
  case 84:gainArmor(s,o,hero(o),2,e);break;
  case 86:drawCards(s,o,roll(s,2),e);break;
  case 87:case 88:if(m)buffCreature(s,m,row===87?roll(s,3):0,row===88?roll(s,3):0,false,undefined,e);break;
  case 89:offerMode(s,o,d,source,'REFRESH',colors.filter(c=>p.deckColors.includes(c)));break;
  case 90:gainArmor(s,o,hero(o),roll(s,3),e);break;
  case 91:randomHeal(2);break;
  case 92:maxMana(s,o,bestMana(s,o),roll(s,2),e);break;
 }
}
