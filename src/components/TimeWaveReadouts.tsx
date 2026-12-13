import {Clock,Flower2,Bell} from 'lucide-react';
import {useLocale} from '@/i18n/Locale';
import type {CardInstance,ManaColor,MinionInstance} from '@/engine/types';

const resourceLabel:Record<ManaColor,[string,string]> = {
 YELLOW:['ทอง','Gold'],WHITE:['แสง','Light'],BLUE:['หยดน้ำ','Water'],BLACK:['ซากศพ','Corpses'],
 GREEN:['ปุ๋ย','Fertilizer'],RED:['เปลวไฟ','Flame'],GRAY:['เวลา','Time'],
};
const badge='inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-950/95 px-1.5 py-0.5 text-slate-100 font-bold tabular-nums';

export function TimeFlowerResult({card,compact=false}:{card:CardInstance;compact?:boolean}){
 const {t}=useLocale();
 const result=card.timeFlower;
 if(!result)return null;
 const label=t(...resourceLabel[result.color]);
 const title=t(`ผลดอกไม้รอบนี้: ${label} +${result.amount}`,`Flower’s current roll: ${label} +${result.amount}`);
 return <span data-time-flower title={title} aria-label={title} className={`${badge} ${compact?'text-[9px]':'text-xs'}`}>
   <Flower2 aria-hidden="true" className="h-3 w-3 shrink-0" />{label} +{result.amount}</span>;
}

export function TimeTaxReadout({seconds,compact=false}:{seconds:number;compact?:boolean}){
 const {t}=useLocale();
 const title=t(`เวลาภาษีสะสม ${seconds}/60 วินาที`,`Stored tax time ${seconds}/60 seconds`);
 return <span data-time-tax title={title} aria-label={title} className={`${badge} ${compact?'text-[9px]':'text-xs'}`}>
   <Clock aria-hidden="true" className="h-3 w-3 shrink-0"/>{compact?`${seconds}/60s`:title}</span>;
}

export function TimeBellReadout({target}:{target:number}){
 const {t}=useLocale();
 const title=t(`ระฆังเวลา: เทิร์นนี้ต้องเล่น ${target} ใบ`,`Time Bell: play ${target} cards this turn`);
 return <span data-time-bell title={title} aria-label={title} className={`${badge} shrink-0 text-[10px]`}>
   <Bell aria-hidden="true" className="h-3 w-3 shrink-0"/>{target}</span>;
}

export function TimeTravelerReadout({amount,compact=false}:{amount:number;compact?:boolean}){
 const {t}=useLocale();
 const title=t(`ร่ายฟรี: คืน Max Mana เทา ${amount} และรับมานาเทาชั่วคราว ${amount}`,`Cast free: restore ${amount} gray max mana and gain ${amount} temporary gray mana`);
 return <span data-time-return title={title} aria-label={title} className={`${badge} ${compact?'text-[9px]':'text-xs'}`}>
  <Clock aria-hidden="true" className="h-3 w-3 shrink-0"/>{compact?t(`คืนมานา ${amount}`,`Restore ${amount}`):title}</span>;
}

export function TimeDragonWakeReadout({minion,compact=false}:{minion:MinionInstance;compact?:boolean}){
 const {t}=useLocale();
 const awake=minion.timeDragonAwake===true;
 const chance=Math.min(10000,50+75*(minion.timeDragonFailedAttempts??0))/100;
 const title=awake?t('มังกรตื่นแล้ว','Dragon awakened'):t(`ยังหลับ • โอกาสปลุกด้วยสกิล ${chance}%`,`Dormant • ${chance}% chance with wake ability`);
 return <span data-time-dragon-wake title={title} aria-label={title} className={`${badge} ${compact?'text-[9px]':'text-xs'}`}>
  <Clock aria-hidden="true" className="h-3 w-3 shrink-0"/>{compact?(awake?t('ตื่นแล้ว','Awake'):`${chance}%`):title}</span>;
}
