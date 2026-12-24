import {useEffect,useRef,useState} from 'react';
import {canPlayCard,getCardDef,type GameState} from '@/engine';
import {cardText,useLocale} from '@/i18n/Locale';
import {isPlayerPriority,useGameStore} from '@/store/useGameStore';
import {grayV2IconArt} from '@/vfx/grayV2Cinematic';
import type {TimeChoice} from './grayTimeIds';
const option='min-h-11 rounded-lg border border-slate-300/70 bg-slate-950 px-3 py-2 text-sm font-bold text-slate-100 focus-visible:ring-2 ring-cyan-300 aria-pressed:bg-slate-300 aria-pressed:text-slate-950';
export function TimeCastPicker({state}:{state:GameState|null}){
 const {locale,t}=useLocale();
 const choice=useGameStore(s=>s.timeCastPicker);
 const cancel=useGameStore(s=>s.cancelTimeCastPicker);
 const play=useGameStore(s=>s.playCard);
 const dialog=useRef<HTMLDialogElement>(null);
 const [choiceVal,setChoiceVal]=useState<TimeChoice|null>(null);
 const [number,setNumber]=useState<number|''>(1);
 const active=Boolean(state&&choice&&isPlayerPriority(state)&&canPlayCard(state,'player',choice.instanceId).valid);
 const mode=choice?.mode;
 const min=mode==='PLEDGE'?5:1;
 const max=mode==='WAGER'?Math.min(360,Math.floor((state?.clock.remainingMs.player??0)/1000)):mode==='TRAVEL'?state?.players.player.maxManaPool.GRAY??0:10;
 useEffect(()=>{if(choice&&!active)cancel();},[choice,active,cancel]);
 useEffect(()=>{
  setNumber(min);setChoiceVal(null);
 },[choice?.instanceId,min]);
 useEffect(()=>{
  const el=dialog.current;if(!active||!el)return;
  if(typeof el.showModal==='function')el.showModal();else el.setAttribute('open','');
  return()=>{if(typeof el.close==='function')el.close();};
 },[active]);
 if(!choice||!state||!active)return null;
 const opt=mode==='WATCHER'?
  [['UNDER',t('ต่ำกว่า 45 วินาที','Under 45 seconds')],['OVER',t('มากกว่า 45 วินาที','Over 45 seconds')]] as const:
  (mode==='COIN'||mode==='WAGER')?[['HEADS',t('หัว','Heads')],['TAILS',t('ก้อย','Tails')]] as const:[];
 const x=Math.max(min,Math.min(max,number===''?min:number));
 const needsNumber=mode!=='WATCHER';
 const wagerValid=typeof number==='number'&&Number.isInteger(number)&&number>=min&&number<=max;
 const canConfirm=(!opt.length||choiceVal!==null)&&(!needsNumber||(max>=min&&(mode!=='WAGER'||wagerValid)));
 return <dialog ref={dialog} aria-labelledby="time-cast-title" aria-modal="true"
   onCancel={e=>{e.preventDefault();cancel();}}
   className="w-[calc(100%-1rem)] max-w-sm max-h-[88dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-slate-300 text-tavern-parchment p-4 backdrop:bg-black/75">
   <h2 id="time-cast-title" className="text-lg font-display font-extrabold text-slate-100">{cardText(locale,getCardDef(choice.cardId)).name}</h2>
   {mode==='WATCHER'&&<p className="mt-2 text-sm">{t('ทายเวลาที่คู่แข่งจะใช้ในเทิร์นถัดไป','Predict how long the opponent will take on their next turn.')}</p>}
   {needsNumber&&<label className="mt-3 block text-sm">
     {mode==='WAGER'?t('เวลาเดิมพัน (วินาที)','Wager (seconds)'):mode==='TRAVEL'?t('Max Mana เทาที่จะจ่าย','Gray max mana to pay'):t('จำนวนเทิร์น','Number of turns')}
     <input type="number" min={min} max={max} step={1} inputMode="numeric"
       className="mt-1 block w-full rounded border border-slate-400 bg-slate-900 px-3 py-2 text-white" value={number}
       aria-describedby={mode==='WAGER'?'time-wager-limit':undefined}
       onChange={e=>{
         const n=e.currentTarget.valueAsNumber;
         if(mode==='WAGER'){
           if(e.currentTarget.value==='')setNumber('');
           else if(Number.isFinite(n))setNumber(Math.min(max,n));
         }else if(Number.isFinite(n))setNumber(Math.round(n));
       }}
       onBlur={()=>{if(mode!=='WAGER')setNumber(x);}}/>
     {mode==='WAGER'&&<span id="time-wager-limit" className="mt-1 block text-xs text-slate-300">
       {t(`เดิมพันได้สูงสุด ${max} วินาที`,`Maximum wager: ${max} seconds`)}
     </span>}
   </label>}
   {opt.length>0&&<div className="mt-3 grid grid-cols-2 gap-2" aria-label={t('เลือกคำทาย','Choose a prediction')}>
    {opt.map(([k,label])=><button key={k} type="button" className={option} aria-pressed={k===choiceVal}
      onClick={()=>setChoiceVal(k)}>{mode==="WAGER"&&(k==="HEADS"||k==="TAILS")&&<img alt="" src={grayV2IconArt(k==="HEADS"?"heads":"tails")} className="mx-auto w-24 h-24 object-contain"/>}{label}</button>)}</div>}
   <div className="mt-4 grid grid-cols-2 gap-2">
    <button type="button" className={option} onClick={cancel}>{t('ยกเลิก','Cancel')}</button>
    <button type="button" disabled={!canConfirm}
      className="min-h-11 rounded-lg bg-amber-300 px-3 text-sm font-bold text-black disabled:opacity-40"
      onClick={()=>play(choice.instanceId,{...(needsNumber&&{xValue:x}),...(choiceVal&&{timeMode:choiceVal})})}>
      {t('ยืนยันและร่าย','Confirm and cast')}
    </button>
   </div>
 </dialog>;
}
