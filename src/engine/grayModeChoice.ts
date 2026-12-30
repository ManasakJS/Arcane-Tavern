import { midasModeOptions, resolveMidasCampaignMode } from './midasCampaign';
import {GRAY_V2_HOURGLASS, pickGrayV2HourglassMode, resolveGrayV2Hourglass, resolveGrayV2Treaty, snapshotGrayV2Hourglass} from './grayV2Contracts';
import {settleGrayV2PhaseChoice,settleGrayV2Mode} from './grayV2';
import {TIME_GACHA,GACHA_STOP,GACHA_PAY,settleGrayV2Gacha} from './grayV2Future';
import {GBR_XINGLING} from './gbrBlueIds';
import {availableXinglingModes,resolveXingling} from './gbrBlue';
import {findMinionOnBoard} from './effects';
import {getGbrRedModeOptions,applyGbrRedModeChoice} from './redGbr';
import {recordManorBloodLoss} from './manorBloodContract';
import {HEROIC_MONUMENT,MONUMENT_OPTIONS,allowedMonumentOptions,monumentDiscountCards,isMonoYellow,weightedYellow} from './batchTwenty';
import {nextInt} from './rng';
import {getRandomCollectibleCards,getCardDef} from './cardRegistry';
import {getBoardMinions} from './positioning';
import {gainArmor,buffCreature,resolveEffects} from './effects';
import {castMasterKnives} from './batchSeventeen';
import {FROST_ICE_KNIFE} from './frostWave';
import {drawCards} from './effects';
import {settleOceanDive} from './sporeCycle';
import {resolveMidasGreed, settleMidasCargo} from './midas';
import {allocInstanceId,allocEventId,emitClockUpdated,emitManaUpdated,healTarget, syncActiveClockPlayer} from './effects';
import {spendGrayCardTime} from './grayCore';
import type {GameEvent} from './events';
import { MATCH_CLOCK_MS, MAX_MANA_PER_COLOR, TURN_GUIDELINE_MS, type GameState, type PlayerId, type PendingBoardKeepChoice } from './types';
import {getOpponentId} from './validation';

import {EDEN_LETTER} from './whiteEden';

import {settleBlackV2Deal} from './batchTwentyTwo';
import {emberQueenPay} from './redEmber';

type Option = {id:string;th:string;en:string};
export const GRAY_RESET='dec12-gray-029', GRAY_VESPER='dec12-gray-030', GRAY_TREATY='dec12-gray-032';
const modes:Record<string,readonly Option[]>={
  [TIME_GACHA]:[{id:GACHA_STOP,th:'หยุด · สุ่มเรียก Rare',en:'Stop · summon a random Rare'},{id:GACHA_PAY,th:'จ่าย 10 วิ · เพิ่มโอกาส 10% แล้วสุ่ม',en:'Pay 10s · raise chance 10% and roll'}],
  'gray-v2-127':[{id:'gray-bank-draw',th:'ถอน 20 วิ จั่ว 1 ใบ',en:'Withdraw 20s, draw 1'},{id:'gray-bank-damage',th:'ถอน 20 วิ เลือกศัตรูรับ 2 ดาเมจเทิร์นถัดไป',en:'Withdraw 20s, choose enemy for 2 damage next turn'}],
  'gray-v2-125':[6,12,18,24,30].map((n,i)=>({id:'gray-mall-'+n,th:[`6 แต้ม: จั่วสุ่ม 1 ใบ`,`12 แต้ม: ดาเมจสุ่ม 6 ครั้ง`,`18 แต้ม: บัฟสุ่ม 6 ครั้ง`,`24 แต้ม: รับการ์ด 3 ระดับ`,`30 แต้ม: ลุ้นรถไฟ 5%`][i],en:[`6: Draw one random card`,`12: Six random damage hits`,`18: Six random buffs`,`24: Generate three rarities`,`30: 5% Time Train`][i]})),
  'gray-v2-081':[{id:'gray-wheel-keep',th:'ยืนยันเป้าหมาย',en:'Keep target'},{id:'gray-wheel-reroll',th:'จ่าย 20 วิ สุ่มใหม่',en:'Pay 20s to reroll'}],
  'gray-v2-087':[['GRAY','เทา'],['WHITE','ขาว'],['BLUE','ฟ้า'],['BLACK','ดำ'],['RED','แดง'],['GREEN','เขียว'],['YELLOW','เหลือง']].map(([c,th])=>({id:'gray-order-'+c,th,en:c})),
  'dec12-gray-026':[1,2,3,4,5,6].map(n=>({id:'gray-v2-phase-'+n,th:'เฟสออก '+n+' เทิร์นเรา',en:'Phase out '+n+' owner turns'})),
  'gray-v2-018':[1,2,3].map(n=>({id:'gray-v2-phase-'+n,th:'เฟสออก '+n+' เทิร์นเรา',en:'Phase out '+n+' owner turns'})),
  'gray-v2-019':[1,2,3].map(n=>({id:'gray-v2-phase-'+n,th:'เฟสออก '+n+' เทิร์นเรา',en:'Phase out '+n+' owner turns'})),
  'dec12-black-047':[{id:'manor-chef-soup',th:'ซุปเลือด: รอ 1 เทิร์นเรา',en:'Blood Soup: one owner turn'},{id:'manor-chef-special',th:'สุ่มอาหารพิเศษ: รอ 2 เทิร์นเรา',en:'Random special dish: two owner turns'}],
  'black-v2-126':[{id:'grave-deal-accept',th:'ตกลง: ให้เลือก 4 ใบและฟื้น HP 8',en:'Accept: give four cards and heal 8 HP'},{id:'grave-deal-refuse',th:'ปฏิเสธ: สุ่มเสียสูงสุด 8 ใบ อีกฝ่ายรับดาเมจ',en:'Refuse: lose up to eight random cards; caster takes damage'}],
  'dec12-blue-016':[{id:'water-master-draw',th:'รับมีดวารี 4 ใบ',en:'Create four Water Knives'},{id:'water-master-cast',th:'ร่ายมีดวารีสูงสุด 4 ใบ',en:'Cast up to four Water Knives'}],
  [GBR_XINGLING]:[
    {id:'gbr-xingling-combo',th:'รับ Combo วารี/เหมันต์ Rare และ Epic อย่างละ 2 ใบ',en:'Receive two Rare and two Epic Water/Frost Combo cards'},
    {id:'gbr-xingling-summon',th:'เรียกดาบวารีเหมันต์ 10 ใบ ที่ลงไม่ได้ขึ้นมือ',en:'Summon 10 Frostwater Swords; overflow to hand'},
    {id:'gbr-xingling-manual',th:'รับคัมภีร์วิชาลับในตำนานของซิงหลิง 2 ใบ',en:'Receive 2 Xingling’s Legendary Secret Manuals'},
    {id:'gbr-xingling-disciples',th:'เรียกปรมาจารย์มีดวารี/เหมันต์ และนักระบำมีดวารี/เหมันต์ อย่างละ 1 ตัว (เมื่อมีช่องว่าง)',en:'Summon one each of the Water/Frost Knife Masters and Dancers (while slots are free)'},
    {id:'gbr-xingling-cataclysm',th:'รับมหาวิบัติพายุดาบเหมันต์วารี 1 ใบ',en:'Receive 1 Cataclysm of Frostwater Swords'},
  ],
  'dec13-frost-020':[
    {id:'frost-master-draw',th:'รับมีดเหมันต์ 2 ใบ',en:'Create two Frost Knives'},
    {id:'frost-master-cast',th:'ร่ายมีดเหมันต์สูงสุด 2 ใบ',en:'Cast up to two Frost Knives'},
  ],
  'ccr-blue-138':[
    {id:'college-draw',th:'จั่วการ์ด 1 ใบ',en:'Draw a card'},
    {id:'college-limit',th:'เพิ่มเพดานมานาฟ้า 1',en:'Raise the Blue mana limit by 1'},
  ],
  'ccr-blue-038':[
    {id:'ocean-sure',th:'แน่นอน: เพิ่ม Max Mana ฟ้า 1',en:'Guaranteed: gain 1 maximum Blue mana'},
    {id:'ocean-risk',th:'เสี่ยง 5%: Max Mana ฟ้า 1 และ Rare ขาว 2 ใบ',en:'5% chance: 1 maximum Blue mana and two Rare White cards'},
  ],
  'dec13-ember-012':[
    {id:'ember-queen-pay',th:'จ่ายเปลวเพลิง 2 หน่วย',en:'Pay 2 Flame'},
    {id:'ember-queen-burn',th:'ให้ฮีโร่เราติด Burn 1',en:'Give your hero 1 Burn'},
  ],
  'dec13-eden-033':[
    {id:'eden-letter-heal',th:'ฟื้นฟู HP 2 หน่วย',en:'Heal your hero for 2 HP'},
    {id:'eden-letter-max',th:'เพิ่ม Max HP 2 หน่วย ไม่ฮีล',en:'Increase maximum HP by 2 without healing'},
  ],
  'dec13-purple-009':[
    {id:'eva-dish-082',th:'ทาร์ทาร์เนื้อกวาง • ครีเชอร์เรา 1 ตัวได้ +4/+0 จนจบเทิร์น',en:'Venison Tartare • Ally +4/+0 this turn'},
    {id:'eva-dish-083',th:'อกเป็ดย่างหนังกรอบ • ครีเชอร์เรา 1 ตัวได้ +0/+4 จนจบเทิร์น',en:'Crispy Duck Breast • Ally +0/+4 this turn'},
    {id:'eva-dish-084',th:'เนื้อวัวอบห่อแป้งพัฟ • ฟื้น HP ฮีโร่เรา 4',en:'Golden Beef Wellington • Heal your hero for 4'},
    {id:'eva-dish-085',th:'เค้กช็อกโกแลตไส้เชอร์รีดำ • ครีเชอร์เรา 1 ตัวได้ +1/+1 ถาวร',en:'Dark Chocolate Black Cherry Cake • Ally +1/+1 permanently'},
  ],
  'dec13-midas-022':[
    {id:'midas-box-roll',th:'เสี่ยงรับทรัพยากรทุกสี 6 หน่วย',en:'Roll to gain 6 of each resource'},
    {id:'midas-box-trade',th:'สับใบนี้เข้าเด็คศัตรูและเพิ่มโอกาสสำเร็จ 5%',en:'Send this card to the enemy deck and increase its odds by 5%'},
  ],
  'dec13-midas-023':[
    {id:'midas-empty-refund',th:'ทิ้งและรับมานาที่จ่ายคืน',en:'Discard and refund the mana paid'},
    {id:'midas-empty-roll',th:'โอกาส 5% รับเวทโทเคนสุ่ม 1–4 ใบ',en:'5% chance to gain 1–4 random spell tokens'},
  ],
  'dec13-midas-016':[
    {id:'midas-lie-short',th:'อีก 2 เทิร์น: โอกาส 80% ได้มานา 3',en:'In 2 turns: 80% chance to gain 3 mana'},
    {id:'midas-lie-long',th:'อีก 6 เทิร์น: โอกาส 20% ได้มานา 6',en:'In 6 turns: 20% chance to gain 6 mana'},
  ],
  'dec13-midas-017':[
    {id:'midas-greed-stop',th:'พอแค่นี้',en:'Stop drawing'},
    {id:'midas-greed-draw-two',th:'จั่วใบที่ 2: โอกาส 50% ลดมานาเหลือง 4',en:'Second draw: 50% chance for a 4 yellow discount'},
  ],
  'dec13-midas-017-next':[
    {id:'midas-greed-stop',th:'พอแค่นี้',en:'Stop drawing'},
    {id:'midas-greed-draw-three',th:'จั่วใบที่ 3: โอกาส 25% ลดมานาเหลือง 6',en:'Third draw: 25% chance for a 6 yellow discount'},
  ],
  [GRAY_RESET]:[
    {id:'gray-life',th:'สละเวลาแข่งขันครึ่งหนึ่ง เพื่อรีเซ็ต HP เป็น 40',en:'Give up half your match time to reset your HP to 40'},
    {id:'gray-time',th:'สละ HP ครึ่งหนึ่ง เพื่อรีเซ็ตเวลาเป็น 15 นาที',en:'Give up half your HP to reset your time to 15 minutes'},
  ],
  [GRAY_VESPER]:[
    {id:'gray-300',th:'เพิ่มเวลาแข่งขัน 5 นาที',en:'Gain 5 minutes of match time'},
    {id:'gray-12',th:'เพิ่ม Max Mana เทา +12',en:'Gain +12 maximum Gray mana'},
    {id:'gray-balanced',th:'เพิ่มเวลา 2 นาที 30 วินาที และ Max Mana เทา +6',en:'Gain 2 min 30 sec and +6 maximum Gray mana'},
  ],
  [GRAY_V2_HOURGLASS]:[
    {id:'gray-hourglass-life',th:'เสียเวลาครึ่งหนึ่ง ตั้ง HP เป็น 40 ให้อีกฝ่ายเวลา +6 นาที',en:'Lose half your time; set HP to 40; opponent gains 6 minutes'},
    {id:'gray-hourglass-time',th:'เสีย HP ครึ่งหนึ่ง ตั้งเวลาเป็น 15 นาที ให้อีกฝ่ายฟื้น 15 HP',en:'Lose half HP; set time to 15 minutes; opponent heals 15 HP'},
  ],
  [GRAY_TREATY]:[
    {id:'gray-treaty-self-clock',th:'คุณฟื้น 12 HP ผู้ร่ายได้เวลาเพิ่ม 5 นาที',en:'You heal 12 HP; the caster gains 5 minutes'},
    {id:'gray-treaty-enemy-clock',th:'คุณได้เวลาเพิ่ม 5 นาที ผู้ร่ายฟื้น 24 HP (ถ้าเต็มได้เกราะ 24)',en:'You gain 5 minutes; the caster heals 24 HP (24 armor if full)'},
    {id:'gray-treaty-refuse',th:'ปฏิเสธทั้งคู่ ผู้ร่ายรับโครนอสขึ้นมือ',en:'Reject both; the caster receives Chronos in hand'},
  ],
};
export function grayModeOptions(id?:string):readonly Option[]{return id?.startsWith('gbr-v2-red-')?getGbrRedModeOptions(id):id===HEROIC_MONUMENT ? MONUMENT_OPTIONS : modes[id??'']??midasModeOptions(id);}
export function offerGrayModeChoice(draft:GameState,caster:PlayerId,id:string,source:string,events:GameEvent[]){
  const options=id===HEROIC_MONUMENT?allowedMonumentOptions(draft,caster):id===GBR_XINGLING?availableXinglingModes(findMinionOnBoard(draft,source)?.minion,grayModeOptions(id)):grayModeOptions(id);
  if(!options.length || draft.pendingBoardKeepChoice || draft.pendingDrawHandChoice) return;
  const other=id===GRAY_TREATY||id==='black-v2-126';
  draft.pendingBoardKeepChoice={
    casterId:caster,playerId:other?getOpponentId(caster):caster,sourceInstanceId:source,casterCardId:id,
    limit:1,outcome:'GRAY_MODE_CHOICE',casterMustMaximize:true,opponentMustMaximize:true,
    eligibleInstanceIds:options.map(o=>o.id),
    ...(id===GRAY_V2_HOURGLASS&&{grayV2ContractSnapshot:snapshotGrayV2Hourglass(draft)}),
  };
  if(other||id===GRAY_V2_HOURGLASS)draft.clock.turnRemainingMs=TURN_GUIDELINE_MS;
  syncActiveClockPlayer(draft);
  emitClockUpdated(draft,events);
}
export function applyGrayModeChoice(draft:GameState,caster:PlayerId,id:string|undefined, mode:string,events:GameEvent[],source?:string,pending?:PendingBoardKeepChoice){
  if(!id||!grayModeOptions(id).some(o=>o.id===mode))return;
  if(pending&&midasModeOptions(id).some(o=>o.id===mode)){resolveMidasCampaignMode(draft,caster,id,mode,pending,events);return;}
  if(id===GRAY_V2_HOURGLASS){if(!pending)throw new Error('Cosmic Hourglass choice missing');resolveGrayV2Hourglass(draft,pending,mode,events);return;}
  if(id===GRAY_TREATY){resolveGrayV2Treaty(draft,caster,mode,events);return;}
  if(id===TIME_GACHA){settleGrayV2Gacha(draft,caster,mode,pending,events);return;}
  if(id==='gray-v2-081'||id==='gray-v2-087'||id==='gray-v2-125'||id==='gray-v2-127'){settleGrayV2Mode(draft,caster,id,mode,pending,events);return;}
  if(id==='gray-v2-018'||id==='gray-v2-019'||id==='dec12-gray-026'){settleGrayV2PhaseChoice(draft,id,source??'',mode,events);return;}
  if(id.startsWith('gbr-v2-red-')){applyGbrRedModeChoice(draft,caster,id,mode,events,source??'',pending);return;}
  if(id==='dec12-black-047'){
    const def=getCardDef(id);
    resolveEffects(draft,caster,def,source??'',undefined,events,0,[{type:'SCHEDULE_TURN_EFFECTS',turns:mode==='manor-chef-soup'?2:4,onceOn:'NEXT_OWNER_TURN',effects:mode==='manor-chef-soup'?[{type:'ADD_HAND_CARD_IF_SOURCE',cardId:'dec12-black-048'}]:[{type:'BLACK_MANOR_V2',mode:'MANOR_CHEF_SPECIAL'}]}]);return;
  }
  if(id==='black-v2-126'){settleBlackV2Deal(draft,caster,mode==='grave-deal-accept',source??'',events);return;}
  if(id===HEROIC_MONUMENT){
    const owner=draft.players[caster],field=owner.field;
    const choice=allowedMonumentOptions(draft,caster).find(o=>o.id===mode);
    if(!choice||field?.instanceId!==source)throw new Error('Invalid Heroism option');
    if(!field)throw new Error('Heroic Monument missing');
    field.heroicPoints=(field.heroicPoints??0)-choice.cost;
    if(mode==='monument-double'){owner.doubleNextHeroArmor=true;events.push({id:allocEventId(draft),type:'MONUMENT_VFX',playerId:caster,instanceId:field.instanceId,mode:'arm',points:field.heroicPoints,cost:choice.cost});}
    else if(mode==='monument-discount'){
      const privateCards=monumentDiscountCards(draft,caster).map(c=>({instanceId:c.instanceId,cardId:c.cardId}));
      draft.pendingBoardKeepChoice={playerId:caster,casterId:caster,sourceInstanceId:field.instanceId,
        casterCardId:id,outcome:'HEROIC_DISCOUNT',limit:2,casterMustMaximize:true,privateCards};
    }else if(mode==='monument-buff'){
      const buffs:{slot:number;attack:number;health:number}[]=[];for(const m of getBoardMinions(owner)){const start=events.length;buffCreature(draft,m,2,2,true,undefined,events);const b=events.slice(start).find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===m.instanceId);if(b?.type==='MINION_BUFFED'&&(b.attackDelta||b.healthDelta))buffs.push({slot:m.slotIndex,attack:b.attackDelta,health:b.healthDelta});}
      events.push({id:allocEventId(draft),type:'MONUMENT_VFX',playerId:caster,instanceId:field.instanceId,mode:'buff',points:field.heroicPoints,cost:choice.cost,buffs});
    }else{
      const beforeArmor=owner.hero.armor,beforeHand=owner.hand.length;gainArmor(draft,caster,{kind:'HERO',playerId:caster},12,events);
      const rarity=nextInt(draft.rngState,100);draft.rngState=rarity.nextState;
      const pool=getRandomCollectibleCards().filter(c=>isMonoYellow(c)&&c.rarity===weightedYellow(rarity.value,true));
      if(pool.length){
        const roll=nextInt(draft.rngState,pool.length);draft.rngState=roll.nextState;
        owner.hand.push({instanceId:allocInstanceId(draft),cardId:pool[roll.value]!.id});
      }
      events.push({id:allocEventId(draft),type:'MONUMENT_VFX',playerId:caster,instanceId:field.instanceId,mode:'reward',points:field.heroicPoints,cost:choice.cost,armor:owner.hero.armor-beforeArmor,cardCount:owner.hand.length-beforeHand});
    }
    return;
  }
  if(id===GBR_XINGLING){resolveXingling(draft,caster,mode,source??'',events);return;}
  if(id==='dec12-blue-016'){
    if(mode==='water-master-draw')for(let i=0;i<4;i++)draft.players[caster].hand.push({cardId:'dec11-blue-046',instanceId:allocInstanceId(draft),createdToken:true});
    else castMasterKnives(draft,caster,events,'dec11-blue-046',4);
    return;
  }
  if(id==='dec13-frost-020'){
    if(mode==='frost-master-draw')for(let i=0;i<2;i++)draft.players[caster].hand.push({cardId:FROST_ICE_KNIFE,instanceId:allocInstanceId(draft)});
    else castMasterKnives(draft,caster,events);
    return;
  }
  if(id==='ccr-blue-138'){
    if(mode==='college-draw')drawCards(draft,caster,1,events);
    else {const p=draft.players[caster];p.blueManaCapBonus=(p.blueManaCapBonus??0)+1;emitManaUpdated(draft,caster,events);}
    return;
  }
  if(id==='ccr-blue-038'){settleOceanDive(draft,caster,mode,events);return;}
  const self=draft.players[caster];
  if(id==='dec13-ember-012'){emberQueenPay(draft,caster,mode==='ember-queen-pay',events);return;}
  if(id===EDEN_LETTER){
    if(mode==='eden-letter-heal')healTarget(draft,caster,id,{kind:'HERO',playerId:caster},2,events);
    else {self.hero.maxHp+=2;events.push({id:allocEventId(draft),type:'HERO_HP_RESET',playerId:caster,hp:self.hero.hp,maxHp:self.hero.maxHp});}
    return;
  }
  if(id==='dec13-purple-009'){
    self.hand.push({instanceId:allocInstanceId(draft),cardId:'dec12-black-'+mode.slice(-3)});
    return;
  }
  if(mode.startsWith('midas-box-')||mode.startsWith('midas-empty-')){
    if(pending?.midasPaidCard)settleMidasCargo(draft,caster,mode,pending.midasPaidCard,events,pending.midasSpentMana,pending.midasCrownPaid);
    return;
  }
  if(mode==='midas-greed-stop')return;
  if(mode==='midas-greed-draw-two'||mode==='midas-greed-draw-three'){
    resolveMidasGreed(draft,caster,'dec13-midas-017',source??id,mode==='midas-greed-draw-two'?2:3,events);
    return;
  }
  if(mode==='midas-lie-short'||mode==='midas-lie-long'){
    const short=mode==='midas-lie-short';
    const turns=short?2:6;
    (self.scheduledBlueEffects??=[]).push({turns,dueTurn:draft.turnNumber+turns,cardId:id,sourceInstanceId:source??id,
      effects:[{type:'MIDAS',action:short?'LIE_SHORT':'LIE_LONG'}]});
    return;
  }
  const addTime=(side:PlayerId,ms:number)=>{draft.clock.remainingMs[side]+=ms;};
  const addMana=(amount:number)=>{
    self.maxManaPool.GRAY=Math.min(MAX_MANA_PER_COLOR,self.maxManaPool.GRAY+amount);
    emitManaUpdated(draft,caster,events);
  };
  if(mode==='gray-life'){
    spendGrayCardTime(draft,caster,Math.floor(draft.clock.remainingMs[caster]/2000)*1000,events);
    const prior=self.hero.hp;self.hero.maxHp=Math.max(40,self.hero.maxHp);self.hero.hp=40;recordManorBloodLoss(draft,caster,Math.max(0,prior-40),events);
  }else if(mode==='gray-time'){
    const loss=Math.floor(self.hero.hp/2);self.hero.hp-=loss;recordManorBloodLoss(draft,caster,loss,events);
    draft.clock.remainingMs[caster]=MATCH_CLOCK_MS;
  }else if(mode==='gray-300'){
    addTime(caster,300_000);
  }else if(mode==='gray-12'){
    addMana(12);
  }else if(mode==='gray-balanced'){
    addTime(caster,150_000);addMana(6);
  }
  if(id===GRAY_RESET&&(mode==='gray-life'||mode==='gray-time')){
    events.push({type:'COSMIC_CLOCK_RESET_RESOLVED',id:allocEventId(draft),playerId:caster,mode,
      hp:self.hero.hp,maxHp:self.hero.maxHp,clockMs:draft.clock.remainingMs[caster]});
  }
  emitClockUpdated(draft,events);
}
export function pickGrayMode(state:GameState,id:string|undefined,caster:PlayerId,chooser:PlayerId):string|undefined{
  if(state.pendingBoardKeepChoice?.myr)return state.pendingBoardKeepChoice.myr.options[0];
  if(id===GRAY_V2_HOURGLASS)return pickGrayV2HourglassMode(state,chooser);
  if(id===TIME_GACHA){const canPay=state.pendingBoardKeepChoice?.eligibleInstanceIds?.includes(GACHA_PAY)&&state.clock.remainingMs[chooser]>=90_000;return canPay?GACHA_PAY:GACHA_STOP;}
  if(id==='gray-v2-127')return 'gray-bank-draw';
  if(id==='gray-v2-125')return state.pendingBoardKeepChoice?.eligibleInstanceIds?.slice(-1)[0];
  if(id==='gray-v2-081')return 'gray-wheel-keep';
  if(id==='gray-v2-087')return 'gray-order-'+(state.players[caster].deckColors[0]??'GRAY');
  if(id?.startsWith('gbr-v2-red-'))return state.pendingBoardKeepChoice?.eligibleInstanceIds?.[0]??getGbrRedModeOptions(id)[0]?.id;
  if(id===HEROIC_MONUMENT)return allowedMonumentOptions(state,caster).slice(-1)[0]?.id;
  if(midasModeOptions(id).length){const choices=state.pendingBoardKeepChoice?.eligibleInstanceIds??[];return choices.find(x=>x==='midas-crate')??choices.find(x=>x==='midas-large'||x==='midas-hero-heal')??choices.filter(x=>x.startsWith('midas-x-')).slice(-1)[0]??choices[0];}
  const options=grayModeOptions(id).filter(o=>id!==GBR_XINGLING||state.pendingBoardKeepChoice?.eligibleInstanceIds?.includes(o.id));
  if(id==='ccr-blue-038')return state.players[caster].maxManaPool.BLUE>=MAX_MANA_PER_COLOR?'ocean-risk':'ocean-sure';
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
      case 'gray-treaty-enemy-clock':return 30*timeWeight(pTime)-(c.hero.hp>=c.hero.maxHp?24:actualHeal(c.hero.hp,c.hero.maxHp,24))*healthWeight(c.hero.hp);
      case 'gray-treaty-refuse':return -12;
      default:return 0;
    }
  };
  return options.reduce<Option|undefined>((best, candidate)=>!best||modeScore(candidate.id)>modeScore(best.id)?candidate:best,undefined)?.id;
}
