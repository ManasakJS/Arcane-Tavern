import {useEffect, useRef, useState} from 'react';
import {getBoardKeepChoiceBounds, getBoardKeepChoiceCandidates, getCardDef, getEffectiveCreatureStats, getRevivalCandidates, type GameState} from '@/engine';
import {cardText, useLocale} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {CardView} from './CardView';

export function BoardKeepChoiceModal({state}: {state: GameState}) {
  const {locale,t} = useLocale();
  const confirm = useGameStore(s => s.resolveBoardKeepChoice);
  const isOnline = useGameStore(s => s.gameMode === 'ONLINE');
  const ready = useGameStore(s => !s.isAnimating && (s.gameMode !== 'ONLINE' || s.online.connectionStatus === 'CONNECTED'));
  const serverSeconds = useGameStore(s => s.turnSecondsLeft);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open','');
    return () => {
      if (typeof node.close === 'function') node.close();
      else node.removeAttribute('open');
    };
  }, []);
  useEffect(() => {
    if (!submitted) return;
    const retry = window.setTimeout(() => setSubmitted(false), 3000);
    return () => window.clearTimeout(retry);
  }, [submitted]);

  const pending = state.pendingBoardKeepChoice;
  if (!pending) return null;
  const mine = pending.playerId === 'player';
  const {min,max} = getBoardKeepChoiceBounds(state,'player');
  const candidates = mine ? getBoardKeepChoiceCandidates(state,'player') : [];
  const revived = mine && pending.outcome === 'REVIVE' ? getRevivalCandidates(state,'player') : [];
  const title = pending.outcome === 'REVIVE' ? t('เลือกครีเชอร์จากสุสาน','Choose a creature to revive')
    : pending.outcome === 'BOTTOM_ORDER' ? t('เรียงการ์ดใต้เด็ค', 'Order cards at the bottom of your deck')
    : pending.outcome === 'BOTTOM_SELECTED' ? t('เลือกครีเชอร์ส่งใต้เด็ค','Choose a creature to put under your deck')
    : pending.outcome === 'BOUNCE_HIGHEST' ? t('เลือกครีเชอร์กลับขึ้นมือ','Choose a creature to return to your hand')
    : pending.outcome === 'DAMAGE_UNSELECTED' ? t('เลือกครีเชอร์ที่จะกันดาเมจ','Choose a creature to protect')
    : t('เลือกครีเชอร์ที่จะเก็บไว้','Choose creatures to keep');
  const seconds = isOnline ? serverSeconds : Math.ceil(state.clock.turnRemainingMs / 1000);
  return <dialog ref={dialog} aria-labelledby="board-keep-title" aria-modal="true"
    onCancel={e => e.preventDefault()}
    className="w-[calc(100%-1rem)] max-w-4xl max-h-[90dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-tavern-gold-bright text-tavern-parchment p-4 backdrop:bg-black/75">
    <h2 id="board-keep-title" className="font-display font-extrabold text-lg text-tavern-gold-bright">
      {mine ? title :
        t('รออีกฝ่ายเลือกครีเชอร์', 'Waiting for the other side to choose')}
    </h2>
    <p className="text-sm mt-1 mb-2">{pending.outcome === 'REVIVE' ? t('คืนครีเชอร์ลงช่องว่างโดยไม่เปิด ETB','Return a creature to a free slot without triggering ETB.')
      : pending.outcome === 'BOTTOM_ORDER' ? t('คลิกตามลำดับที่ต้องการจั่วเจอ (ใบแรกอยู่ด้านบนของกลุ่มที่ส่งใต้เด็ค)','Select in the order you want to draw them (first comes first).')
      : pending.outcome === 'BOTTOM_SELECTED' ? t('เลือกครีเชอร์ ATK ตั้งแต่ 4 ขึ้นไป','Choose a creature with at least 4 ATK.')
      : pending.outcome === 'BOUNCE_HIGHEST' ? t('เลือกจากครีเชอร์ที่ไม่ใช่โทเคนและมี ATK สูงที่สุด','Choose among your highest-ATK non-token creatures.')
      : pending.outcome === 'DAMAGE_UNSELECTED' ? t('ครีเชอร์ตัวอื่นทั้งสองฝั่งรับดาเมจ 3','All other creatures on both sides take 3 damage.')
      : pending.outcome === 'DESTROY'
      ? t('เมื่อทั้งสองฝั่งเลือกแล้ว ครีเชอร์ที่ไม่ได้เลือกจะถูกทำลายพร้อมกัน', 'After both sides choose, all unselected creatures are destroyed together.')
      : pending.outcome === 'PHASE'
        ? t('ครีเชอร์ที่ไม่ได้เลือกจะออกจากสนามชั่วคราวพร้อมกัน แล้วคืนเมื่อเริ่มเทิร์นถัดไปของเจ้าของ', 'Unselected creatures phase out together and return at the start of their owners’ next turns.')
      : t('เมื่อทั้งสองฝั่งเลือกแล้ว ครีเชอร์ที่ไม่ได้เลือกจะกลับมือเจ้าของพร้อมกัน', 'After both sides choose, all unselected creatures return to their owners’ hands together.')}</p>
    <p className="text-xs tabular-nums">{t('เวลาเหลือ','Time remaining')}: {seconds} {t('วินาที','sec')}</p>
    {mine && <>
      <p className="text-sm mt-2">{min === max
        ? t(`เลือก ${max} ตัว`, `Choose exactly ${max}`)
        : t(`เลือกได้สูงสุด ${max} ตัว`, `Choose up to ${max}`)} · {selected.length}/{max}</p>
      <div className="flex flex-wrap gap-2 justify-center my-3">
        {revived.map(card => {
          const def = getCardDef(card.cardId);
          const chosen = selected.includes(card.instanceId);
          return <button type="button" key={card.instanceId} disabled={submitted}
            aria-pressed={chosen} aria-label={cardText(locale,def).name}
            onClick={() => setSelected(chosen ? [] : [card.instanceId])}>
            <CardView card={def} size="xs" selected={chosen}/>
          </button>;
        })}
        {(pending.outcome === 'REVIVE' ? [] : candidates).map(minion => {
          const def = getCardDef(minion.cardId);
          const stats = getEffectiveCreatureStats(state,minion);
          const kept = selected.includes(minion.instanceId);
          return <button type="button" key={minion.instanceId}
            disabled={submitted || (!kept && selected.length >= max)} aria-pressed={kept}
            aria-label={`${cardText(locale,def).name} #${minion.slotIndex+1}, ${stats.attack}/${stats.health}`}
            className="relative rounded-xl ring-offset-black ring-offset-2 ring-amber-400 focus-visible:ring-2 aria-pressed:ring-2 disabled:opacity-45"
            onClick={() => setSelected(current => kept ? current.filter(id => id !== minion.instanceId) : [...current,minion.instanceId])}>
            <CardView card={def} size="xs" selected={kept}/>
            <span className="absolute bottom-1 left-1 right-1 bg-black/90 rounded text-[10px]">{pending.outcome === 'BOTTOM_ORDER' && kept ? `(${selected.indexOf(minion.instanceId)+1}) ` : ''}#{minion.slotIndex+1} · {stats.attack}/{stats.health}{stats.armor > 0 ? ` · ⛨ ${stats.armor}` : ''}</span>
          </button>;
        })}
      </div>
      <button type="button" disabled={!ready || submitted || selected.length < min || selected.length > max}
        className="w-full sm:w-auto min-h-11 px-5 rounded-lg bg-amber-300 text-stone-950 font-bold disabled:opacity-45"
        onClick={() => {setSubmitted(true);confirm(selected);}}>
        {submitted ? t('กำลังยืนยัน…','Confirming…') : t('ยืนยันการเลือก','Confirm choice')}
      </button>
    </>}
  </dialog>;
}
