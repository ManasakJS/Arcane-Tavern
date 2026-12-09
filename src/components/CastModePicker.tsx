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
      </div>
    </dialog>
  );
}
