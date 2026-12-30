import {MIDAS_CASTLE_ID} from './midasCampaignRules';
import {resolveGbrRed,isGbrRedAction,type GbrRedAction,gbrRedId,gbrRedOverheat,gbrRedStartTurn,gbrRedAfterDamage,gbrRedNight} from './redGbr';
import {recordManorBloodLoss} from './manorBloodContract';
import {findCardDef,getCardDef} from './cardRegistry';
import {addCardToGraveyard,allocEventId,allocInstanceId,applyDamage,applyStatus,buffCreature,chooseFreeBoardSlot,drawCards,emitManaUpdated,findMinionOnBoard,placeMinionInSlot,resolveDeaths,resolveEffects,spendSupplementalResource} from './effects';
import type {GameEvent} from './events';
import {getBoardMinions,getEffectiveCreatureStats} from './positioning';
import {nextInt,shuffleWithRng} from './rng';
import {consumeArmor,getBurnStacks,setBurnStacks} from './status';
import {MAX_MANA_PER_COLOR,type CardDefinition,type CardInstance,type GameState,type MinionInstance,type PlayerId,type TargetRef} from './types';
import {offerGrayModeChoice} from './grayModeChoice';
import {leaveFrostAcademy} from './frostWave';
import {getOpponentId} from './validation';

export type EmberAction = 'KNIGHT'|'SALAMANDER'|'FORGE_ENTER'|'FELGRA'|'INQUISITOR'|'SPIRIT'|'QUEEN_ENTER'|'DRAGON_ENTER'|'EMPEROR_ENTER'|'STORM'|'BLOOD'|'RITUAL'|'CATACLYSM'|'METEORS'|'ECLIPSE'|'RUPTURE'|'LAST_BREATH'|'PACT'|'CAPITAL_ENTER'|'SUNFORGE_ENTER'|'HARVEST'|'FORGE_TAP'|'TITAN'|'QUEEN_TAP'|'EMPEROR_ORDER'|'CAPITAL_TAP'|'SUNFORGE_TAP'|'SPIRIT_DEATH'|'EMPEROR_DEATH'|'CAPITAL_DEATH'|'SUNFORGE_DEATH'|GbrRedAction;
export const emberId=(n:number)=>'dec13-ember-'+String(n).padStart(3,'0');
export const EMBER_SPIRIT=emberId(11), EMBER_QUEEN=emberId(12), EMBER_EMPEROR=emberId(14), EMBER_SUNFORGE=emberId(25), EMBER_ECLIPSE=emberId(20);
const red=(cardId:string)=>findCardDef(cardId)?.colors.includes('RED')===true;
const heroes=(p:PlayerId):TargetRef=>({kind:'HERO',playerId:p});
const ref=(m:MinionInstance):TargetRef=>({kind:'MINION',instanceId:m.instanceId});
const live=(s:GameState,p:PlayerId)=>getBoardMinions(s.players[p]).filter(m=>getEffectiveCreatureStats(s,m).health>0);
const random=<T>(s:GameState,options:readonly T[])=>{
  if(!options.length)return undefined;
  const r=nextInt(s.rngState,options.length);s.rngState=r.nextState;return options[r.value];
};
const pool=(s:GameState,p:PlayerId)=>[heroes(p),...live(s,p).map(ref)];
const both=(s:GameState)=>[...live(s,'player'),...live(s,'ai')].map(ref);
export function getEmberSpiritFuel(s:GameState,owner:PlayerId):CardInstance[]{
  return s.players[owner].graveyard.filter(c=>{
    const def=findCardDef(c.cardId);return def?.type==='CREATURE'&&def.collectible&&!c.createdToken&&red(c.cardId);
  });
}
export const emberInferno=(s:GameState,owner:PlayerId)=>{
  const foe=getOpponentId(owner);return s.players[foe].hero.statuses.burn+getBoardMinions(s.players[foe]).filter(m=>m.health>0).reduce((a,m)=>a+m.statuses.burn,0)>=5;
};
export function emberPrice(def:CardDefinition,base:CardDefinition,s:GameState,owner:PlayerId,fuel=0):CardDefinition{
  const p=s.players[owner];
  let discount=0,floor=0;
  if(base.id===EMBER_SPIRIT)discount+=fuel;
  if(base.id===EMBER_EMPEROR){discount+=Math.min(8,getEmberSpiritFuel(s,owner).length);floor=22;}
  if(base.colors.includes('RED')&&s.activePlayer===owner){
    if(base.type==='CREATURE'&&p.field?.cardId===gbrRedId(136)&&p.emberFirstCreatureTurn!==s.turnNumber){discount+=4;}
    if(base.type==='CREATURE'&&p.field?.cardId===EMBER_SUNFORGE&&p.emberFirstCreatureTurn!==s.turnNumber){discount+=2;floor=Math.max(3,floor);}
    if((base.type==='INSTANT'||base.type==='SORCERY')&&p.emberFirstSpellTurn!==s.turnNumber&&live(s,owner).some(m=>m.cardId===emberId(6))){discount+=1;floor=Math.max(1,floor);}
  }
  if(!discount&&floor!==22)return def;
  if(floor===22&&def.cost<22)return {...def,cost:22,manaCost:{colored:{RED:22},generic:0}};
  const amount=Math.min(def.manaCost.colored.RED??0,Math.max(0,Math.min(discount,def.cost-floor)));
  return amount?{...def,cost:def.cost-amount,manaCost:{...def.manaCost,colored:{...def.manaCost.colored,RED:(def.manaCost.colored.RED??0)-amount}}}:def;
}
export function emberFirstCast(s:GameState,owner:PlayerId,base:CardDefinition,gotDiscount:boolean,events:GameEvent[]){
  if(s.activePlayer!==owner)return;
  const p=s.players[owner];
  if(!base.colors.includes('RED')){if(base.type==='CREATURE'&&p.field?.cardId===gbrRedId(136))p.emberFirstCreatureTurn=s.turnNumber;return;}
  if(base.type==='CREATURE'){p.emberFirstCreatureTurn=s.turnNumber;return;}
  if(base.type!=='INSTANT'&&base.type!=='SORCERY')return;
  p.emberFirstSpellTurn=s.turnNumber;
  if(gotDiscount)emberLoseHP(s,owner,1,events);
}
export function emberLoseHP(s:GameState,p:PlayerId,amount:number,events:GameEvent[],trackBlood=true):void{
  const hero=s.players[p].hero;const hp=hero.hp;hero.hp-=amount;
  if(trackBlood)recordManorBloodLoss(s,p,Math.min(Math.max(0,hp),amount),events);
  events.push({id:allocEventId(s),type:'HERO_HP_RESET',playerId:p,hp:hero.hp,maxHp:hero.maxHp});
}
function flame(s:GameState,p:PlayerId,n:number,sourceCardId:string,events:GameEvent[]){
  s.players[p].resources.RED+=n;
  events.push({id:allocEventId(s),type:'RESOURCE_GAINED',playerId:p,color:'RED',amount:n,newTotal:s.players[p].resources.RED,sourceCardId});
}
export function emberBurnExtra(s:GameState,owner:PlayerId,cardId:string,events:GameEvent[],eventStart:number){
  if(cardId===EMBER_QUEEN||s.players[owner].emberQueenBonusTurn===s.turnNumber||
      !getBoardMinions(s.players[owner]).some(m=>m.cardId===EMBER_QUEEN&&!m.myrSeal&&m.health>0))return;
  const targets:TargetRef[]=[];
  for(const e of events.slice(eventStart)){
    if(e.type!=='STATUS_APPLIED'||e.status!=='burn'||e.sourcePlayerId!==owner||e.amount<=0)continue;
    const ref=e.target;
    if(ref.kind==='HERO'?ref.playerId===owner:findMinionOnBoard(s,ref.instanceId)?.ownerId!==getOpponentId(owner))continue;
    if(!targets.some(t=>t.kind==='HERO'?ref.kind==='HERO'&&t.playerId===ref.playerId:ref.kind==='MINION'&&t.instanceId===ref.instanceId))targets.push(ref);
  }
  const target=random(s,targets);
  if(target){s.players[owner].emberQueenBonusTurn=s.turnNumber;applyStatus(s,owner,target,'burn',1,events);}
}
export function emberQueenPay(s:GameState,owner:PlayerId,pay:boolean,events:GameEvent[]){
  if(pay&&s.players[owner].resources.RED>=2)spendSupplementalResource(s,owner,'RED',2,events);
  else applyStatus(s,owner,heroes(owner),'burn',1,events);
}
function takeBurn(s:GameState,source:PlayerId,target:TargetRef,requested:number,events:GameEvent[]):number{
  const found=target.kind==='MINION'?findMinionOnBoard(s,target.instanceId):undefined;
  const p=target.kind==='HERO'?target.playerId:found?.ownerId;
  if(!p)return 0;
  const status=target.kind==='HERO'?s.players[p].hero.statuses:found!.minion.statuses;
  const stacks=getBurnStacks(status,getOpponentId(p)),ordinary=stacks.filter(st=>!st.gbrSolarLock),count=Math.min(ordinary.length,requested);
  if(count>0){
    let removed=0;setBurnStacks(status,stacks.filter(st=>st.gbrSolarLock||removed++>=count),p);
    events.push({id:allocEventId(s),type:'STATUS_REMOVED',sourcePlayerId:source,target,status:'burn',amount:count,totalStacks:status.burn});
  }
  return count;
}
function detonate(s:GameState,owner:PlayerId,c:CardDefinition,source:string,t:TargetRef,events:GameEvent[],cap=t.kind==='HERO'?4:6){
  const amount=takeBurn(s,owner,t,Infinity,events);
  if(amount)applyDamage(s,owner,source,c.id,t,amount*2,events,{cap});
}
function burn(s:GameState,owner:PlayerId,t:TargetRef,n:number,events:GameEvent[]){
  applyStatus(s,owner,t,'burn',n,events);
}
function night(s:GameState,owner:PlayerId,c:CardDefinition,source:string,events:GameEvent[]){
  resolveEffects(s,owner,c,source,undefined,events,0,[{type:'SET_TIME_OF_DAY',timeOfDay:'NIGHT',force:true}]);
}
export function emberOverheatEffects(s:GameState,owner:PlayerId,c:CardDefinition,source:string,events:GameEvent[],target?:TargetRef){
  gbrRedOverheat(s,owner,c,source,target,events);
  const p=s.players[owner],enemy=getOpponentId(owner);
  if(c.id===emberId(6)){
    const hit=random(s,p.deck.filter(x=>{const d=findCardDef(x.cardId);return d&&red(x.cardId)&&['INSTANT','SORCERY'].includes(d.type);}));
    if(hit){p.deck=p.deck.filter(x=>x.instanceId!==hit.instanceId);p.hand.push(hit);p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;}
  }
  if(c.id===emberId(10)){
    const m=findMinionOnBoard(s,source)?.minion;
    if(m){m.emberOverheatBurnTurn=s.turnNumber;buffCreature(s,m,0,0,true,['HASTE','ARMOR_PIERCE'],events);}
  }
  if(c.id===emberId(15))for(const t of [...live(s,owner),...live(s,enemy)].map(ref))applyDamage(s,owner,source,c.id,t,2,events);
}
export function emberFieldLeaves(s:GameState,owner:PlayerId,f:NonNullable<GameState['players'][PlayerId]['field']>,events:GameEvent[]){
  const def=findCardDef(f.cardId);
  if(def?.finalTrigger?.some(e=>e.type==='RED_EMBER')){
    events.push({id:allocEventId(s),type:'FINAL_TRIGGER_FIRED',playerId:owner,sourceInstanceId:f.instanceId,cardId:def.id});
    resolveEffects(s,owner,def,f.instanceId,undefined,events,0,def.finalTrigger);
  }
}
export function emberStartTurn(s:GameState,owner:PlayerId,events:GameEvent[]){
  gbrRedStartTurn(s,owner,events);
  const p=s.players[owner],opp=getOpponentId(owner);
  for(const m of live(s,owner)){
    if(m.cardId===EMBER_QUEEN){
      if(p.resources.RED>=2&&!s.pendingBoardKeepChoice)offerGrayModeChoice(s,owner,EMBER_QUEEN,m.instanceId,events);
      else emberQueenPay(s,owner,false,events);
    }
    if(m.emberAfterburnAt!==undefined&&m.emberAfterburnAt<s.turnNumber){
      delete m.emberAfterburnAt;burn(s,owner,heroes(opp),2,events);
    }
  }
  const f=p.field;
  if(f?.cardId===emberId(24))emberLoseHP(s,owner,1,events);
  if(f?.cardId===EMBER_SUNFORGE){flame(s,owner,2,f.cardId,events);burn(s,owner,heroes(owner),1,events);}
}
export function emberEndTurn(s:GameState,owner:PlayerId|undefined,events:GameEvent[]){
  for(const p of ['player','ai'] as const)
    for(const m of live(s,p).filter(m=>m.emberOverheatBurnTurn===s.turnNumber)){
      delete m.emberOverheatBurnTurn;
      applyDamage(s,p,m.instanceId,m.cardId,ref(m),5,events,{piercing:true});
    }
  if(!owner)return;
  const p=s.players[owner],f=p.field;
  if(!f||f.cardId!==EMBER_SUNFORGE||p.hero.statuses.burn<5||p.emberMeltdownTurn===s.turnNumber)return;
  p.emberMeltdownTurn=s.turnNumber;takeBurn(s,owner,heroes(owner),5,events);
  applyDamage(s,owner,f.instanceId,f.cardId,heroes(owner),5,events,{piercing:true});
  for(const t of both(s))applyDamage(s,owner,f.instanceId,f.cardId,t,2,events);
  flame(s,owner,2,f.cardId,events);
}
export function emberDaybreak(s:GameState,previous:string,events:GameEvent[]){
  gbrRedNight(s,events);
  if(previous!=='DAY'&&s.timeOfDay==='DAY')for(const p of ['player','ai'] as const){
    for(const m of live(s,p))if(m.cardId===emberId(13)&&m.armor>0){
      const amount=consumeArmor(m,m.armor);
      events.push({id:allocEventId(s),type:'ARMOR_REMOVED',sourcePlayerId:p,target:ref(m),amount,newArmor:0});
    }
  }
}
export function emberDeathPulse(s:GameState,dead:readonly {minion:MinionInstance}[],events:GameEvent[]){
  const count=dead.filter(({minion})=>minion.statuses.burn>0).length;
  if(!count)return;
  for(const p of ['player','ai'] as const)for(const m of live(s,p).filter(m=>m.cardId===emberId(2))){
    const used=m.emberHarvest?.turn===s.turnNumber?m.emberHarvest.count:0;
    const gain=Math.min(count,2-used);
    if(gain>0){m.emberHarvest={turn:s.turnNumber,count:used+gain};flame(s,p,gain,m.cardId,events);}
  }
}
export function emberAfterDamage(s:GameState,sourceId:string|undefined,victim:MinionInstance|undefined,target:TargetRef,dealt:number,combat:boolean|undefined,events:GameEvent[],received=dealt){
  const moltenSource=sourceId?findMinionOnBoard(s,sourceId)?.minion:undefined;
  const canBurn=Boolean(moltenSource&&(moltenSource.statuses.moltenArmor??0)>0);
  gbrRedAfterDamage(s,sourceId,victim,target,dealt,events,received);
  if(victim&&received>0&&moltenSource&&canBurn)burn(s,moltenSource.ownerId,target,1,events);
  if(!combat||!sourceId||dealt<=0)return;
  const source=findMinionOnBoard(s,sourceId)?.minion;if(!source)return;
  const eventStart=events.length;
  if(victim){
    if(source.cardId===emberId(5)&&source.emberWolfTurn!==s.turnNumber&&getEffectiveCreatureStats(s,victim).health<=0){
      source.emberWolfTurn=s.turnNumber;burn(s,source.ownerId,heroes(victim.ownerId),1,events);
    }
  }else if(target.kind==='HERO'&&target.playerId!==source.ownerId&&source.cardId===emberId(10)){
    burn(s,source.ownerId,target,1,events);
  }
  emberBurnExtra(s,source.ownerId,source.cardId,events,eventStart);
}
export function emberPactPrevents(s:GameState,m:MinionInstance):number{
  const hp=getEffectiveCreatureStats(s,m).health;
  if(m.emberPactThroughTurn!==s.turnNumber||hp>0)return 0;
  delete m.emberPactThroughTurn;
  const prevented=1-hp;m.health+=prevented;
  return prevented;
}
export function emberPactPrice(s:GameState,m:MinionInstance,events:GameEvent[]){
  emberLoseHP(s,m.ownerId,4,events);
}
export function emberAbilityFlame(s:GameState,p:PlayerId,id:string,amount:number){
  const hp=s.players[p].hero.hp;
  return (id===EMBER_QUEEN&&hp<=15)||(id===EMBER_EMPEROR&&hp<=8)?amount-1:amount;
}
export function emberEndCombat(s:GameState,events:GameEvent[]){
  for(const side of ['player','ai'] as const)for(const m of live(s,side).filter(c=>c.emberLastBreath)){
    delete m.emberLastBreath;delete m.emberLastBreathAttack;
    applyDamage(s,side,m.instanceId,emberId(22),ref(m),5,events,{piercing:true});
  }
}
export function resolveEmber(s:GameState,owner:PlayerId,c:CardDefinition,source:string,target:TargetRef|undefined,events:GameEvent[],action:EmberAction,choice=0,departedSlot?:number){
  if(isGbrRedAction(action)){resolveGbrRed(s,owner,c,source,target,events,action,departedSlot);return;}
  const p=s.players[owner],opponent=getOpponentId(owner);
  const own=live(s,owner),their=live(s,opponent),self=findMinionOnBoard(s,source)?.minion;
  const selected=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
  const hit=(t:TargetRef,n:number,piercing=false)=>applyDamage(s,owner,source,c.id,t,n,events,{piercing});
  const b=(t:TargetRef,n=1)=>burn(s,owner,t,n,events);
  switch(action){
    case 'KNIGHT':if(target)b(target);return;
    case 'HARVEST':if(p.hero.hp>2){emberLoseHP(s,owner,2,events);drawCards(s,owner,1,events);}return;
    case 'SALAMANDER':if(target&&self){const n=takeBurn(s,owner,target,4,events);if(n)buffCreature(s,self,n,n,false,undefined,events);}return;
    case 'FORGE_ENTER':return;
    case 'FORGE_TAP':if(selected)buffCreature(s,selected,2,0,true,['ARMOR_PIERCE'],events);return;
    case 'FELGRA':for(const m of randomTargets(s,their,3))b(ref(m));return;
    case 'TITAN':their.forEach(m=>hit(ref(m),2));if(self){hit(ref(self),3,true);self.skipUntapOwnerTurns=1;}return;
    case 'INQUISITOR':if(target&&selected){
      const alive=getEffectiveCreatureStats(s,selected).health>0;
      detonate(s,owner,c,source,target,events);if(alive&&getEffectiveCreatureStats(s,selected).health<=0){
        resolveDeaths(s,events);
        if(!findMinionOnBoard(s,selected.instanceId)){drawCards(s,owner,1,events);flame(s,owner,1,c.id,events);}
      }
    }return;
    case 'SPIRIT':{
      const candidate=random(s,p.graveyard.filter(x=>{const d=findCardDef(x.cardId);return d?.type==='CREATURE'&&red(x.cardId)&&d.rarity!=='LEGENDARY'&&d.cost<=6;}));
      if(candidate){p.graveyard=p.graveyard.filter(x=>x.instanceId!==candidate.instanceId);p.hand.push(candidate);
        events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:owner,count:p.graveyard.length,removedCardIds:[candidate.cardId]});}
      return;
    }
    case 'SPIRIT_DEATH':flame(s,owner,2,c.id,events);return;
    case 'QUEEN_ENTER':their.forEach(m=>b(ref(m)));return;
    case 'QUEEN_TAP':if(target)detonate(s,owner,c,source,target,events);return;
    case 'DRAGON_ENTER':
      night(s,owner,c,source,events);
      for(const m of [...own,...their])if(m.instanceId!==source)hit(ref(m),4);
      emberLoseHP(s,owner,5,events);if(self)self.emberAfterburnAt=s.turnNumber;return;
    case 'EMPEROR_ENTER':
      if(choice<2)emberLoseHP(s,owner,4*(2-choice),events);
      their.forEach(m=>detonate(s,owner,c,source,ref(m),events,4));return;
    case 'EMPEROR_ORDER':
      if(choice===1)own.forEach(m=>buffCreature(s,m,3,1,true,undefined,events));
      if(choice===2)hit(heroes(opponent),4);
      if(choice===3){const slot=chooseFreeBoardSlot(p);if(slot!==undefined&&slot>=0)placeMinionInSlot(s,owner,getCardDef(emberId(1)),allocInstanceId(s),slot,{isToken:true},events);}
      return;
    case 'EMPEROR_DEATH':hit(heroes(owner),4);hit(heroes(opponent),4);return;
    case 'STORM':their.forEach(m=>b(ref(m)));return;
    case 'BLOOD':if(p.hero.hp>4){emberLoseHP(s,owner,4,events);drawCards(s,owner,2,events);flame(s,owner,1,c.id,events);}return;
    case 'RITUAL':if(target){hit(target,Math.min(choice,10));flame(s,owner,2,c.id,events);}return;
    case 'CATACLYSM':for(const t of [...pool(s,owner),...pool(s,opponent)])detonate(s,owner,c,source,t,events);return;
    case 'METEORS':for(let i=0;i<7;i++){const m=random(s,live(s,opponent))??random(s,live(s,owner));if(m){hit(ref(m),3);resolveDeaths(s,events);}else hit(heroes(owner),1);}return;
    case 'ECLIPSE':
      night(s,owner,c,source,events);both(s).forEach(t=>hit(t,9));
      for(const side of [owner,opponent]){
        const f=s.players[side].field;if(!f)continue;
        leaveFrostAcademy(s,side,f,events);
        const d=getCardDef(f.cardId);s.players[side].field=null;if(f.cardId===MIDAS_CASTLE_ID)s.players[side].midasCastleDestroyed=true;
        emberFieldLeaves(s,side,f,events);
        addCardToGraveyard(s,side,{cardId:f.cardId,instanceId:f.instanceId},events,d.collectible);
      }
      b(heroes(owner),2);b(heroes(opponent),2);emberLoseHP(s,owner,5,events);return;
    case 'RUPTURE':if(selected&&target){
      const amount=consumeArmor(selected,4);
      if(amount>0)events.push({id:allocEventId(s),type:'ARMOR_REMOVED',sourcePlayerId:owner,target,amount,newArmor:selected.armor});
      hit(target,4);
    }return;
    case 'LAST_BREATH':if(selected){selected.emberLastBreath=true;selected.emberLastBreathAttack=p.hero.hp<=8?5:3;}return;
    case 'PACT':if(selected&&target){
      for(const status of ['wet','freeze'] as const){
        const n=selected.statuses[status]+Number(status==='freeze'&&!!selected.statuses.innateFreeze);
        selected.statuses[status]=0;
        if(status==='wet')delete selected.statuses.wetTurns;
        else{delete selected.statuses.innateFreeze;delete selected.statuses.freezeHasTriggered;}
        if(n)events.push({id:allocEventId(s),type:'STATUS_REMOVED',sourcePlayerId:owner,target,status,amount:n,totalStacks:0});
      }
      selected.emberPactThroughTurn=s.turnNumber;
    }return;
    case 'CAPITAL_ENTER':flame(s,owner,2,c.id,events);return;
    case 'CAPITAL_TAP':for(const m of randomTargets(s,their,2))b(ref(m));return;
    case 'CAPITAL_DEATH':emberLoseHP(s,owner,3,events);return;
    case 'SUNFORGE_ENTER':p.maxManaPool.RED=Math.min(MAX_MANA_PER_COLOR,p.maxManaPool.RED+2);emitManaUpdated(s,owner,events);return;
    case 'SUNFORGE_TAP':if(selected){p.emberForgedIds=[...(p.emberForgedIds??[]),selected.instanceId];buffCreature(s,selected,4,3,false,undefined,events);buffCreature(s,selected,0,0,true,['FLYING','TRAMPLE'],events);emberLoseHP(s,owner,3,events);}return;
    case 'SUNFORGE_DEATH':burn(s,owner,heroes(owner),2,events);return;
  }
}
function randomTargets(s:GameState,targets:MinionInstance[],n:number){
 const res=shuffleWithRng(targets,s.rngState);s.rngState=res.nextState;return res.items.slice(0,n);
}
