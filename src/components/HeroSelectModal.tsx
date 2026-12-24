import { cardText, useLocale } from '../i18n/Locale';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Play, Crown, Layers, Zap } from '@/components/ArcaneIcons';
import type { AiDifficulty, DeckPreset, ManaColor } from '@/engine/types';
import { getAllDecks, getCardDef, getColorDef } from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { HeroAvatarSvg } from './HeroAvatarSvg';
import { DeckBuilderModal } from './DeckBuilderModal';

interface HeroSelectModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmStart?: () => void;
}

const DeckMiniAvatars: React.FC<{ colors: readonly ManaColor[] }> = ({ colors }) => {
  const list = colors.length > 0 ? colors : (['WHITE'] as ManaColor[]);
  if (list.length === 1) {
    return <HeroAvatarSvg color={list[0]} size="md" />;
  }
  return (
    <div className="flex items-center -space-x-2.5 flex-shrink-0">
      <HeroAvatarSvg color={list[0]} size="sm" />
      <HeroAvatarSvg color={list[1]} size="sm" className="ring-2 ring-amber-300/70" />
    </div>
  );
};

export const HeroSelectModal: React.FC<HeroSelectModalProps> = ({
  open,
  onClose,
  onConfirmStart,
}) => {
  const { locale, t } = useLocale();
  const settings = useGameStore((s) => s.settings);
  const customDecks = useGameStore((s) => s.customDecks);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startMatch = useGameStore((s) => s.startMatch);

  const presetDecks = useMemo(() => getAllDecks(), []);
  const allDecks = useMemo(
    () => [...presetDecks, ...customDecks],
    [presetDecks, customDecks],
  );
  const monoDecks = useMemo(
    () => presetDecks.filter((d) => d.color !== 'MULTI'),
    [presetDecks],
  );
  const guildDecks = useMemo(
    () => presetDecks.filter((d) => d.color === 'MULTI'),
    [presetDecks],
  );

  const [selectedDeckId, setSelectedDeckId] = useState<string>(settings.playerDeckId);
  const [selectedAiDeckId, setSelectedAiDeckId] = useState<string>(settings.aiDeckId);
  const [selectedDifficulty, setSelectedDifficulty] = useState<AiDifficulty>(
    settings.aiDifficulty,
  );
  const [autoPick, setAutoPick] = useState<boolean>(settings.autoPickPrimaryMana);
  const [deckBuilderOpen, setDeckBuilderOpen] = useState(false);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setSelectedDeckId(settings.playerDeckId);
    setSelectedAiDeckId(settings.aiDeckId);
    setSelectedDifficulty(settings.aiDifficulty);
    setAutoPick(settings.autoPickPrimaryMana);
  }, [
    open,
    settings.playerDeckId,
    settings.aiDeckId,
    settings.aiDifficulty,
    settings.autoPickPrimaryMana,
  ]);

  useEffect(() => {
    if (!open || deckBuilderOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, deckBuilderOpen]);

  if (!open) return null;

  const handleStart = () => {
    updateSettings({
      playerDeckId: selectedDeckId,
      aiDeckId: selectedAiDeckId,
      aiDifficulty: selectedDifficulty,
      autoPickPrimaryMana: autoPick,
    });
    onClose();
    if (onConfirmStart) {
      onConfirmStart();
    } else {
      startMatch();
    }
  };

  const renderDeckCard = (deck: DeckPreset) => {
    const isSelected = deck.id === selectedDeckId;
    const legendaryId = deck.cardIds.find(
      (cid) => getCardDef(cid).rarity === 'LEGENDARY',
    );
    const legendaryCard = legendaryId ? getCardDef(legendaryId) : null;

    return (
      <button
        key={deck.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => setSelectedDeckId(deck.id)}
        className={`text-left p-3 rounded-2xl border-2 transition-all flex flex-col gap-2 ${
          isSelected
            ? 'border-tavern-gold-bright bg-tavern-wood-light/95 shadow-tavern-glow'
            : 'border-tavern-gold/30 bg-black/30 hover:border-tavern-gold/65'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <DeckMiniAvatars colors={deck.colors} />
          <div className="min-w-0">
            <div className="font-bold text-sm text-tavern-parchment truncate">
              {t(deck.name, deck.nameEn)}
            </div>
            <div className="text-[10.5px] font-display text-tavern-gold/85 truncate">
              {deck.colors.map((c) => getColorDef(c).nameEn).join(' / ') || 'Colorless'}
              {deck.isCustom ? ' • Custom' : ''}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-tavern-parchment/75 leading-snug line-clamp-2">
          {t(deck.description)}
        </p>

        {legendaryCard && (
          <div className="flex items-center gap-1 text-[10.5px] text-amber-300 font-semibold mt-auto">
            <Crown className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{t("ตำนาน:") + " "}{cardText(locale, legendaryCard).name}</span>
          </div>
        )}
      </button>
    );
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hero-select-title"
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-w-5xl w-full max-h-[92dvh] overflow-y-auto tavern-scroll rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tavern-gold/30 pb-3">
            <div>
              <h2
                id="hero-select-title"
                className="font-display font-extrabold text-2xl text-tavern-gold-bright"
              >{t("เลือกเด็คของคุณ (Choose Your Deck)")}</h2>
              <p className="text-xs text-tavern-parchment/75">{t("เลือกจาก 5 เด็คสีเดี่ยว, 5 เด็คกิลด์ผสม 2 สี หรือเด็คสร้างเองสำหรับแมตช์ถัดไป")}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDeckBuilderOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:brightness-110 border border-cyan-300/80 text-xs font-extrabold text-white"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{t("สร้างเด็คเอง (Deck Builder)")}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("ปิดหน้าต่างเลือกเด็ค")}
                className="p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {customDecks.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">{t("เด็คสร้างเอง (")}{customDecks.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {customDecks.map(renderDeckCard)}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-amber-300 uppercase tracking-wider">{t("5 เด็คสีเดี่ยว (Mono-Color)")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {monoDecks.map(renderDeckCard)}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-sky-300 uppercase tracking-wider">{t("5 เด็คกิลด์ผสม 2 สี (Dual-Color Guilds)")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {guildDecks.map(renderDeckCard)}
            </div>
          </div>

          {/* AI Opponent & Match Settings */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-tavern-gold/25">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="modal-ai-deck"
                  className="text-xs font-bold text-tavern-parchment/85"
                >{t("เด็ค AI:")}</label>
                <select
                  id="modal-ai-deck"
                  value={selectedAiDeckId}
                  onChange={(e) => setSelectedAiDeckId(e.target.value)}
                  className="rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-1.5 text-xs text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                >
                  <option value="random">{t("สุ่มต่างสี (Random)")}</option>
                  {allDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.isCustom ? `★ ${t(d.name, d.nameEn)}` : d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['normal', 'hard', 'master', 'nightmare'] as AiDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    aria-pressed={selectedDifficulty === diff}
                    onClick={() => setSelectedDifficulty(diff)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                      selectedDifficulty === diff
                        ? 'border-tavern-gold-bright bg-tavern-wood-light text-tavern-gold-bright'
                        : 'border-tavern-gold/25 bg-black/30 text-tavern-parchment/75'
                    }`}
                  >
                    {diff === 'normal'
                      ? 'Normal'
                      : diff === 'master'
                        ? t('มาสเตอร์', 'Master')
                        : diff === 'nightmare'
                          ? t('ฝันร้าย', 'Nightmare')
                          : 'Hard'}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 text-xs text-tavern-parchment/85 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPick}
                  onChange={(e) => setAutoPick(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400 rounded"
                />
                <Zap className="w-3.5 h-3.5 text-cyan-300" />
                <span>{t("Auto-Pick มานาสีหลัก")}</span>
              </label>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-tavern-wood border border-tavern-gold/40 text-xs font-bold text-tavern-parchment hover:brightness-110"
              >{t("ยกเลิก")}</button>
              <button
                type="button"
                onClick={handleStart}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 text-tavern-ink font-display font-extrabold text-sm border border-tavern-gold-bright flex items-center gap-1.5 shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{t("เริ่มแมตช์ใหม่")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <DeckBuilderModal
        open={deckBuilderOpen}
        onClose={() => setDeckBuilderOpen(false)}
        onSelectDeck={(deckId) => {
          setSelectedDeckId(deckId);
        }}
      />
    </>
  );
};
