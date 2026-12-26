import {FROST_AVATAR_RITUAL,FROST_ICE_KNIFE,getFrostAvatarOptions} from '@/engine/frostWave';
import { canUseLeviathanMask,leviathanQuota,LEVIATHAN_ID,LEVIATHAN_PIECES } from '@/engine/glojoConfirmed';
import { cardText, useLocale } from '../i18n/Locale';
import { ManaCrest } from './ManaCrest';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Minus, Plus, Sparkles, Moon } from '@/components/ArcaneIcons';
import type { CardEffect, GameState, ManaColor, ManaCost } from '@/engine/types';
import {
  canAffordManaCost,
  canActivateAbility,
  getCardDef,
  getColorDef,
  getEffectiveXCost,
  getMinimumX,
  withInstanceManaCost,
  MANA_COLOR_ORDER,
  spendManaAutoTap,
} from '@/engine/index';
import type { XPickerState } from '@/store/useGameStore';
import { ManaCostPips } from './CardView';

export interface XCostPickerModalProps {
  picker: XPickerState | null;
  gameState: GameState;
  onConfirm: (xValue: number) => void;
  onCancel: () => void;
}

const COLOR_BADGE_CLS: Record<ManaColor, string> = {
  YELLOW: 'border-yellow-200 bg-yellow-950/70 text-yellow-100',
  WHITE: 'border-slate-200 bg-slate-800/80 text-slate-100',
  BLUE: 'border-sky-300 bg-sky-950/70 text-sky-100',
  BLACK: 'border-purple-300 bg-purple-950/70 text-purple-100',
  RED: 'border-red-300 bg-red-950/70 text-red-100',
  GREEN: 'border-emerald-300 bg-emerald-950/70 text-emerald-100',
  GRAY: 'border-slate-400 bg-slate-900/80 text-slate-200',
};



function summarizeXEffects(effects: readonly CardEffect[], xValue: number, en: boolean): string[] {
  const lines: string[] = [];
  for (const eff of effects) {
    switch (eff.type) {
      case 'X_DAMAGE':
        lines.push(en ? `Deal ${eff.multiplier * xValue} damage (${eff.multiplier} × ${xValue})` : `สร้างความเสียหาย ${eff.multiplier * xValue} หน่วย (${eff.multiplier} × ${xValue})`);
        break;
      case 'X_GAIN_ARMOR':
        lines.push(en ? `Your hero gains ${eff.multiplier * xValue} Armor (${eff.multiplier} × ${xValue})` : `ฮีโร่ได้รับเกราะ +${eff.multiplier * xValue} (${eff.multiplier} × ${xValue})`);
        break;
      case 'X_BUFF_SELF':
        lines.push(
          en ? `Gain +${eff.attackPerX * xValue}/+${eff.healthPerX * xValue}${eff.temporary ? ' this turn' : ' permanently'}` : `ได้รับ +${eff.attackPerX * xValue}/+${eff.healthPerX * xValue}${
            eff.temporary ? ' เทิร์นนี้' : ' ถาวร'
          }`,
        );
        break;
      case 'MANA_SLINGSHOT':
        lines.push(en ? `Lose ${xValue} maximum blue mana; deal ${xValue} damage in random 1-point hits to enemy creatures.` : `ลดมานาฟ้าสูงสุด ${xValue} หน่วย และสุ่มยิงครีเชอร์ศัตรูทีละ 1 รวม ${xValue} หน่วย`);
        break;
      case 'ARCANE_SPHERE_DAMAGE':
        lines.push(en ? `Deal ${Math.floor(xValue / 2)} damage to all creatures` : `สร้างความเสียหาย ${Math.floor(xValue / 2)} แก่ครีเชอร์ทุกตัว`);
        break;
      case 'GAIN_X_GRAVE_RESOURCE':
        lines.push(en ? `Gain ${xValue} Water Drops` : `ได้รับหยดน้ำ ${xValue} หน่วย`);
        break;
      case 'X_DRAW': {
        const div = eff.divisor ?? 1;
        const drawn = Math.floor(xValue / div);
        lines.push(en ? `Draw ${drawn} card(s) (${xValue}${div > 1 ? ` ÷ ${div}` : ''})` : `จั่วการ์ด ${drawn} ใบ (${xValue}${div > 1 ? ` ÷ ${div}` : ''})`);
        break;
      }
      case 'HEAL_HERO':
        lines.push(en ? `Restore ${eff.amount} Life to your hero` : `ฟื้นฟู Life ฮีโร่ +${eff.amount}`);
        break;
      case 'GAIN_ARMOR':
        lines.push(en ? `Gain ${eff.amount} Armor` : `เพิ่มเกราะ +${eff.amount}`);
        break;
      case 'DRAW_CARDS':
        lines.push(en ? `Draw ${eff.count} card(s)` : `จั่วการ์ด +${eff.count} ใบ`);
        break;
      default:
        break;
    }
  }
  return lines;
}

export const XCostPickerModal: React.FC<XCostPickerModalProps> = ({
  picker,
  gameState,
  onConfirm,
  onCancel,
}) => {
  const { locale, t } = useLocale();
  const printed = picker?.mode === 'PLAY_CARD' ? getCardDef(picker.cardId) : undefined;
  const minX = printed?.xMustUseAllOf && picker ? picker.maxX : printed ? getMinimumX(printed.manaCost) : 0;
  const leviathanSource=picker?.cardId===LEVIATHAN_ID?gameState.players.player.board.find(m=>m?.instanceId===picker.instanceId)??undefined:undefined;
  const leviathanCount=leviathanQuota(leviathanSource);
  const [xValue, setXValue] = useState<number>(1);
  const [avatarCount,setAvatarCount] = useState(1);

  useEffect(() => {
    if (!picker) return;
    setAvatarCount(1);
    setXValue(picker.cardId===LEVIATHAN_ID&&leviathanCount===4?15:(getCardDef(picker.cardId).whiteAurelia||picker.cardId===LEVIATHAN_ID)?0:Math.max(minX,picker.maxX>=1?1:0));
  }, [picker, minX, leviathanCount]);

  useEffect(() => {
    if (!picker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      } else if (e.key === 'Enter' && picker.mode !== 'ABILITY_PAYMENT' && picker.cardId!==FROST_AVATAR_RITUAL) {
        if(picker.cardId===LEVIATHAN_ID && !canUseLeviathanMask(xValue,leviathanSource))return;
        if (xValue >= Math.max(minX,getCardDef(picker.cardId).whiteAurelia?1:0) && xValue <= picker.maxX) onConfirm(xValue);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picker, onCancel, onConfirm, xValue, minX, leviathanSource]);

  const hand = gameState.players.player.hand;
  const cardDef = useMemo(() => {
    if (!picker) return null;
    const printed = getCardDef(picker.cardId);
    return picker.mode === 'PLAY_CARD'
      ? withInstanceManaCost(printed, hand.find(card => card.instanceId === picker.instanceId), gameState, 'player')
      : printed;
  }, [picker, hand, gameState]);

  const activeAbility = useMemo(() => {
    if (!picker || !cardDef || picker.mode !== 'ACTIVATE_ABILITY') return null;
    return cardDef.activatedAbility ?? null;
  }, [picker, cardDef]);

  const baseCost: ManaCost | null = useMemo(() => {
    if (!cardDef || !picker) return null;
    if (picker.mode === 'ACTIVATE_ABILITY' && activeAbility) {
      return activeAbility.cost;
    }
    return cardDef.manaCost;
  }, [cardDef, picker, activeAbility]);

  const effectiveX = useMemo(() => {
    return cardDef ? getEffectiveXCost(gameState, cardDef, xValue) : xValue;
  }, [cardDef, picker, gameState, xValue]);

  const nightDiscount =
    picker &&
    gameState.timeOfDay === 'NIGHT' &&
    cardDef?.nightBonus?.xDiscount
      ? cardDef.nightBonus.xDiscount
      : 0;

  const autoTapPreview = useMemo(() => {
    if (!baseCost) return null;
    const paymentX = cardDef?.maxManaX || cardDef?.graveyardCardX ? 0 : effectiveX;
    const player = gameState.players.player;
    if (!canAffordManaCost(player.manaPool, baseCost, paymentX)) {
      return null;
    }
    try {
      return spendManaAutoTap(
        player.manaPool,
        player.tappedLands,
        baseCost,
        paymentX,
        player.deckColors,
      );
    } catch {
      return null;
    }
  }, [baseCost, cardDef?.maxManaX, cardDef?.graveyardCardX, effectiveX, gameState.players.player]);

  const effectLines = useMemo(() => {
    if (!cardDef || !picker) return [];
    const effects =
      picker.mode === 'ACTIVATE_ABILITY' && activeAbility
        ? activeAbility.effects
        : cardDef.effects;
    if (cardDef.graveyardCardX) return [t(`นำโครงกระดูกออก ${xValue} ตัว · สร้างความเสียหาย ${Math.floor(xValue/3)} หน่วย`,`Exile ${xValue} Skeletons · deal ${Math.floor(xValue/3)} damage`)];
    return summarizeXEffects(effects, xValue, locale === 'en');
  }, [cardDef, picker, activeAbility, xValue, locale, t]);

  if (!picker || !cardDef || !baseCost) return null;
  if(cardDef.id===FROST_AVATAR_RITUAL&&picker.mode==='PLAY_CARD'){
    const all=getFrostAvatarOptions(gameState,'player');
    const sizes=[...new Set(all.map(x=>Math.ceil(x/6)))];
    const options=all.filter(x=>Math.ceil(x/6)===avatarCount).map(x=>(x-1)%6+1);
    const x=(avatarCount-1)*6+xValue;
    return <div role="dialog" aria-modal="true" aria-label={t('เลือกร่างจำแลงน้ำ','Choose Water Avatars')} className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4">
      <div className="tavern-dialog w-full max-w-md rounded-2xl p-5 space-y-3">
        <h2>{t('เลือกร่างจำแลงน้ำ','Choose Water Avatars')}</h2>
        <div>{t('จำนวนร่าง · มานาฟ้าสูงสุดที่เสีย','Avatars · maximum blue mana lost')}</div>
        <div className="flex flex-wrap gap-2">{sizes.map(n=><button type="button" key={n} aria-pressed={avatarCount===n} onClick={()=>setAvatarCount(n)}
          className="min-h-11 rounded border px-3 aria-pressed:bg-cyan-900">{n} · {4*n}</button>)}</div>
        <div>{t('หยดน้ำที่ใช้ · HP ของแต่ละร่าง','Drops spent · HP of each avatar')}</div>
        <div className="flex flex-wrap gap-2">{options.map(n=><button type="button" key={n} aria-pressed={xValue===n} onClick={()=>setXValue(n)}
          className="min-h-11 rounded border px-3 aria-pressed:bg-cyan-900">{n}</button>)}</div>
        <div className="flex justify-between"><button type="button" onClick={onCancel} className="p-2">{t('ยกเลิก','Cancel')}</button>
          <button type="button" disabled={!all.includes(x)} onClick={()=>onConfirm(x)}
          className="rounded bg-cyan-400 px-4 py-2 text-black disabled:opacity-40">{t('ยืนยัน','Confirm')}</button></div>
      </div>
    </div>;
  }
  if(picker.mode==='PLAY_CARD'&&(cardDef.id==='manor-v2-022'||cardDef.id==='dec12-black-081'||cardDef.id==='manor-v2-010')){
    const items=cardDef.id==='manor-v2-010'?[[4,t('เลือด 4 · ดาเมจ 2 / ฮีล 1 ต่อ Mark','4 Blood · 2 damage / 1 heal per Mark')],[5,t('เลือด 5 · ดาเมจ 1 / ฮีล 2 ต่อ Mark','5 Blood · 1 damage / 2 heal per Mark')]]:cardDef.id==='manor-v2-022'?[[7,t('รับชุดและดาบ 2 ใบ','Two dress & sword cards')],[8,t('รับชุดเกราะ 2 ใบ','Two Armor cards')],[15,t('รับอย่างละ 1 ใบ','One of each')]]:[[4,t('เนื้อวัวและเป็ด','Beef and duck')],[5,t('เค้กและทาร์ทาร์','Cake and tartare')]];
    return <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/75 grid place-items-center p-4"><div className="tavern-dialog w-full max-w-sm rounded-xl p-4 space-y-3"><h2>{t('เลือกเมนูและค่าร่าย','Choose an option and cost')}</h2>{items.map(([n,label])=><button type="button" key={Number(n)} disabled={Number(n)>picker.maxX} onClick={()=>onConfirm(Number(n))} className="block w-full min-h-11 bg-violet-900 rounded disabled:opacity-40">{n} · {label}</button>)}<button type="button" className="min-h-11" onClick={onCancel}>{t('ยกเลิก','Cancel')}</button></div></div>;
  }
  if(cardDef.id==='w7-white-030'||cardDef.id==='w7-white-032'||(picker.mode==='PLAY_CARD'&&cardDef.effects.some(e=>e.type==='W7_RING'))){
    const judgment=cardDef.id==='w7-white-030';
    const options=judgment?[
      [t('Judgment 1 · ฮีลฮีโร่ 2','Judgment 1 · Heal hero 2'),1],
      [t('Judgment 2 · Tap และจั่ว 1','Judgment 2 · Tap and draw 1'),2],
      [t('Judgment 3 · นำออกจากเกม','Judgment 3 · Exile'),3],
    ]:[
      [t('Salvation · ฮีล 4 และลบสถานะ','Salvation · Heal 4 and cleanse'),1],
      [t('Revelation · ศัตรูทุกตัว Sin 2','Revelation · Mark all enemies with Sin 2'),2],
      [t('Ascension · Faith 5 และบัฟฝ่ายเรา','Ascension · Faith 5 and team buff'),3],
    ];
    return <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/75 grid place-items-center p-4">
      <div className="tavern-dialog w-full max-w-sm rounded-xl p-4 space-y-3">
        <h2>{judgment?'Judgment':'Chime 7'}</h2>
        {options.map(([label,value])=><button key={Number(value)} type="button" disabled={judgment&&!gameState.players.ai.board.some(m=>m&&!m.diveState&&(m.w7Sin??0)>=Number(value))} onClick={()=>onConfirm(Number(value))} className="w-full min-h-11 bg-amber-300 rounded text-black font-bold disabled:opacity-40">{label}</button>)}
        <button type="button" onClick={onCancel}>{t('ยกเลิก','Cancel')}</button>
      </div>
    </div>;
  }
  if (cardDef.id===LEVIATHAN_ID && picker.mode==='ACTIVATE_ABILITY') {
    return <div role="dialog" aria-modal="true" aria-label={t('เลือกคอมโบเลวีอาธาน','Choose Leviathan spells')} className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4">
      <div className="tavern-dialog w-full max-w-md rounded-2xl p-5 space-y-3">
        <h2>{t(`เลือกเวทเลวีอาธาน ${leviathanCount} ใบ`,`Choose ${leviathanCount} Leviathan spell(s)`)} · {t('มานาฟ้า','Blue mana')} {leviathanCount===4?0:leviathanCount===2?4:8}</h2>
        {LEVIATHAN_PIECES.map((id,i)=><button key={id} type="button" aria-pressed={Boolean(xValue&(1<<i))}
         disabled={leviathanCount===4||canUseLeviathanMask(xValue,leviathanSource)&&!(xValue&(1<<i))} onClick={()=>setXValue(xValue^(1<<i))}
         className="block w-full rounded border p-2 text-left aria-pressed:bg-cyan-900 disabled:opacity-40">{cardText(locale,getCardDef(id)).name}</button>)}
        <button type="button" onClick={onCancel}>{t('ยกเลิก','Cancel')}</button>{' '}
        <button type="button" disabled={!canUseLeviathanMask(xValue,leviathanSource)} onClick={()=>onConfirm(xValue)} className="rounded bg-cyan-400 px-3 py-2 text-black disabled:opacity-40">{t('ยืนยัน','Confirm')}</button>
      </div>
    </div>;
  }
  if (cardDef.whiteAurelia && picker.mode==='ACTIVATE_ABILITY') {
    const mask=gameState.players.player.board.find(m=>m?.instanceId===picker.instanceId)?.whiteAureliaMask??0;
    return <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl tavern-dialog tavern-wood-bg p-5 space-y-3">
        <h2 className="font-bold">{t('เลือกพรที่จะแลกหรือคืน','Choose crests to swap or restore')}</h2>
        {[[1,'Flying','+6/+6'],[2,'Vigilance','Reach · Armor Pierce · First Strike'],[4,'Lifelink','Trample · Untiring']].map(([b,k,bonus])=>{
          const bit=Number(b);return <label key={bit} className="flex gap-2 min-h-11 items-center">
            <input type="checkbox" checked={!!(xValue&bit)} onChange={()=>setXValue(old=>old^bit)}/>
            <span>{mask&bit?t('คืน (Tap)','Restore (Tap)'):t('แลก','Swap')} {k} · {bonus}</span>
          </label>;
        })}
        <div className="flex gap-2"><button type="button" onClick={onCancel}>{t('ยกเลิก','Cancel')}</button>
          <button type="button" className="rounded bg-amber-400 text-black px-4 py-2 disabled:opacity-50" disabled={!xValue||!canActivateAbility(gameState,'player','MINION',picker.instanceId,cardDef.activatedAbility!.id,xValue).valid} onClick={()=>onConfirm(xValue)}>{t('ยืนยัน','Confirm')}</button></div>
      </div>
    </div>;
  }
  if (picker.mode === 'ABILITY_PAYMENT' && picker.sourceKind && picker.abilityId) {
    const {sourceKind, instanceId, abilityId} = picker;
    return <div role="dialog" aria-modal="true" aria-labelledby="ability-cost-picker-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl tavern-dialog tavern-wood-bg border-2 border-cyan-300/80 p-5 space-y-4">
        <h2 id="ability-cost-picker-title" className="font-display font-bold text-tavern-gold-bright">
          {t('เลือกรูปแบบการจ่าย','Choose a payment option')} · {cardText(locale,cardDef).name}
        </h2>
        {cardDef.activatedAbility?.paymentOptions?.map((option,index) => {
          const legal = canActivateAbility(gameState,'player',sourceKind,instanceId,abilityId,0,option.mode).valid;
          const generated = option.effects.find(e=>e.type==='ADD_GENERATED_CARD_TO_HAND');
          const count = generated?.count ?? 0;
          const label = option.mode === 'MAX_MANA'
            ? t(`ลดมานาฟ้าสูงสุด ${option.amount} หน่วย`,`Lose ${option.amount} maximum blue mana`)
            : t(`จ่ายมานาฟ้า ${option.amount} หน่วย`,`Spend ${option.amount} blue mana`);
          return <button key={option.mode} type="button" disabled={!legal} onClick={()=>onConfirm(index)}
            className="block w-full p-3 rounded-lg text-left border border-cyan-300/60 text-cyan-100 disabled:opacity-35">
            <strong>{label}</strong> · {generated?.cardId===FROST_ICE_KNIFE?t(`รับมีดน้ำแข็งบิน ${count} ใบ`,`Create ${count} Flying Frost Knives`):t(`รับมีดน้ำบิน ${count} ใบ`,`Create ${count} Water Blades`)}
          </button>;
        })}
        <button type="button" onClick={onCancel} className="p-2 text-tavern-parchment">{t('ยกเลิก','Cancel')}</button>
      </div>
    </div>;
  }

  const maxX = Math.max(0, picker.maxX);
  const clampedX = Math.max(minX, Math.min(maxX, xValue));

  const quickButtons: number[] = [];
  if (maxX <= 8) {
    for (let i = minX; i <= maxX; i++) quickButtons.push(i);
  } else {
    quickButtons.push(minX, 1, 2, 3, 4, 5, Math.floor(maxX / 2), maxX);
  }
  const uniqueQuickButtons = Array.from(new Set(quickButtons)).filter(n => n >= minX && n <= maxX).sort((a, b) => a - b);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="x-cost-picker-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="max-w-md w-full rounded-3xl tavern-dialog tavern-wood-bg border-2 border-cyan-300/80 shadow-[0_24px_60px_rgba(0,0,0,0.9)] p-5 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-tavern-gold/30 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-300" />
              <h2
                id="x-cost-picker-title"
                className="font-display font-extrabold text-lg text-tavern-gold-bright"
              >
                {t("กำหนดค่า X —")}{' '}{activeAbility ? t(activeAbility.name) : cardText(locale, cardDef).name}
              </h2>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[11px] text-tavern-parchment/75">{t("ค่าร่ายพื้นฐาน:")}</span>
              <ManaCostPips manaCost={baseCost} size="sm" />
              {nightDiscount > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-950/90 border border-indigo-400/60 text-[10px] font-bold text-indigo-200">
                  <Moon className="w-2.5 h-2.5" />{t("ลด X -")}{nightDiscount}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t("ยกเลิกการเลือกค่า X")}
            className="p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* X Value Stepper + Slider */}
        <div className="rounded-2xl bg-black/35 border border-cyan-400/35 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-tavern-parchment/85">{t("เลือกค่า X (สูงสุด") + " "}{maxX})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setXValue((v) => Math.max(minX, v - 1))}
                disabled={clampedX <= minX}
                aria-label={t("ลดค่า X")}
                className="w-8 h-8 rounded-lg bg-tavern-wood-light border border-tavern-gold/45 flex items-center justify-center text-tavern-parchment disabled:opacity-35 hover:border-cyan-300"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-[44px] text-center font-display font-black text-2xl text-cyan-300 tabular-nums">
                {clampedX}
              </span>
              <button
                type="button"
                onClick={() => setXValue((v) => Math.min(maxX, v + 1))}
                disabled={clampedX >= maxX}
                aria-label={t("เพิ่มค่า X")}
                className="w-8 h-8 rounded-lg bg-tavern-wood-light border border-tavern-gold/45 flex items-center justify-center text-tavern-parchment disabled:opacity-35 hover:border-cyan-300"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <input
            type="range"
            min={minX}
            max={maxX}
            step={1}
            value={clampedX}
            onChange={(e) => setXValue(Number(e.target.value))}
            aria-label={t("สไลเดอร์กำหนดค่า X")}
            className="w-full accent-cyan-400 cursor-pointer"
          />

          {/* Quick-Select Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {uniqueQuickButtons.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setXValue(val)}
                className={`px-2.5 py-1 rounded-lg border font-display font-bold text-xs transition-all tabular-nums ${
                  clampedX === val
                    ? 'bg-cyan-500 text-slate-950 border-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.65)]'
                    : 'bg-tavern-wood/80 text-tavern-parchment border-tavern-gold/30 hover:border-cyan-300/70'
                }`}
              >
                X={val}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-Pay Mana Preview */}
        <div className="rounded-2xl bg-black/30 border border-tavern-gold/30 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-tavern-gold-bright">{t("มานาที่จะถูกใช้งาน (Auto-Pay)")}</span>
            <span className="font-display font-bold text-sky-200 tabular-nums">{t("รวม") + " "}{autoTapPreview?.totalSpent ?? 0}{" " + t("มานา")}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {MANA_COLOR_ORDER.map((color) => {
              const spentAmt = autoTapPreview?.spent[color] ?? 0;
              if (spentAmt <= 0) return null;
              const def = getColorDef(color);
              return (
                <div
                  key={color}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border text-xs font-bold ${COLOR_BADGE_CLS[color]}`}
                >
                  <ManaCrest color={color} className="w-5 h-5" />
                  <span>{def.nameEn}</span>
                  <span className="font-display font-black">×{spentAmt}</span>
                </div>
              );
            })}
            {autoTapPreview && autoTapPreview.totalSpent === 0 && (
              <span className="text-[11px] text-tavern-parchment/70">{t("ไม่ต้องใช้มานาเพิ่มเติม (0 มานา)")}</span>
            )}
          </div>
        </div>

        {/* Dynamic Effect Preview */}
        <div className="rounded-2xl bg-emerald-950/30 border border-emerald-400/35 p-3 space-y-1">
          <div className="text-xs font-bold text-emerald-300">{t("ผลลัพธ์เมื่อ X =") + " "}{clampedX}</div>
          {effectLines.length > 0 ? (
            <ul className="text-xs text-tavern-parchment/90 space-y-0.5 list-disc list-inside">
              {effectLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-tavern-parchment/80">
              {activeAbility ? t(activeAbility.description) : cardText(locale, cardDef).description}
            </p>
          )}
        </div>

        {/* Confirm / Cancel Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-tavern-wood border border-tavern-gold/40 text-xs font-bold text-tavern-parchment hover:brightness-110"
          >{t("ยกเลิก")}</button>
          <button
            type="button"
            disabled={!autoTapPreview || maxX < minX}
            onClick={() => onConfirm(clampedX)}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-400 to-amber-300 hover:brightness-110 disabled:opacity-40 text-slate-950 font-display font-extrabold text-sm border border-white shadow-[0_6px_20px_rgba(34,211,238,0.45)]"
          >{t("ยืนยันจ่าย X =") + " "}{clampedX}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
