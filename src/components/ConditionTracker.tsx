import {TOFU_POT_ID,TOFU_KITCHEN_ID,tofuPoints,tofuCardId} from '@/engine/tofuCampaignRules';
import {useState} from 'react';
import {MIDAS_CASTLE_ID,MIDAS_MINE_ID,midasRebelEffects} from '@/engine/midasCampaignRules';
import {findCardDef} from '@/engine/cardRegistry';
import type {CardDefinition,CardEffect,CoreWhitePact,GameState,PlayerId} from '@/engine/types';
import {useLocale} from '@/i18n/Locale';
import {FROSTWATER_ID,frostwaterRemaining} from '@/vfx/vfxStateQueries';
import {HEDGEHOG_HAVEN} from '@/engine/greenV2';
import {grayV2TimelineLabels} from '@/engine/grayV2Timeline';
import {grayV2OutsideCountForSource} from '@/engine/grayV2';
import {grayV2TimelinePowerPresentation} from './grayV2TimelinePresentation';
import './ConditionTracker.css';

type Side=PlayerId|'both';
type Label=readonly [string,string];
type Tracker={key:string;cardId:string;side:Side;condition:Label;remaining:number;clock:Side;progress?:number;goal?:number;unit?:'HP'|'ATK'|'turn'|'wave'|'power'|'second'|'resource';targetId?:string;failed?:number};
const other=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';
const sourceEffect=(e:CardEffect)=>e.type==='WHITE_COVENANT'||e.type==='WHITE_CORE_PACT'||e.type==='WHITE_CORE_OATH'||e.type==='WHITE_CORE_ATTACK_SENTENCE'||(e.type==='WHITE_CORE_MODE'&&e.mode==='VIRTUE')||(e.type==='WHITE_CORE_SUPPORT'&&e.mode==='PRIEST_TRIAL');
/** Card catalog audit: sources that create a persisted White trial, not one-shot choices or Oath payoffs. */
export function isTrackedConditionCard(card:CardDefinition):boolean {
 return !card.retired&&Boolean(card.whiteCoreOath||[...card.effects,...(card.activatedAbility?.effects??[]),...(card.secondaryActivatedAbility?.effects??[]),...(card.ownerTurnStartEffects??[]),...(card.multiCreatureTargets?.effects??[])].some(sourceEffect));
}
const conditions:Record<CoreWhitePact['kind'],Label>={
 LIGHT:['Sin · ห้ามใช้แสง','Sin · No Light spend'],
 HEAL_ENEMY:['Virtue · ฟื้น HP คู่แข่ง','Virtue · Heal opponent'],
 MANA:['Sin · ห้ามมานาขาวหมด','Sin · Keep White mana'],
 BUFF_ENEMY:['Virtue · ละเว้นเป้าหมาย 3 เทิร์น','Virtue · Spare target for 3 turns'],
 PEACEFUL_NEXT:['Virtue · งดโจมตีเทิร์นถัดไป','Virtue · No attacks next turn'],
 PEACE_WARD:['Sin · งดโจมตี','Sin · No attacks'],
 NO_COMBAT:['Sin · งดโจมตีและบล็อก','Sin · No attack or block'],
 WATCH_HIGH:['Sin · ATK สูงสุด ห้ามโจมตีหรือ Tap ใช้สกิล','Sin · Highest ATK: no attack or ability Tap'],
 NO_EXTRA_DRAW:['Sin · งดจั่วเพิ่มในเทิร์นถัดไป','Sin · No extra draws next turn'],
 CHURCH_OATH:['Oath · ATK สูงสุดงดโจมตี','Oath · Highest ATK must not attack'],
 NO_ENEMY_HERO_HP:['Virtue · ไม่ทำดาเมจถึง HP ฮีโร่คู่แข่ง','Virtue · No opposing hero HP damage'],
 VIRTUE_HEAL:['Virtue ① · ฟื้น HP คู่แข่ง','Virtue ① · Heal opponent'],
 VIRTUE_DRAW:['Virtue ② · งดจั่วเพิ่ม','Virtue ② · No extra draws'],
 VIRTUE_DAMAGE:['Virtue ③ · ไม่ทำดาเมจถึง HP ฮีโร่คู่แข่ง','Virtue ③ · No opposing hero HP damage'],
};
function remainingTurns(state:GameState,through:number,side:Side):number {
 const diff=through-state.turnNumber;
 if(diff<0)return 0;
 if(side==='both')return diff+1;
 return Math.max(0,Math.floor((diff-(state.activePlayer===side?0:1))/2)+1);
}
function pactTracker(state:GameState,side:PlayerId,p:CoreWhitePact,index:number):Tracker{
 const clock:Side=p.kind==='VIRTUE_HEAL'?other(side):p.kind==='NO_ENEMY_HERO_HP'||p.kind==='NO_COMBAT'?'both':side;
 let remaining=remainingTurns(state,p.throughTurn,clock);
 const single=['PEACEFUL_NEXT','PEACE_WARD','WATCH_HIGH','NO_EXTRA_DRAW','CHURCH_OATH'].includes(p.kind);
 if(single)remaining=Math.min(1,remaining);
 if(p.kind==='NO_COMBAT')remaining=Math.max(0,p.throughTurn-state.turnNumber); // resolves at the following owner start
 const goal=p.kind==='VIRTUE_HEAL'?12:p.kind==='HEAL_ENEMY'?3:undefined;
 const duration=p.kind==='BUFF_ENEMY'?3:p.kind==='LIGHT'||p.kind==='VIRTUE_DRAW'||p.kind==='VIRTUE_DAMAGE'?2:p.kind==='MANA'?3:p.kind==='NO_ENEMY_HERO_HP'||p.kind==='NO_COMBAT'?2:1;
 return {key:side+'-'+p.sourceId+'-'+p.kind+'-'+index,cardId:p.cardId,side,clock,condition:conditions[p.kind],remaining,
  ...(goal!==undefined?{goal,progress:Math.min(goal,p.progress),unit:p.kind==='BUFF_ENEMY'?'ATK':'HP'}:{goal:duration,progress:Math.max(0,duration-remaining),unit:'turn'}),
  targetId:p.targetId,failed:p.violatedIds?.length};
}
/** All rows are derived from public authoritative state; no local countdown or hidden information. */
export function getConditionTrackers(state:GameState):Tracker[]{
 if(state.phase!=='PLAYING')return [];
 const rows:Tracker[]=[];
 for(const r of frostwaterRemaining(state))rows.push({key:'frostwater-'+r.side+'-'+r.source,cardId:FROSTWATER_ID,side:'both',condition:['พายุดาบ 14 ครั้งต่อระลอก','14 swords per wave'],remaining:r.remaining,clock:'both',goal:4,progress:4-r.remaining,unit:'wave'});
 for(const [index,p] of (state.whiteCovenants??[]).entries()){
  const remaining=remainingTurns(state,p.throughTurn,'both');
  if(remaining>0)rows.push({key:'covenant-'+p.caster+'-'+index,cardId:p.cardId,side:'both',condition:['Sin · ห้ามทำดาเมจอีกฝ่าย','Sin · Neither side may damage the other'],remaining,clock:'both',goal:3,progress:Math.max(0,3-remaining),unit:'turn'});
 }
 for(const side of ['player','ai'] as const){
  const player=state.players[side];
  if(player.altars?.some(a=>a?.cardId===TOFU_POT_ID)){
   const n=tofuPoints(player);rows.push({key:'tofu-points-'+side,cardId:TOFU_POT_ID,side,clock:side,condition:['แต้มเต้าหู้พักผ่อน','Resting tofu points'],remaining:120-n,goal:120,progress:n,unit:'resource'});
  }
  if(player.tofuCookDueTurn!==undefined){const n=Math.max(0,player.tofuCookDueTurn-state.turnNumber);rows.push({key:'tofu-cook-'+side,cardId:TOFU_KITCHEN_ID,side,clock:'both',condition:['กำลัง Cook','Cooking in progress'],remaining:n,unit:'turn'});}
  for(const a of player.altars??[])if(a&&[60,85].some(row=>a.cardId===tofuCardId(row))){const n=a.remaining??0;rows.push({key:'tofu-altar-'+a.instanceId,cardId:a.cardId,side,clock:side,condition:['รับวัตถุดิบหรือเต้าหู้','Kitchen rewards'],remaining:n,goal:3,progress:3-n,unit:'turn'});}
  if(player.altars?.some(a=>a?.cardId===MIDAS_MINE_ID)){
   const rebel=player.midasRebel??0,f=midasRebelEffects(rebel);
   rows.push({key:'midas-rebel-'+side,cardId:MIDAS_MINE_ID,side,clock:side,condition:[`Rebel · หนี ${f.escapePercent}% · ATK -${f.attackPenalty}`,`Rebel · Escape ${f.escapePercent}% · ATK -${f.attackPenalty}`],remaining:30-rebel,progress:rebel,goal:30,unit:'resource'});
  }
  if(player.field?.cardId===MIDAS_CASTLE_ID){
   const gold=player.midasMoltenGold??0,burn=player.midasCastleBurn??0;
   rows.push({key:'midas-molten-'+side,cardId:MIDAS_CASTLE_ID,side,clock:side,condition:['ทองหลอม','Molten gold'],remaining:100-gold,progress:gold,goal:100,unit:'resource'});
   rows.push({key:'midas-burn-'+side,cardId:MIDAS_CASTLE_ID,side,clock:side,condition:['ไฟสะสม · ปราสาทพังที่ 12','Burn · Castle destroyed at 12'],remaining:12-burn,progress:burn,goal:12,unit:'resource'});
  }
  if(player.field?.cardId==='midas-campaign-028'){
   const points=player.midasInnerMinePoints??0;
   rows.push({key:'midas-inner-mine-'+side,cardId:'midas-campaign-028',side,clock:side,condition:['แต้มทองคงเหลือ','Gold points remaining'],remaining:points,progress:points,goal:50,unit:'resource'});
  }
  for(const altar of player.altars??[])if(altar?.cardId==='ccr-blue-141')rows.push({key:'grade-f-'+altar.instanceId,cardId:altar.cardId,side,clock:side,condition:['ต้นเทิร์นเรา ลดมานาฟ้าสูงสุด 2','Lose 2 max Blue mana at owner start'],remaining:altar.remaining??0,goal:4,progress:4-(altar.remaining??0),unit:'turn'});
  for(const altar of player.altars??[]){
   if(altar?.cardId==='ccr-green-074'){const n=altar.harvestGreenDeathRemainder??0;rows.push({key:'harvest-'+altar.instanceId,cardId:altar.cardId,side,clock:side,condition:['ครีเชอร์เขียวฝ่ายเราตาย','Allied Green creature deaths'],remaining:3-n,goal:3,progress:n,unit:'resource'});}
   if(altar?.cardId==='ccr-yellow-035'){const n=altar.remaining??0;rows.push({key:'supply-'+altar.instanceId,cardId:altar.cardId,side,clock:side,condition:['รับทรัพยากรเหลือง','Gain Yellow resources'],remaining:n,goal:3,progress:3-n,unit:'turn'});}
  }
  if(player.field?.cardId==='emerald_canopy_field'){const n=player.field.canopyInfection??0;rows.push({key:'canopy-'+side,cardId:player.field.cardId,side,clock:side,condition:['Infection · '+(2+Math.min(3,Math.floor(n/7)))+' ครั้ง/เทิร์น','Infection · '+(2+Math.min(3,Math.floor(n/7)))+' uses/turn'],remaining:21-n,goal:21,progress:n,unit:'resource'});}
  if(player.field?.cardId==='black-v2-125'){const n=Math.min(18,player.field.necropolisDeaths??0);rows.push({key:'necropolis-'+side,cardId:player.field.cardId,side,clock:side,condition:['ครีเชอร์ฝ่ายเราตาย','Allied creature deaths'],remaining:18-n,goal:18,progress:n,unit:'resource'});}
  // Private eggs are visible only to their own player; opponent deck/hand is never inspected.
  const myrEggs=side==='player'?[...player.hand,...player.deck].filter(c=>c.cardId==='million-year-token-dino-egg'&&c.myrEgg).sort((a,b)=>a.myrEgg!.remainingTurns-b.myrEgg!.remainingTurns):[];
  for(const egg of myrEggs){
    const info=egg.myrEgg!;const inHand=player.hand.some(c=>c.instanceId===egg.instanceId);
    rows.push({key:'myr-private-egg-'+egg.instanceId,cardId:egg.cardId,side,clock:'both',condition:inHand?['กำลังฟักบนมือ','Hatching in hand']:['กำลังฟักในเด็ค','Hatching in deck'],remaining:info.remainingTurns,goal:info.initialTurns,progress:info.initialTurns-info.remainingTurns,unit:'turn'});
  }
  if(player.myrAmber){
    const time=Math.floor(player.myrAmber.time/1000),green=player.myrAmber.green;
    rows.push({key:"myr-amber-level-"+side,cardId:"million-year-004",side,clock:side,condition:["อำพัน · ขั้นคงเหลือ","Amber · Level remaining"],remaining:player.myrAmber.level,progress:15-player.myrAmber.level,goal:15,unit:"resource"});
    rows.push({key:'myr-amber-time-'+side,cardId:'million-year-004',side,clock:side,condition:['อำพัน · เวลาที่เสียไป','Amber · Time spent'],remaining:80-time,progress:time,goal:80,unit:'second'});
    rows.push({key:'myr-amber-green-'+side,cardId:'million-year-004',side,clock:side,condition:['อำพัน · ทรัพยากรเขียวที่ใช้','Amber · Green resources spent'],remaining:15-green,progress:green,goal:15,unit:'resource'});
  }
  const jobDisplay={
    dig:[16,10,'คุ้ยไข่','Excavation'],eggs:[18,2,'เตรียมไข่ 2 ใบ','Prepare 2 eggs'],pack:[31,3,'หัวหน้าฝูงมาช่องกลาง','Raptor leader to center'],tracks:[48,2,'รับอำพันและสัญญาณ','Receive Amber and Signal'],jaw:[10,6,'กรามฉีกกระชาก +12/+0','Jaw +12/+0'],power:[39,1,'พละกำลัง +1/+1','Power +1/+1'],hunt:[40,1,'แรปเตอร์ล่าเป็นฝูง','Raptor pack hunt'],tail:[38,1,'ฟาดหาง 3 ดาเมจ','Tail 3 damage'],slam:[32,2,'สะบัดหางตามช่องที่เลือก','Slam selected slots']
  } as const;
  for(const [i,job] of (player.myrJobs??[]).entries()){
    const [n,goal,th,en]=jobDisplay[job.kind];
    rows.push({key:'myr-job-'+side+'-'+i,cardId:'million-year-'+String(n).padStart(3,'0'),side,clock:side,condition:[th,en],remaining:job.left,goal,progress:Math.max(0,goal-job.left),unit:'turn',targetId:job.target});
  }
  for(const phased of player.phasedOut)if(phased.minion.myrRevivalHp)rows.push({key:'myr-revival-'+phased.minion.instanceId,cardId:phased.minion.cardId,side,clock:side,condition:['กลับสู่สนามด้วย HP 13','Return with 13 HP'],remaining:phased.turnsRemaining,goal:3,progress:3-phased.turnsRemaining,unit:'turn'});
  const timeline=player.grayV2Timeline;
  // Untriggered assignments are private, including in local bot matches.
  if(side==='player'&&timeline&&timeline.powers.length===4&&timeline.fired<4){
   const index=timeline.fired,at=grayV2TimelineLabels[index];
   const info=grayV2TimelinePowerPresentation(timeline.powers[index],index);
   rows.push({key:'gray-sacred-'+side,cardId:'gray-v2-155',side,clock:side,
    condition:[`เวลาเหลือ ${at} · ${info.th}: ${info.detailTh}`,`At ${at} · ${info.en}: ${info.detailEn}`],
    remaining:4-index,goal:4,progress:index,unit:'power'});
  }
  if(player.grayV2AutoTurn===state.turnNumber)rows.push({key:'gray-auto-'+side,cardId:'gray-v2-090',side,clock:side,condition:['AI กำลังเล่นแทน · เทิร์นนี้นับ AFK','AI controls this turn · counts as AFK'],remaining:1});
  if(player.field?.cardId==='gray-v2-090'){const n=player.field.grayV2RestAfks??0;rows.push({key:'gray-rest-'+side,cardId:'gray-v2-090',side,clock:side,condition:['AFK ครบ 2 ครั้งรับ Epic','Every 2 AFKs: receive Epic'],remaining:2-n,goal:2,progress:n,unit:'turn'});}
  for(const [i,job] of (player.grayV2DisturbJobs??[]).entries())rows.push({key:'gray-disturb-'+side+'-'+i,cardId:'gray-v2-123',side,clock:other(side),condition:job.dueTurn===state.turnNumber||job.dueTurn===state.turnNumber+1?['เตรียมเพิ่มค่าร่ายการ์ดใบแรก +2','Next enemy play costs +2']:['รอเทิร์น AFK ของเรา',"Waiting for owner's AFK"],remaining:job.remaining,goal:3,progress:3-job.remaining,unit:'turn'});
  for(const m of [...player.board.filter(x=>x!==null),...player.phasedOut.map(x=>x.minion)])if(m?.cardId==='dec13-time-011'&&m.timeHeirAt!==undefined){const seconds=Math.floor(m.timeHeirAt/1000),at=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');rows.push({key:'gray-heir-'+m.instanceId,cardId:m.cardId,side,clock:side,condition:[`บันทึกเวลา ${at} · ${m.timeHeirArmed?'รอถึงเวลา':'รอเวลาเพิ่ม'}`,`Recorded ${at} · ${m.timeHeirArmed?'crossing armed':'waiting for time gain'}`],remaining:0,targetId:m.instanceId});}
  const outside=player.phasedOut.filter(e=>e.grayV2Outside&&!e.grayV2OutsideSource).length+(player.grayV2OutsideFields??[]).filter(f=>!f.grayV2OutsideSource).length;
  if(outside)rows.push({key:'gray-outside-'+side,cardId:'gray-v2-149',side,clock:'both',condition:[`พักอีก ${outside} ใบ; คืนใบค่าร่ายต่ำสุด`,`${outside} suspended; cheapest returns first`],remaining:outside});
  for(const altar of player.altars??[])if(altar?.cardId==='gray-v2-149'){
    const count=grayV2OutsideCountForSource(state,altar.instanceId);
    if(count)rows.push({key:'gray-outside-'+altar.instanceId,cardId:altar.cardId,side,clock:'both',condition:[`พักอีก ${count} ใบ; คืนใบค่าร่ายต่ำสุด`,`${count} suspended; cheapest returns first`],remaining:count});
  }
  for(const altar of player.altars??[])if(altar?.cardId==='gray-v2-141'&&(altar.remaining??0)>0)
    rows.push({key:'gray-bouquet-'+altar.instanceId,cardId:altar.cardId,side,clock:'both',condition:['การ์ดจากมือกลับภายใน 3 เทิร์นเจ้าของ','Held hand cards return within 3 owner turns'],remaining:altar.remaining??0});
  for(const [i,job] of (player.grayV2BankDamageJobs??[]).entries())rows.push({key:'gray-bank-damage-'+side+'-'+i,cardId:'gray-v2-127',side,clock:side,condition:['ต้นเทิร์นถัดไป: 2 ดาเมจ','Next owner start: 2 damage'],remaining:1,targetId:job.targetId});
  const brideJobs=(player.altars??[]).filter(a=>a?.cardId==='gray-v2-142'&&(a.remaining??0)>0);
  for(const altar of brideJobs)if(altar)rows.push({key:'gray-bride-'+altar.instanceId,cardId:altar.cardId,side,clock:side,condition:['AI เล่นแทน · รับ 6 ครีเชอร์เมื่อครบ','AI takes over · receive 6 creatures on completion'],remaining:altar.remaining??0});
  if(!brideJobs.length&&player.grayV2BrideAfkTurnsRemaining)rows.push({key:'gray-forced-bride-'+side,cardId:'gray-v2-142',side,clock:side,condition:['AI เล่นแทน · รับ 6 ครีเชอร์เมื่อครบ','AI takes over · receive 6 creatures on completion'],remaining:player.grayV2BrideAfkTurnsRemaining});
  for(const [i,job] of (player.grayV2Deliveries??[]).entries()){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   rows.push({key:'gray-delivery-'+side+'-'+i,cardId:job.cardId,side,clock:side,condition:['รอรับการ์ดจากอนาคต','Future card delivery'],remaining});
  }
  for(const [i,job] of (player.grayV2ExileJobs??[]).entries()){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   rows.push({key:'gray-exile-'+side+'-'+i,cardId:'gray-v2-073',side,clock:side,condition:['โจมตีเทิร์นหน้าถูกเนรเทศ','Next-turn attack triggers exile'],remaining,targetId:job.targetId});
  }
  for(const [i,job] of (player.grayV2WheelJobs??[]).entries()){
   rows.push({key:'gray-wheel-'+side+'-'+i,cardId:'gray-v2-081',side,clock:side,condition:['Tap จนต้นเทิร์นถัดไป','Tapped until next owner start'],remaining:1,targetId:job.targetId});
  }
  for(const [i] of (player.grayV2Boxes??[]).entries()){
   rows.push({key:'gray-box-'+side+'-'+i,cardId:'gray-v2-076',side,clock:side,condition:['เล่นการ์ดคู่เพื่อรับคืน หรือสุ่ม 2.5%','Play paired card or roll 2.5% to return'],remaining:0});
  }
  for(const [i,job] of (player.grayV2Luggage??[]).entries()){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   rows.push({key:'gray-luggage-'+side+'-'+i,cardId:'gray-v2-121',side,clock:other(side),condition:['คืนการ์ดที่พักไว้','Return a suspended hand card'],remaining});
  }
  for(const [i,job] of (player.grayV2AfkJobs??[]).entries()){
   const armor=job.kind==='ARMOR';
   rows.push({key:'gray-afk-'+side+'-'+i,cardId:armor?'gray-v2-119':'gray-v2-118',side,clock:side,condition:armor?['AFK · เกราะ 3 ต่อครั้ง','AFK · +3 armor per turn']:['AFK · ครบ 3 ครั้งเตรียม 8 ดาเมจ','AFK · 3 times prepares 8 damage'],remaining:job.remaining,goal:3,progress:3-job.remaining,unit:'turn'});
  }
  for(const [i,job] of (player.grayV2SlotJobs??[]).entries()){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   rows.push({key:'gray-slot-'+side+'-'+i,cardId:job.cardId,side,clock:side,condition:[`ช่อง ${job.slot+1} · +3/+3`,`Slot ${job.slot+1} · +3/+3`],remaining,goal:2,progress:Math.max(0,2-remaining),unit:'turn'});
  }
  for(const [i,job] of (player.grayV2ClockJobs??[]).entries()){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   rows.push({key:'gray-capsule-'+side+'-'+i,cardId:'gray-v2-080',side,clock:side,condition:[`รับเวลา ${job.seconds} วิ`,`Gain ${job.seconds}s`],remaining,goal:2,progress:Math.max(0,2-remaining),unit:'turn'});
  }
  for(const [i,job] of (player.scheduledBlueEffects??[]).entries())if(job.cardId==='gray-v2-118'){
   rows.push({key:'gray-blast-'+side+'-'+i,cardId:job.cardId,side,clock:side,condition:['ต้นเทิร์นถัดไป: 8 ดาเมจ','Next owner start: 8 damage'],remaining:1,goal:3,progress:3,unit:'turn'});
  }
  for(const job of (player.scheduledBlueEffects??[]))if(['million-year-047','million-year-026'].includes(job.cardId)&&job.dueTurn!==undefined){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   rows.push({key:'million-year-resin-'+job.sourceInstanceId,cardId:job.cardId,side,clock:side,condition:job.cardId==='million-year-047'?['เพิ่มอำพัน 6 ใบในสุสาน','Add 6 Amber to graveyard']:['Max Mana เขียวและเทา +2','+2 Green and Gray Max Mana'],remaining,goal:job.cardId==='million-year-047'?2:4,progress:Math.max(0,(job.cardId==='million-year-047'?2:4)-remaining),unit:'turn'});
  }
  for(const [i,job] of (player.scheduledBlueEffects??[]).entries())if(job.cardId==='million-year-024'&&job.dueTurn!==undefined){
   const remaining=Math.max(0,Math.ceil((job.dueTurn-state.turnNumber)/2));
   const damage=job.effects.find(effect=>effect.type==='MILLION_YEAR_TARGET_DAMAGE');
   rows.push({key:'million-year-rex-'+side+'-'+i,cardId:job.cardId,side,clock:side,condition:['8 ดาเมจใส่ครีเชอร์เดิม','8 damage to marked creature'],remaining,goal:2,progress:Math.max(0,2-remaining),unit:'turn',targetId:damage?.type==='MILLION_YEAR_TARGET_DAMAGE'?damage.targetId:undefined});
  }
  if(state.players[side].hedgehogHavenThroughTurn===state.turnNumber)rows.push({key:'hedgehog-haven-'+side,cardId:HEDGEHOG_HAVEN,side,condition:['ศัตรู -1 ATK ต่อ Bleeding; Laceration -6 ATK เพิ่ม','Enemies -1 ATK per Bleeding; Laceration adds -6 ATK'],remaining:1,clock:'both'});
  for(const [index,p] of (state.players[side].coreWhitePacts??[]).entries()){
   if(p.throughTurn>=state.turnNumber)rows.push(pactTracker(state,side,p,index));
  }
  for(const m of state.players[side].board){
   if(!m||m.diveState||m.health<=0)continue;
   if(m.myrEgg)rows.push({key:'myr-board-egg-'+m.instanceId,cardId:m.cardId,side,clock:'both',condition:['ไข่ไดโนเสาร์กำลังฟัก','Dinosaur egg hatching'],remaining:m.myrEgg.remainingTurns,goal:m.myrEgg.initialTurns,progress:m.myrEgg.initialTurns-m.myrEgg.remainingTurns,unit:'turn',targetId:m.instanceId});
   if(m.myrSeal)rows.push({key:'myr-seal-'+m.instanceId,cardId:'million-year-token-amber-prison',side,clock:side,condition:[`ผนึกเหลือ ${m.myrSeal.hp}`,`Prison durability ${m.myrSeal.hp}`],remaining:m.myrSeal.attempts,goal:3,progress:3-m.myrSeal.attempts,unit:'turn',targetId:m.instanceId});
   for(const mark of m.millionYearDevourMarks??[])
    rows.push({key:'million-year-devour-'+mark.sourceId+'-'+m.instanceId,cardId:'million-year-045',side:mark.casterId,clock:mark.casterId,condition:['Tap ค้าง · จบเทิร์น -0/-2, ฮีโร่ฟื้น 2','Held tapped · end turn -0/-2, heal hero 2'],remaining:0,targetId:m.instanceId});
   if(m.cardId==='million-year-token-raptor-egg'&&m.millionYearRaptorEggTurns!==undefined)
    rows.push({key:'million-year-raptor-egg-'+m.instanceId,cardId:m.cardId,side,clock:side,condition:['ฟักเป็นลูกแรปเตอร์','Hatch into Raptor Hatchling'],remaining:m.millionYearRaptorEggTurns,goal:2,progress:2-m.millionYearRaptorEggTurns,unit:'turn',targetId:m.instanceId});
   if(m.coreWhiteOath)rows.push({key:'oath-'+m.instanceId,cardId:m.coreWhiteOath.kind==='ARMY'?'core-white-v2-126':m.cardId,side,condition:['Oath · ตัวนี้ห้ามโจมตี','Oath · This creature must not attack'],remaining:m.coreWhiteOath.remaining,clock:side,goal:['FLAG','SPEAR','ARMY'].includes(m.coreWhiteOath.kind)?2:3,progress:(['FLAG','SPEAR','ARMY'].includes(m.coreWhiteOath.kind)?2:3)-m.coreWhiteOath.remaining,unit:'turn',targetId:m.instanceId});
   if(m.coreWhiteNoAttackThroughTurn!==undefined&&m.coreWhiteNoAttackThroughTurn>=state.turnNumber)
    rows.push({key:'sentence-'+m.instanceId,cardId:'core-white-v2-046',side,condition:['Sin · ตัวนี้ห้ามโจมตี','Sin · This creature must not attack'],remaining:1,clock:side,goal:1,progress:0,unit:'turn',targetId:m.instanceId});
   if(m.coreWhitePriestDueTurn!==undefined){
    const remaining=remainingTurns(state,m.coreWhitePriestDueTurn,side)-(state.activePlayer===side?1:0);
    if(remaining>0)rows.push({key:'trial-'+m.instanceId,cardId:'core-white-v2-083',side,condition:['Trial · นักบวชต้องรอดถึงต้นเทิร์น','Trial · Priest must survive to turn start'],remaining,clock:side,goal:2,progress:Math.max(0,2-remaining),unit:'turn',targetId:m.instanceId});
   }
  }
 }
 return rows;
}
export function ConditionTracker({state,rail=false}:{state:GameState;rail?:boolean}){
 const [open,setOpen]=useState(true);
 const {t,locale}=useLocale();
 const rows=getConditionTrackers(state);
 const report=state.players.player.tofuCookReport;
 if(!rows.length&&!report)return null;
 const sideName=(side:Side)=>side==='both'?t('ทั้งสองฝ่าย','Both sides'):side==='player'?t('เรา','You'):t('คู่แข่ง','Opponent');
 const cardName=(id:string)=>{const d=findCardDef(id);return d?(locale==='en'?d.nameEn||d.name:d.name):id;};
 const targetName=(id:string)=>{for(const s of ['player','ai'] as const){const m=state.players[s].board.find(m=>m?.instanceId===id);if(m)return cardName(m.cardId);}return undefined;};
 return <section className={`condition-tracker${rail?' condition-tracker--rail':''}`} aria-label={t('ความคืบหน้าเงื่อนไขการ์ด','Card condition progress')} onClick={e=>e.stopPropagation()}>
  <button type="button" className="condition-tracker-title" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{t('เงื่อนไข','Trials')} <b>{rows.length}</b><small>{open?t('ย่อ ▲','Collapse ▲'):t('ขยาย ▼','Expand ▼')}</small></button>
  <div hidden={!open} className="condition-tracker-scroll" tabIndex={0} aria-label={t('รายการเงื่อนไขที่กำลังทำงาน','Active conditions')}>
   {report&&<article className="condition-tracker-card" data-side="player">
     <div className="condition-tracker-name"><b>{t('เรา','You')}</b><span>{t('ผล Cook ล่าสุด','Latest Cook result')}</span></div>
     <div className="condition-tracker-condition">{report.peculiar?t('เมนูพิสดาร','Bizarre dish'):t('ปรุงสำเร็จ','Cooking completed')} · {t('ของมั่ว','Junk')} {report.junk}/{report.all} ({Math.round(100*report.junk/Math.max(1,report.all))}%)</div>
     <div className="condition-tracker-condition">A {report.min} · B {report.max} · {t('เมนู','Menus')} {report.menus.length}</div>
     <div className="condition-tracker-condition">{report.menus.map(cardName).join(' • ')}</div>
     {!!report.rewards.length&&<div className="condition-tracker-condition">{t('โบนัส','Bonus')}: {report.rewards.map(cardName).join(' • ')}</div>}
     {!report.peculiar&&<details><summary>{t('คะแนนและโอกาสสูตรทั้งหมด','Recipe scores and probabilities')}</summary>{report.scores.map(r=><div key={r.row} className="text-[10px]">{r.row===169?t('เมนูอื่น','Other menus'):cardName(tofuCardId(r.row))}: {r.score} ({report.total?((r.score/report.total)*100).toFixed(1):'0'}%)</div>)}</details>}
    </article>}
   {rows.map(r=>{
    const name=cardName(r.cardId),label=t(...r.condition),target=r.targetId&&targetName(r.targetId);
    const progress=r.goal!==undefined&&r.progress!==undefined?`${r.progress}/${r.goal} ${r.unit==='turn'?t('เทิร์น','turns'):r.unit==='wave'?t('ระลอก','waves'):r.unit==='power'?t('พลัง','powers'):r.unit}`:null;
    const deadline=r.unit==='second'?t('เหลือ '+r.remaining+' วิ',r.remaining+'s left'):r.unit==='resource'?t('เหลือ '+r.remaining+' ทรัพยากร',r.remaining+' resources left'):r.unit==='power'?t('เหลือ '+r.remaining+' พลัง',r.remaining+' powers left'):t('เหลือ','Left')+' '+r.remaining+' '+(r.clock==='both'?t('เทิร์นรวม','total turns'):t('เทิร์น','turns')+' · '+sideName(r.clock));
    const failed=r.failed?t('ผิดเงื่อนไข '+r.failed+' ตัว',r.failed+' violations'):null;
    return <article key={r.key} className="condition-tracker-card" data-side={r.side} data-violated={!!failed} aria-label={[sideName(r.side),name,label,progress,deadline,target,failed].filter(Boolean).join(' · ')} title={[name,label,target,progress,deadline,failed].filter(Boolean).join(' · ')}>
     <div className="condition-tracker-name"><b>{sideName(r.side)}</b><span>{name}</span></div>
     <div className="condition-tracker-condition">{label}{target&&target!==name?' · '+target:''}</div>
     <div className="condition-tracker-progress"><strong>{progress}</strong><span>{failed??deadline}</span></div>
     {r.goal!==undefined&&r.progress!==undefined&&<progress aria-label={label} max={r.goal} value={r.progress}/>}
    </article>;
   })}
  </div>
 </section>;
}
