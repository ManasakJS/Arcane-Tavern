import {allocEventId,emitClockUpdated,emitManaUpdated,healTarget, syncActiveClockPlayer} from './effects';
import {spendGrayCardTime} from './grayCore';
import type {GameEvent} from './events';
import { MATCH_CLOCK_MS, MAX_MANA_PER_COLOR, TURN_GUIDELINE_MS, type GameState, type PlayerId } from './types';
import {getOpponentId} from './validation';

type Option = {id:string;th:string;en:string};
export const GRAY_RESET='dec12-gray-029', GRAY_VESPER='dec12-gray-030', GRAY_TREATY='dec12-gray-032';
const modes:Record<string,readonly Option[]>={
  [GRAY_RESET]:[
    {id:'gray-life',th:'สละเวลาแข่งขันครึ่งหนึ่ง เพื่อรีเซ็ต HP เป็น 40',en:'Give up half your match time to reset your HP to 40'},
    {id:'gray-time',th:'สละ HP ครึ่งหนึ่ง เพื่อรีเซ็ตเวลาเป็น 15 นาที',en:'Give up half your HP to reset your time to 15 minutes'},
  ],
  [GRAY_VESPER]:[
    {id:'gray-300',th:'เพิ่มเวลาแข่งขัน 5 นาที',en:'Gain 5 minutes of match time'},
    {id:'gray-12',th:'เพิ่ม Max Mana เทา +12',en:'Gain +12 maximum Gray mana'},
    {id:'gray-balanced',th:'เพิ่มเวลา 2 นาที 30 วินาที และ Max Mana เทา +6',en:'Gain 2 min 30 sec and +6 maximum Gray mana'},
  ],
  [GRAY_TREATY]:[
    {id:'gray-treaty-self-clock',th:'คุณฟื้น 12 HP ผู้ร่ายได้เวลาเพิ่ม 5 นาที',en:'You heal 12 HP; the caster gains 5 minutes'},
    {id:'gray-treaty-enemy-clock',th:'คุณได้เวลาเพิ่ม 5 นาที ผู้ร่ายฟื้น 24 HP',en:'You gain 5 minutes; the caster heals 24 HP'},
  ],
};
export function grayModeOptions(id?:string):readonly Option[]{return modes[id??'']??[];}
export function offerGrayModeChoice(draft:GameState,caster:PlayerId,id:string,source:string,events:GameEvent[]){
  const options=grayModeOptions(id);
  if(!options.length || draft.pendingBoardKeepChoice || draft.pendingDrawHandChoice) return;
  const other=id===GRAY_TREATY;
  draft.pendingBoardKeepChoice={
    casterId:caster,playerId:other?getOpponentId(caster):caster,sourceInstanceId:source,casterCardId:id,
    limit:1,outcome:'GRAY_MODE_CHOICE',casterMustMaximize:true,opponentMustMaximize:true,
    eligibleInstanceIds:options.map(o=>o.id),
  };
  if(other)draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
  syncActiveClockPlayer(draft);
  emitClockUpdated(draft,events);
}
export function applyGrayModeChoice(draft:GameState,caster:PlayerId,id:string|undefined, mode:string,events:GameEvent[]){
  if(!id||!grayModeOptions(id).some(o=>o.id===mode))return;
  const self=draft.players[caster],opponent=getOpponentId(caster);
  const addTime=(side:PlayerId,ms:number)=>{draft.clock.remainingMs[side]+=ms;};
  const addMana=(amount:number)=>{
    self.maxManaPool.GRAY=Math.min(MAX_MANA_PER_COLOR,self.maxManaPool.GRAY+amount);
    emitManaUpdated(draft,caster,events);
  };
  if(mode==='gray-life'){
    spendGrayCardTime(draft,caster,Math.floor(draft.clock.remainingMs[caster]/2000)*1000,events);
    self.hero.maxHp=Math.max(40,self.hero.maxHp);self.hero.hp=40;
  }else if(mode==='gray-time'){
    self.hero.hp-=Math.floor(self.hero.hp/2);
    draft.clock.remainingMs[caster]=MATCH_CLOCK_MS;
  }else if(mode==='gray-300'){
    addTime(caster,300_000);
  }else if(mode==='gray-12'){
    addMana(12);
  }else if(mode==='gray-balanced'){
    addTime(caster,150_000);addMana(6);
  }else if(mode==='gray-treaty-self-clock'){
    healTarget(draft,caster,id,{kind:'HERO',playerId:opponent},12,events);
    addTime(caster,300_000);
  }else if(mode==='gray-treaty-enemy-clock'){
    addTime(opponent,300_000);
    healTarget(draft,caster,id,{kind:'HERO',playerId:caster},24,events);
  }
  if(id===GRAY_RESET&&(mode==='gray-life'||mode==='gray-time')){
    events.push({type:'COSMIC_CLOCK_RESET_RESOLVED',id:allocEventId(draft),playerId:caster,mode,
      hp:self.hero.hp,maxHp:self.hero.maxHp,clockMs:draft.clock.remainingMs[caster]});
  }
  emitClockUpdated(draft,events);
}
export function pickGrayMode(state:GameState,id:string|undefined,caster:PlayerId,chooser:PlayerId):string|undefined{
  const options=grayModeOptions(id);
  const c=state.players[caster], p=state.players[chooser];
  const pTime=state.clock.remainingMs[chooser], cTime=state.clock.remainingMs[caster];
  const actualHeal=(hp:number,max:number,amount:number)=>Math.max(0,Math.min(max-hp,amount));
  const timeWeight=(ms:number)=>ms<130_000?3.6:ms<350_000?1.25:.27;
  const healthWeight=(hp:number)=>hp<12?2.3:hp<21?1.5:1;
  const costOfClock=timeWeight(cTime);
  const modeScore=(mode:string):number=>{
    switch(mode){
      case 'gray-life':return (40-c.hero.hp)*healthWeight(c.hero.hp)-Math.floor(cTime/2000)*.11*costOfClock;
      case 'gray-time':return (MATCH_CLOCK_MS-cTime)/1000*.11*costOfClock-Math.floor(c.hero.hp/2)*healthWeight(c.hero.hp);
      case 'gray-300':return 30*costOfClock;
      case 'gray-12':return Math.min(12,40-c.maxManaPool.GRAY)*2.5;
      case 'gray-balanced':return 15*costOfClock+Math.min(6,40-c.maxManaPool.GRAY)*2.5;
      case 'gray-treaty-self-clock':return actualHeal(p.hero.hp,p.hero.maxHp,12)*healthWeight(p.hero.hp)-30*costOfClock;
      case 'gray-treaty-enemy-clock':return 30*timeWeight(pTime)-actualHeal(c.hero.hp,c.hero.maxHp,24)*healthWeight(c.hero.hp);
      default:return 0;
    }
  };
  return options.reduce<Option|undefined>((best, candidate)=>!best||modeScore(candidate.id)>modeScore(best.id)?candidate:best,undefined)?.id;
}
