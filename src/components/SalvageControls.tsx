import {canActivateAbility} from '@/engine/validation';
import {LEVIATHAN_ID} from '@/engine/glojoConfirmed';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {getCardDef,type GameState,type MinionInstance} from '@/engine';
import {canSetDive,divingTargets,hasCargoShip,salvageCandidates,type DiveLevel,type SalvageChest} from '@/engine/salvage';
import {useGameStore} from '@/store/useGameStore';
import {cardText,useLocale} from '@/i18n/Locale';

function DiveDialog({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}){
 const {t}=useLocale(),ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(!d)return;
  if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','');
  return ()=>{if(typeof d.close==='function')d.close();};
 },[]);
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose();}}
   className="w-[calc(100%-1rem)] max-w-md max-h-[90dvh] overflow-auto rounded-2xl border-2 border-cyan-300 bg-slate-950 p-4 text-cyan-50 backdrop:bg-black/75"
   onClick={e=>e.stopPropagation()}>
   <h2 className="mb-2 text-lg font-bold text-cyan-100">{title}</h2>
   {children}
   <button type="button" className="mt-3 min-h-10 rounded-lg bg-slate-800 px-3" onClick={onClose}>{t('ปิด','Close')}</button>
 </dialog>;
}

export function SalvageChestSlot({state,chest,style,className}:{state:GameState;chest:SalvageChest;style?:CSSProperties;className:string}){
 const {locale,t}=useLocale(),run=useGameStore(s=>s.runSalvage),busy=useGameStore(s=>s.isAnimating);
 const [open,setOpen]=useState(false),[picks,setPicks]=useState<string[]>([]);
 const candidates=salvageCandidates(state,'player',chest);
 const title=t('หีบสมบัติ '+chest.remaining+'/'+chest.initial,'Treasure chest '+chest.remaining+'/'+chest.initial);
 const valid=picks.filter(id=>candidates.some(m=>m.instanceId===id));
 return <div style={style} className={className+' z-20'} data-salvage-slot={chest.slotIndex}>
    <button type="button" aria-label={title} data-testid="salvage-chest"
      onClick={e=>{e.stopPropagation();setPicks([]);setOpen(true);}}
      className="grid min-h-11 w-full max-w-[86px] place-content-center rounded-lg border-2 border-amber-300/90 bg-gradient-to-b from-amber-800 via-slate-900 to-cyan-950 px-0.5 py-1 text-amber-100 shadow-[0_0_14px_rgba(81,222,245,.7)]">
      <svg aria-hidden="true" viewBox="0 0 48 35" className="mx-auto h-6 w-8 drop-shadow-[0_2px_2px_rgba(0,0,0,.8)]">
        <path d="M5 14C5 7 11 4 18 4h12c8 0 13 4 13 10v3H5Z" fill="#92400e" stroke="#fcd37a" strokeWidth="2"/>
        <path d="M5 17h38v13H5Z" fill="#351e1b" stroke="#eab463" strokeWidth="2"/>
        <path d="M13 7v23m22-23v23" stroke="#d49a4d" strokeWidth="2"/>
        <path d="M21 14h6v9h-6Z" fill="#fcd37a" stroke="#ffe1a7"/>
        <path d="M24 17v3" stroke="#40220c" strokeWidth="1.5"/>
      </svg>
      <span className="sr-only">{t('หีบสมบัติ','Treasure')}</span>
      <strong className="text-sm tabular-nums">{chest.remaining}/{chest.initial}</strong>
    </button>
    {open&&<DiveDialog title={title} onClose={()=>setOpen(false)}>
      {chest.source&&<p className="text-sm text-cyan-200">{cardText(locale,getCardDef(chest.source.cardId)).name}</p>}
      <p className="mb-2 text-sm">{t('เลือกครีเชอร์ที่พร้อม Tap เพื่อดำน้ำ การ Tap แบบอื่นไม่นับ','Choose ready nearby creatures to dive. Other taps do not count.')}</p>
      <div className="grid gap-2">
        {candidates.map(m=><button key={m.instanceId} type="button" aria-pressed={picks.includes(m.instanceId)}
          onClick={()=>setPicks(old=>old.includes(m.instanceId)?old.filter(id=>id!==m.instanceId):[...old,m.instanceId])}
          className="min-h-11 rounded-lg border border-cyan-700 p-2 text-left aria-pressed:bg-cyan-900">
          {cardText(locale,getCardDef(m.cardId)).name} · {t('ช่อง','Slot')} {m.slotIndex+1}
        </button>)}
      </div>
      {!candidates.length&&<p className="text-sm text-slate-300">{t('ยังไม่มีครีเชอร์ที่กู้ได้ในเทิร์นนี้','No creature is ready to salvage this turn.')}</p>}
      <button type="button" disabled={busy||!valid.length} onClick={()=>{run({type:'RECOVER_SALVAGE',playerId:'player',chestId:chest.id,instanceIds:valid});setOpen(false);}}
        className="mt-3 min-h-11 w-full rounded-lg bg-cyan-300 text-slate-950 font-bold disabled:opacity-40">{t('ส่งครีเชอร์กู้สมบัติ','Send divers')}</button>
    </DiveDialog>}
 </div>;
}

export function DiveSlotButton({state,minion}:{state:GameState;minion:MinionInstance}){
 const {locale,t}=useLocale(),run=useGameStore(s=>s.runSalvage),busy=useGameStore(s=>s.isAnimating);
 const [open,setOpen]=useState(false);
 const activate=useGameStore(s=>s.activateAbility);
 const def=getCardDef(minion.cardId),modes=def.diveOptions??[];
 const send=(level?:DiveLevel,targetInstanceId?:string)=>{
  run({type:'SET_DIVE',playerId:'player',instanceId:minion.instanceId,level,targetInstanceId});setOpen(false);
 };
 const visible=minion.ownerId==='player'&&(modes.length>0||minion.diveState);
 if(!visible)return null;
 const octopus=minion.cardId==='ccr-blue-074';
 return <>
  <button type="button" title={cardText(locale,def).name} onClick={e=>{e.stopPropagation();setOpen(true);}}
    className="pointer-events-auto absolute bottom-0 left-0 z-[60] rounded-md border border-cyan-200 bg-cyan-950 px-1 py-0.5 text-[8px] font-bold text-cyan-100">
    {minion.diveState?t('ขึ้นน้ำ','Surface'):t('ดำดิ่ง','Dive')}
  </button>
  {open&&<DiveDialog title={cardText(locale,def).name} onClose={()=>setOpen(false)}>
    {minion.diveState&&def.id===LEVIATHAN_ID&&def.activatedAbility&&<button type="button"
      disabled={busy||!canActivateAbility(state,'player','MINION',minion.instanceId,def.activatedAbility.id).valid}
      onClick={()=>{activate('MINION',minion.instanceId,def.activatedAbility!.id);setOpen(false);}}
      className="mb-2 block min-h-11 rounded bg-teal-700 px-3 disabled:opacity-40">
      {t('เรียกเวทเลวีอาธาน','Call Leviathan spells')}
    </button>}
    {minion.diveState?<button type="button" disabled={busy||!canSetDive(state,'player',minion)} onClick={()=>send()}
      className="min-h-11 rounded bg-cyan-800 px-3 disabled:opacity-40">{t('ขึ้นจากน้ำ','Surface')}</button>:
     <div className="grid gap-2">{octopus?divingTargets(state,'player').map(m=><button key={m.instanceId} type="button"
       disabled={busy||!canSetDive(state,'player',minion,'DEEP')} onClick={()=>send('DEEP',m.instanceId)}
       className="min-h-11 rounded bg-cyan-800 px-3 disabled:opacity-40">{t('ดำดิ่งใส่','Dive on')} {cardText(locale,getCardDef(m.cardId)).name}</button>):
       modes.map(mode=><button key={mode} type="button" disabled={busy||!canSetDive(state,'player',minion,mode)} onClick={()=>send(mode)}
       className="min-h-11 rounded bg-cyan-800 px-3 disabled:opacity-40">{mode==='ABYSSAL'?'Abyssal':'Deep Dive'}</button>)}</div>}
  </DiveDialog>}
 </>;
}

export function FreeCargoReturn({state}:{state:GameState}){
 const {t}=useLocale(),run=useGameStore(s=>s.runSalvage),busy=useGameStore(s=>s.isAnimating);
 const instance=state.players.player.hand.find(c=>c.cardId==='ccr-blue-126');
 if(!instance||!hasCargoShip(state,'player')||busy||state.activePlayer!=='player'||state.pendingBoardKeepChoice||state.pendingDrawHandChoice||
  state.phase!=='PLAYING'||!['MAIN_1','MAIN_2'].includes(state.turnStep))return null;
 return <button type="button" className="pointer-events-auto absolute top-0 right-0 z-[50] rounded border border-cyan-200 bg-cyan-950 px-2 py-1 text-cyan-100 text-xs"
   onClick={()=>run({type:'CAST_SALVAGE',playerId:'player',instanceId:instance.instanceId,amount:0,slot:-1})}>
   {t('คืนกล่องฟรี','Return cargo free')}
 </button>;
}
