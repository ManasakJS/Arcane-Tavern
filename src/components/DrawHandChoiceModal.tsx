import {batchNineHandCards,isBatchNineHand} from '@/engine/batchNineChoices';
import {isMidasHandChoice,midasHandCandidates} from '@/engine/midas';
import {edenHandBounds,edenHandCandidates,isEdenHandChoice} from '@/engine/whiteEden';
import {endTurnDiscardCandidates,endTurnDiscardCount, getEndTurnHandLimit} from '@/engine/endTurnHandLimit';
import {grayDragonEyeCandidates,grayDragonEyesBounds} from '@/engine/grayDragonEyes';
import { useEffect, useRef, useState } from 'react';
import { getCardDef, type GameState } from '@/engine';
import { canChooseForgeDrill, getHandBurnSeconds } from '@/engine/handBurn';
import { cardText, useLocale } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';

export function DrawHandChoiceModal({ state }: { state: GameState }) {
  const { locale, t } = useLocale();
  const resolve = useGameStore((s) => s.resolveDrawHandChoice);
  const connection = useGameStore((s) => s.online.connectionStatus);
  const isOnline = useGameStore((s) => s.gameMode === 'ONLINE');
  const isAnimating = useGameStore((s) => s.isAnimating);
  const turnSecondsLeft = useGameStore((s) => s.turnSecondsLeft);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = modal.current;
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    };
  }, []);

  // A reconnect remounts the match view. On a transient network error, allow
  // another explicit submit if the server still holds this choice.
  useEffect(() => {
    if (!submitted) return;
    const reopen = window.setTimeout(() => setSubmitted(false), 3000);
    return () => window.clearTimeout(reopen);
  }, [submitted]);

  const pending = state.pendingDrawHandChoice;
  if (!pending) return null;

  const owner = pending.playerId === 'player';
  const dragon = pending.destination === 'GRAY_DRAGON_EYES';
  const endDiscard = pending.destination === 'END_TURN_DISCARD';
  const midas=isMidasHandChoice(pending.destination);
  const castle=pending.destination==='MIDAS_CASTLE';
  const midasCards=midas&&owner?midasHandCandidates(state,'player'):[];
  const eden=isEdenHandChoice(pending.destination)?pending.destination:undefined;
  const bounds=eden?edenHandBounds(state,'player',eden):undefined;
  const multi = dragon || endDiscard || midas || !!eden;
  const wanted = bounds ? bounds.max : dragon ? grayDragonEyesBounds(state.players.player)
    : endDiscard ? endTurnDiscardCount(state, 'player') : midas ? castle ? midasCards.length : Math.min(2,midasCards.length) : 1;
  const discard = pending.destination === 'DISCARD';
  const bury = pending.destination === 'BURY_CREATURE';
  const housekeeper = pending.destination === 'HOUSEKEEPER_BOTTOM';
  const train = pending.destination === 'FORGE_DRILL';
  const title = owner
    ? dragon ? t('ดวงตามังกรเวลา', 'Eyes of the Time Dragon')
    : endDiscard ? t('ทิ้งการ์ดก่อนจบเทิร์น', 'End of turn: discard cards')
    : midas ? castle ? t('เลือกก้อนทอง','Choose gold nuggets') : t('เลือกครีเชอร์ที่จะทิ้ง','Choose Creatures to discard')
    : eden==='EDEN_POT' ? t('เลือกเต้าหู้ใส่หม้อ','Choose tofu for the pot')
    : eden==='EDEN_DOUBLE' ? t('เลือกเมนูเต้าหู้ที่จะทำงานสองครั้ง','Choose a tofu dish to double')
    : eden==='EDEN_DISCARD' ? t('เลือกการ์ดที่จะทิ้ง','Choose cards to discard')
    : housekeeper ? t('แม่บ้านจัดการ์ดบนเด็ค', 'Housekeeper: Arrange the deck')
    : pending.destination==='BURY_SOUL'?t('เลือกการ์ด Soul Harvest ที่จะฝัง','Choose a Soul Harvest card to bury')
    : pending.destination==='BLUE_REPRICE'?t('เลือกการ์ดฟ้าที่จะลดค่าร่าย','Choose a blue card to discount')
    : bury ? t('เลือกครีเชอร์ที่จะฝัง','Choose a creature to bury')
    : train ? t('เลือกครีเชอร์บนมือเพื่อฝึกศึก', 'Choose a Creature in hand to train')
    : discard
      ? t('เลือกการ์ดที่จะทิ้ง', 'Choose a card to discard')
      : t('เลือกการ์ดที่จะวางใต้เด็ค', 'Choose a card to put on the bottom of your deck')
    : t('รอคู่ต่อสู้เลือกการ์ด', 'Waiting for opponent’s card choice');
  const hand = !owner ? [] : dragon ? grayDragonEyeCandidates(state,'player')
    : midas ? midasCards
    : eden ? edenHandCandidates(state,'player',eden)
    : endDiscard ? endTurnDiscardCandidates(state,'player')
    : isBatchNineHand(pending.destination)?batchNineHandCards(state,'player',pending.destination)
    : housekeeper ? state.players.player.deck.slice(0,3)
    : state.players.player.hand.filter(card => (!pending.eligibleInstanceIds||pending.eligibleInstanceIds.includes(card.instanceId))&&(!train || canChooseForgeDrill(card)) && (!bury || getCardDef(card.cardId).type==='CREATURE'));
  // A timed mark can remove a selected card while the clock continues.
  const eligibleSelected = selected.filter(id => hand.some(card => card.instanceId === id));
  const available = bounds ? eligibleSelected.length>=bounds.min&&eligibleSelected.length<=bounds.max : castle ? eligibleSelected.length >= Math.min(1,wanted) : eligibleSelected.length === wanted;
  const description = owner
    ? dragon ? t(`เลือก ${wanted} ใบขึ้นมือ ใบที่เหลือจะอยู่ตามลำดับเดิม (${eligibleSelected.length}/${wanted})`,
      `Choose ${wanted} to keep. The others stay in order. (${eligibleSelected.length}/${wanted})`)
    : endDiscard ? t(`เลือกทิ้ง ${wanted} ใบ ให้เหลือ ${getEndTurnHandLimit(state,'player')} ใบในมือ (${eligibleSelected.length}/${wanted})`,
      `Discard ${wanted} cards to keep ${getEndTurnHandLimit(state,'player')} in hand. (${eligibleSelected.length}/${wanted})`)
    : midas ? castle ? t('เลือกก้อนเล็ก 10% หรือก้อนใหญ่ 50% ต่อใบ','Small nuggets add 10%; large ones add 50% each.') : t('เลือกครีเชอร์ค่าร่ายไม่เกิน 3 ให้ครบสองใบ','Choose two creatures costing 3 or less.')
    : bounds ? t(`เลือก ${bounds.min===bounds.max?bounds.max:`${bounds.min}–${bounds.max}`} ใบ (${eligibleSelected.length}/${wanted})`,`Choose ${bounds.min===bounds.max?bounds.max:`${bounds.min}–${bounds.max}`} (${eligibleSelected.length}/${wanted})`)
    : housekeeper ? t('เลือก 1 ใบวางใต้เด็ค จาก 2 ใบที่เหลือ ใบค่าร่ายต่ำกว่าจะอยู่บนสุด',
      'Choose one card to put on the bottom. The cheaper of the remaining two goes on top.')
    : pending.destination==='BURY_SOUL'?t('ฝังใบที่เลือก แล้วสุ่มย้ายจากสุสานคู่ต่อสู้สูงสุด 3 ใบ','Bury your choice, then move up to three random cards from the opposing graveyard.')
    : pending.destination==='BLUE_REPRICE'?t('การ์ดที่เลือกค่าร่ายฟ้า −3 และการ์ดสุ่มใบอื่นค่าร่ายฟ้า +3','The chosen card costs 3 less blue mana; another random card costs 3 more.')
    : bury ? t('ส่งครีเชอร์ที่เลือกและโครงกระดูกสุสานอีก 3 ใบลงสุสาน','Send that creature and three Graveyard Skeletons to your graveyard.')
    : train
      ? t('ครีเชอร์ที่เลือกได้ +2 ATK และเสีย 1 HP ตอนลงสนาม ต้องเล่นภายใน 90 วินาทีของเทิร์นคุณ',
          'The chosen Creature enters with +2 ATK and −1 HP. Play it within 90 seconds of your own turns.')
    : discard
      ? t('เลือกการ์ด 1 ใบจากมือทั้งหมด การ์ดสะสมที่ทิ้งจะลงสุสาน', 'Choose a card from your entire hand. A discarded collectible card goes to the graveyard.')
      : t('เลือกการ์ด 1 ใบจากมือทั้งหมดเพื่อวางใต้เด็ค การ์ดจะไม่เข้าสุสาน', 'Choose one card from your entire hand to place at the bottom of your deck. It will not enter the graveyard.')
    : t('รอให้คู่ต่อสู้ตัดสินใจ แล้วเกมจะเล่นต่อ', 'Play resumes once your opponent chooses.');
  const seconds = isOnline ? turnSecondsLeft : Math.ceil(state.clock.turnRemainingMs / 1000);

  return (
    <dialog
      ref={modal}
      aria-labelledby="glojo-choice-title"
      aria-describedby="glojo-choice-copy"
      aria-modal="true"
      onCancel={(event) => event.preventDefault()}
      className="w-[calc(100%-1rem)] max-w-3xl max-h-[90dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-tavern-gold-bright text-tavern-parchment p-4 backdrop:bg-black/75"
    >
      <h2 id="glojo-choice-title" className="font-display font-extrabold text-lg text-tavern-gold-bright">{title}</h2>
      <p id="glojo-choice-copy" className="text-sm text-tavern-parchment/85 mt-1 mb-3">{description}</p>
      <p className="text-xs text-tavern-parchment/75 tabular-nums">{t('เวลาเหลือ', 'Time remaining')}: {seconds} {t('วินาที', 'sec')}</p>
      {owner && (
        <>
          <div className="flex flex-wrap justify-center gap-2 py-3">
            {hand.map((entry) => {
              const def = getCardDef(entry.cardId);
              const burnSeconds = getHandBurnSeconds(state, 'player', entry);
              return (
                <button
                  type="button"
                  key={entry.instanceId}
                  disabled={submitted}
                  onClick={() => setSelected(current => {
                    if (!multi) return [entry.instanceId];
                    const valid = current.filter(id => hand.some(card => card.instanceId === id));
                    return valid.includes(entry.instanceId) ? valid.filter(id=>id!==entry.instanceId)
                      : valid.length < wanted ? [...valid,entry.instanceId] : valid;
                  })}
                  aria-pressed={selected.includes(entry.instanceId)}
                  aria-label={cardText(locale, def).name}
                  className="relative rounded-xl text-left ring-offset-2 ring-offset-black focus-visible:ring-2 ring-amber-400 aria-pressed:ring-2"
                >
                  <CardView card={def} size="xs" selected={selected.includes(entry.instanceId)} paintedFrame />
                  {burnSeconds !== undefined && (
                    <span className="absolute top-7 right-1 rounded bg-rose-950/95 border border-rose-400 px-1 text-[10px] text-rose-100">
                      {t(`สลายใน ${burnSeconds} วิ (เทิร์นเรา)`, `Expires in ${burnSeconds}s (your turns)`)}
                    </span>
                  )}
                  {(entry.gbrRedExpiryTurn!==undefined||entry.gbrRedCommandMark) && (
                    <span className="absolute top-7 right-1 z-30 pointer-events-none rounded bg-rose-950/95 border border-rose-400 px-1 text-[10px] font-bold text-rose-100">
                      { entry.gbrRedCommandMark ? t('ถูกเผา • กำหนด '+(state.players.player.gbrRedCommandExpires??0)+' เทิร์น','Marked • '+(state.players.player.gbrRedCommandExpires??0)+' turns') : t('สลายใน '+Math.max(0,Math.ceil((entry.gbrRedExpiryTurn! - state.turnNumber)/2))+' เทิร์นเรา','Expires in '+Math.max(0,Math.ceil((entry.gbrRedExpiryTurn! - state.turnNumber)/2))+' owner turns') }
                    </span>
                  )}
                  {burnSeconds === undefined && entry.expiresAtTurn !== undefined && (
                    <span className="absolute top-7 right-1 rounded bg-rose-950/95 border border-rose-400 px-1 text-[10px] text-rose-100">
                      {t(
                        `สลายใน ${Math.max(0, entry.expiresAtTurn - state.turnNumber)} เทิร์น`,
                        `Expires in ${Math.max(0, entry.expiresAtTurn - state.turnNumber)} turns`,
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={!available || submitted || isAnimating || (isOnline && connection !== 'CONNECTED')}
            onClick={() => {
              if (!available) return;
              setSubmitted(true);
              resolve(multi ? eligibleSelected : eligibleSelected[0]!);
            }}
            className="sticky bottom-0 w-full sm:w-auto min-h-11 px-5 rounded-lg bg-amber-300 text-stone-950 font-bold disabled:opacity-45"
          >
            {submitted ? t('กำลังยืนยัน…', 'Confirming…') : t('ยืนยันการเลือก', 'Confirm choice')}
          </button>
        </>
      )}
    </dialog>
  );
}
