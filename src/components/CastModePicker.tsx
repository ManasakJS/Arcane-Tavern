import {MILLION_YEAR_AMBER_FEAST,millionYearAmberLimit} from '@/engine/millionYear';
import {chestOptions,hasCargoShip} from '@/engine/salvage';
import { useEffect, useRef } from 'react';
import { canPlayCard, getCardDef, type GameState } from '@/engine';
import { cardText, useLocale } from '@/i18n/Locale';
import { isPlayerPriority, useGameStore } from '@/store/useGameStore';

const statusLabels: Record<string, [string, string]> = {
  wet: ['เปียก', 'Wet'], freeze: ['แช่แข็ง', 'Freeze'],
  poison: ['พิษ', 'Poison'], laceration: ['แผลลึก', 'Laceration'],
};

export function CastModePicker({ state }: { state: GameState | null }) {
  const { locale, t } = useLocale();
  const picker = useGameStore((s) => s.castModePicker);
  const cancel = useGameStore((s) => s.cancelCastModePicker);
  const play = useGameStore((s) => s.playCard);
  const salvage = useGameStore(s=>s.runSalvage);
  const dialog = useRef<HTMLDialogElement>(null);
  const ready = Boolean(state && picker && isPlayerPriority(state)
    && canPlayCard(state, 'player', picker.instanceId).valid);
  useEffect(() => { if (picker && !ready) cancel(); }, [picker, ready, cancel]);
  useEffect(() => {
    const element = dialog.current;
    if (!ready || !element) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
    return () => { if (typeof element.close === 'function') element.close(); };
  }, [ready]);
  if (!picker || !ready) return null;
  const def = getCardDef(picker.cardId);
  return (
    <dialog ref={dialog} aria-modal="true" aria-labelledby="cast-mode-title"
      onCancel={(event) => { event.preventDefault(); cancel(); }}
      className="w-[calc(100%-1rem)] max-w-sm max-h-[90dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-tavern-gold-bright text-tavern-parchment p-4 backdrop:bg-black/75">
      <h2 id="cast-mode-title" className="font-display font-extrabold text-lg text-tavern-gold-bright">
        {cardText(locale, def).name}
      </h2>
      {def.w7MiracleCost !== undefined && state ? <div className="grid gap-2 mt-3">
        <p className="text-sm">{t('เลือกใช้ศรัทธาเพื่อเปิดปาฏิหาริย์','Spend Faith to activate a Miracle.')} · Faith {state.players.player.w7?.faith ?? 0}</p>
        <button type="button" className="min-h-11 rounded bg-slate-800" onClick={() => play(picker.instanceId,{castMode:'w7-basic',slotIndex:picker.slotIndex})}>{t('ร่ายตามปกติ','Normal cast')}</button>
        <button type="button" className="min-h-11 rounded bg-amber-300 text-black font-bold disabled:opacity-50" disabled={(state.players.player.w7?.faith ?? 0)<def.w7MiracleCost} onClick={() => play(picker.instanceId,{castMode:'w7-miracle',slotIndex:picker.slotIndex})}>Miracle {def.w7MiracleCost}</button>
        <button type="button" onClick={cancel} className="min-h-11 rounded bg-slate-800">{t('ยกเลิก','Cancel')}</button>
      </div>:def.w7OathCast?<div className="grid gap-2 mt-3">
        <p className="text-sm">{t('ให้คำปฏิญาณตามเงื่อนไขการ์ด หรือร่ายตามปกติ','Take the printed Oath, or play normally.')}</p>
        <button type="button" className="min-h-11 rounded bg-amber-300 text-black font-bold" onClick={()=>play(picker.instanceId,{castMode:'w7-oath',slotIndex:picker.slotIndex})}>{t('ให้คำปฏิญาณ','Take Oath')}</button>
        <button type="button" className="min-h-11 rounded bg-slate-800" onClick={()=>play(picker.instanceId,{castMode:'w7-basic',slotIndex:picker.slotIndex})}>{t('ร่ายปกติ','Normal cast')}</button>
        <button type="button" className="min-h-11 rounded bg-slate-800" onClick={cancel}>{t('ยกเลิก','Cancel')}</button>
      </div>:def.w7CastModes?<div className="grid gap-2 mt-3">
        {def.w7CastModes.map(mode=><button key={mode.id} type="button" disabled={(mode.minSinBefore>0&&!state?.players.ai.board.some(m=>m&&!m.diveState&&(m.w7Sin??0)>=mode.minSinBefore))||(def.id===MILLION_YEAR_AMBER_FEAST&&(!state||mode.effects.some(e=>e.type==='MILLION_YEAR_AMBER_CONSUME'&&e.count>millionYearAmberLimit(state.players.player))))} className="min-h-11 rounded bg-amber-300 text-black font-bold disabled:opacity-40" onClick={()=>play(picker.instanceId,{castMode:mode.id,slotIndex:picker.slotIndex})}>{t(mode.labelTh,mode.labelEn)}</button>)}
        <button type="button" className="min-h-11 rounded bg-slate-800" onClick={cancel}>{t('ยกเลิก','Cancel')}</button>
      </div>:def.salvageSpell&&state?<div className="grid gap-2 mt-3">
        <p className="text-sm">{t('รับผลทันที หรือสร้างหีบที่ทั้งสองฝ่ายแย่งกู้ได้','Take the normal effect now, or place a contested chest.')}</p>
        <button type="button" onClick={()=>play(picker.instanceId,{castMode:'salvage-now'})} className="min-h-11 rounded bg-amber-300 text-black font-bold">{def.id==='manor-v2-031'?t('สำรองมานา','Reserve mana'):t('รับทันที','Take now')}</button>
        {chestOptions(state,'player',def.id).map(c=><button type="button" key={c.amount+':'+c.slot}
          onClick={()=>salvage({type:'CAST_SALVAGE',playerId:'player',instanceId:picker.instanceId,slot:c.slot,amount:c.amount})}
          className="min-h-11 rounded bg-cyan-800">{t('กู้สมบัติ','Salvage')} {c.amount} · {t('ช่อง','Slot')} {c.slot+1}</button>)}
        {def.id==='ccr-blue-126'&&hasCargoShip(state,'player')&&<button type="button" className="min-h-11 rounded bg-cyan-700"
          onClick={()=>salvage({type:'CAST_SALVAGE',playerId:'player',instanceId:picker.instanceId,slot:-1,amount:0})}>{t('คืนกล่องฟรี','Return cargo free')}</button>}
        <button type="button" onClick={cancel} className="min-h-11 rounded bg-slate-800">{t('ยกเลิก','Cancel')}</button>
      </div>:<>
      <p className="text-sm mt-1">{t('เลือกสถานะที่จะลบ แล้วเลือกครีเชอร์ฝ่ายเรา', 'Choose a status to remove, then select a friendly creature.')}</p>
      <div className="grid gap-2 mt-3">
        {def.cleanseModes?.map(({ status, amount }) => {
          const [th, en] = statusLabels[status] ?? [status, status];
          const title = amount === 'ALL' ? t(`ลบ${th}ทั้งหมด`, `Remove all ${en}`)
            : t(`ลบ${th}สูงสุด ${amount} สแต็ก`, `Remove up to ${amount} ${en}`);
          return <button type="button" key={status} onClick={() => play(picker.instanceId, { castMode: status })}
            className="px-3 py-2 rounded bg-amber-300 text-black font-bold focus-visible:ring-2 ring-white">
            {title}
          </button>;
        })}
        <button type="button" onClick={cancel} autoFocus className="px-3 py-2 rounded bg-stone-800">
          {t('ยกเลิก', 'Cancel')}
        </button>
      </div></>}
    </dialog>
  );
}
