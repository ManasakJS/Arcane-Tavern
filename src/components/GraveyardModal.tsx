import {withMidasCoatingCost} from '@/engine/mana';
import {GIANT_PANSA,PANSA_SEED,PANSA_GROWTH} from '@/engine/pansaGrove';
import {harvestCastLimit} from '@/engine/batchNineteen';
import { canCastSoulHarvest } from '@/engine/validation';
import { getSoulHarvestProgress, soulHarvestThreshold } from '@/engine/soulHarvest';
import { findCardDef } from '@/engine/cardRegistry';
import { useLocale } from '../i18n/Locale';
import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Skull, X } from '@/components/ArcaneIcons';
import type { GameState, PlayerId } from '@/engine/types';
import { getCardDef } from '@/engine';
import { CardView } from './CardView';
import {useGameStore} from '@/store/useGameStore';

export interface GraveyardModalProps {
  playerId: PlayerId | null;
  gameState: GameState;
  onClose: () => void;
  onSoulHarvest?: (instanceId: string) => void;
}

export const GraveyardModal: React.FC<GraveyardModalProps> = ({
  playerId,
  gameState,
  onClose,
  onSoulHarvest,
}) => {
  const { t } = useLocale();
  const setInspectedCard=useGameStore(s=>s.setInspectedCard);
  useEffect(() => {
    if (!playerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !useGameStore.getState().inspectedCard) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playerId, onClose]);

  if (!playerId) return null;

  const graveyard = gameState.players[playerId].graveyard;
  const ordered = [...graveyard].reverse();
  const creatureCount = graveyard.filter((c) => getCardDef(c.cardId).type === 'CREATURE').length;

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="graveyard-modal-title"
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-4xl max-h-[82vh] rounded-3xl tavern-dialog tavern-wood-bg border-2 border-purple-400/70 shadow-[0_24px_64px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-tavern-gold/30 bg-black/35 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-950/90 border border-purple-400/70 flex items-center justify-center text-purple-200">
                <Skull className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="graveyard-modal-title"
                  className="font-display font-extrabold text-base sm:text-lg text-tavern-gold-bright"
                >
                  {playerId === 'player' ? t("สุสานของคุณ (Your Graveyard)") : t("สุสานคู่ต่อสู้ (AI Graveyard)")}
                </h2>
                <p className="text-xs text-tavern-parchment/75">{t("ทั้งหมด") + " "}{graveyard.length}{" " + t("ใบ • ครีเจอร์") + " "}{creatureCount}{" " + t("ตัว")}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t("ปิดหน้าต่างสุสาน")}
              className="p-2 rounded-xl bg-stone-900/80 border border-tavern-gold/40 text-tavern-parchment hover:border-tavern-gold-bright hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Card Grid */}
          <div className="flex-1 overflow-y-auto tavern-scroll p-5">
            {ordered.length === 0 ? (
              <div className="py-16 text-center text-sm text-tavern-parchment/60 italic">{t("ยังไม่มีการ์ดในสุสาน")}</div>
            ) : (
              <div className="flex flex-wrap items-start justify-center gap-4">
                {ordered.map((cardInst, idx) => {
                  const progress = playerId === 'player' && (cardInst.graveyardOriginalOwnerId ?? playerId) === playerId
                    ? getSoulHarvestProgress(cardInst, soulHarvestThreshold(findCardDef)) : undefined;
                  const castsLeft=harvestCastLimit(cardInst.cardId)-(cardInst.soulHarvestRecasts??0);
                  const corpsecraft=playerId==='player'?(findCardDef(cardInst.cardId)?.corpsecraftRecast??0):0;
                  const isPansa=playerId==='player'&&cardInst.cardId===GIANT_PANSA;
                  const castable = !!onSoulHarvest && (!!progress?.ready||corpsecraft>0||isPansa) &&
                    canCastSoulHarvest(gameState,'player',cardInst.instanceId);
                  return (
                  <div key={cardInst.instanceId} className="relative flex flex-col items-center gap-1">
                    <button type="button" aria-label={t('อ่านรายละเอียด '+getCardDef(cardInst.cardId).name,'Inspect '+getCardDef(cardInst.cardId).nameEn)} onClick={()=>setInspectedCard({source:'GRAVEYARD',instanceId:cardInst.instanceId,cardId:cardInst.cardId,ownerId:playerId})} className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-tavern-gold cursor-pointer">
                      <CardView card={withMidasCoatingCost(getCardDef(cardInst.cardId),cardInst)} size="md" paintedFrame={!!findCardDef(cardInst.cardId)?.soulHarvestThreshold||corpsecraft>0||cardInst.cardId===PANSA_SEED||cardInst.cardId===GIANT_PANSA} />
                    </button>
                    <span className="text-[10px] font-bold text-purple-200/80">
                      #{ordered.length - idx}
                    </span>
                    {cardInst.cardId===PANSA_SEED && <span className="text-xs text-lime-100">{t('เติบโต','Growth')} {cardInst.pansaGrowth??0}/{PANSA_GROWTH}</span>}
                    {(progress||corpsecraft>0||isPansa) && <>
                      <span aria-live="polite" className="text-xs font-semibold text-purple-100">
                        {progress?`Soul Harvest ${progress.souls}/${progress.required}`:isPansa?t('มานาเขียว 12','12 Green mana'):`Corpsecraft (${corpsecraft})`}
                        {progress && harvestCastLimit(cardInst.cardId)>1 && ` • ${t(`เหลือ ${castsLeft} ครั้ง`,`${castsLeft} casts left`)}`}
                      </span>
                      <button type="button" disabled={!castable}
                        onClick={() => onSoulHarvest?.(cardInst.instanceId)}
                        aria-label={t('ร่าย ' + getCardDef(cardInst.cardId).name + ' จากสุสาน', 'Cast ' + getCardDef(cardInst.cardId).nameEn + ' from graveyard')}
                        className="min-h-10 rounded-lg border border-purple-300/60 bg-purple-950 px-3 text-xs font-bold text-white hover:bg-purple-800 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                        {t('ร่ายจากสุสาน','Cast from graveyard')}
                      </button>
                    </>}
                  </div>
                );})}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
