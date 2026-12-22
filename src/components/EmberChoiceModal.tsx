import {useEffect,useRef,useState} from 'react';
import {canActivateAbility,canPlayCard,getCardDef,type GameState} from '@/engine';
import {getEmberSpiritFuel} from '@/engine/redEmber';
import {cardText,useLocale} from '@/i18n/Locale';
import {isPlayerPriority,useGameStore} from '@/store/useGameStore';
const choiceClass='w-full rounded-lg border border-orange-400/60 bg-orange-950/70 px-3 py-2 text-left font-bold focus-visible:ring-2 ring-orange-300 disabled:opacity-45';
export function EmberChoiceModal({state}:{state:GameState|null}){
  const {locale,t}=useLocale();
  const picker=useGameStore(s=>s.emberChoice);
  const cancel=useGameStore(s=>s.cancelEmberChoice);
  const resolve=useGameStore(s=>s.confirmEmberChoice);
  const busy=useGameStore(s=>s.isAnimating);
  const [selected,setSelected]=useState<string[]>([]);
  const dialog=useRef<HTMLDialogElement>(null);
  const player=state?.players.player;
  const ready=Boolean(state&&picker&&!busy&&isPlayerPriority(state)&&(
    picker.kind==='COMMAND'?player?.board.some(m=>m?.instanceId===picker.instanceId):
      player?.hand.some(c=>c.instanceId===picker.instanceId)));
  useEffect(()=>{if(picker&&!ready)cancel();},[picker,ready,cancel]);
  useEffect(()=>{
    const el=dialog.current;
    if(!ready||!el)return;
    if(typeof el.showModal==='function')el.showModal();
    else el.setAttribute('open','');
    return()=>{if(typeof el.close==='function')el.close();};
  },[ready]);
  useEffect(()=>setSelected([]),[picker]);
  if(!ready||!state||!picker||!player)return null;
  const card=getCardDef(picker.cardId);
  const fuel=picker.kind==='GRAVE'?getEmberSpiritFuel(state,'player'):[];
  const command=[
    t('ธงจักรพรรดิ: ฝ่ายเรา +3/+1 จนจบเทิร์น','Imperial standard: allies gain +3/+1 this turn'),
    t('กระแทกเพลิง: ทำ 4 ดาเมจใส่ฮีโร่ศัตรู','Ember strike: deal 4 damage to the enemy hero'),
    t('เรียกอัศวินเกราะลาวา (ไม่เปิด ETB)','Summon a Magma Plate Knight without ETB'),
  ];
  const paid=card.emberOverheat??0;
  const chosen=selected.filter(id=>fuel.some(c=>c.instanceId===id));
  return <dialog ref={dialog} aria-modal="true" aria-labelledby="ember-choice-title"
    onCancel={e=>{e.preventDefault();cancel();}}
    className="w-[calc(100%-1rem)] max-w-sm max-h-[85dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-orange-400 text-tavern-parchment p-4 backdrop:bg-black/75">
    <h2 id="ember-choice-title" className="font-display font-extrabold text-lg text-orange-200">{cardText(locale,card).name}</h2>
    {picker.kind==='OVERHEAT'&&<>
      <p className="my-2 text-sm">{t(`HP ${player.hero.hp} • Flame ${player.resources.RED} • เลือกจ่ายแบบเดียวเพื่อเปิด Overheat`,`HP ${player.hero.hp} • Flame ${player.resources.RED} • Choose one payment for Overheat.`)}</p>
      <div className="grid gap-2">
        <button className={choiceClass} disabled={player.hero.hp<=paid} onClick={()=>resolve(true)}>{t(`จ่าย ${paid} HP • เปิด Overheat`,`Pay ${paid} HP • Overheat`)}</button>
        <button className={choiceClass} disabled={card.id==='gbr-v2-red-073'||player.resources.RED<paid} onClick={()=>resolve('FLAME')}>{t(`จ่าย ${paid} Flame • เปิด Overheat`,`Pay ${paid} Flame • Overheat`)}</button>
        <button className={choiceClass} onClick={()=>resolve(false)}>{t('ร่ายปกติ ไม่เปิด Overheat','Cast normally without Overheat')}</button>
      </div>
    </>}
    {picker.kind==='GRAVE'&&<>
      <p className="my-2 text-sm">{t('เลือกครีเชอร์สีแดงในสุสานเราได้ไม่เกิน 5 ใบ นำออกจากเกมเพื่อลดค่าร่ายแดงใบละ 1','Exile up to five eligible Red creatures from your graveyard to reduce the Red cost by one each.')}</p>
      <p className="mb-2 text-sm" aria-live="polite">{t(`เลือก ${chosen.length}/5 • ลดมานาแดง ${chosen.length}`,`Selected ${chosen.length}/5 • Red discount ${chosen.length}`)}</p>
      <div className="grid gap-1 max-h-[42dvh] overflow-y-auto">
        {fuel.map(c=>{const isOn=chosen.includes(c.instanceId);return <button key={c.instanceId} aria-pressed={isOn}
          disabled={!isOn&&chosen.length>=5} className={`${choiceClass} ${isOn?'!bg-orange-300 text-black':''}`}
          onClick={()=>setSelected(isOn?chosen.filter(id=>id!==c.instanceId):[...chosen,c.instanceId])}>{cardText(locale,getCardDef(c.cardId)).name}</button>;})}
      </div>
      <button className={`${choiceClass} mt-2`}
        disabled={!canPlayCard(state,'player',picker.instanceId,picker.opts.xValue,picker.opts.slotIndex,chosen).valid}
        onClick={()=>resolve(chosen)}>{t('ยืนยันและร่าย','Confirm and cast')}</button>
    </>}
    {picker.kind==='COMMAND'&&<>
      <p className="my-2 text-sm">{t(`เลือกคำบัญชาหนึ่งอย่าง • ใช้ Flame ${player.hero.hp<=8?5:6}`,`Choose one command • Costs ${player.hero.hp<=8?5:6} Flame`)}</p>
      <div className="grid gap-2">{command.map((label,i)=><button key={label} className={choiceClass}
        disabled={!canActivateAbility(state,'player','MINION',picker.instanceId,picker.abilityId,i+1).valid}
        onClick={()=>resolve(i+1)}>{label}</button>)}</div>
    </>}
    <button onClick={cancel} autoFocus className="mt-3 w-full rounded-lg bg-stone-800 px-3 py-2">{t('ยกเลิก','Cancel')}</button>
  </dialog>;
}
