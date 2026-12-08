import React, { useEffect, useRef, useState } from 'react';
import { X, Play, Crown } from 'lucide-react';
import type { ManaColor } from '@/engine/types';
import { getAllColors, getCardDef, getDeckPreset } from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { HeroAvatarSvg } from './HeroAvatarSvg';

interface HeroSelectModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmStart?: () => void;
}

export const HeroSelectModal: React.FC<HeroSelectModalProps> = ({
  open,
  onClose,
  onConfirmStart,
}) => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startMatch = useGameStore((s) => s.startMatch);

  const colors = getAllColors();
  const [selectedColor, setSelectedColor] = useState<ManaColor>(settings.playerColor);
  const [selectedAiColor, setSelectedAiColor] = useState<ManaColor | 'random'>(
    settings.aiColor,
  );

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setSelectedColor(settings.playerColor);
    setSelectedAiColor(settings.aiColor);
  }, [open, settings.playerColor, settings.aiColor]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const handleStart = () => {
    updateSettings({
      playerColor: selectedColor,
      aiColor: selectedAiColor,
    });
    onClose();
    if (onConfirmStart) {
      onConfirmStart();
    } else {
      startMatch();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-select-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-4xl w-full max-h-[90vh] overflow-y-auto tavern-scroll rounded-3xl tavern-wood-bg border-2 border-tavern-gold-bright p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between border-b border-tavern-gold/30 pb-3">
          <div>
            <h2 id="hero-select-title" className="font-display font-extrabold text-2xl text-tavern-gold-bright">
              เลือกสีพลังของคุณ (Choose Your Color)
            </h2>
            <p className="text-xs text-tavern-parchment/75">
              เลือก 1 ใน 5 สีพลังและคู่ต่อสู้ AI สำหรับแมตช์ถัดไป
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างเลือกสี"
            className="p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 5 Mana Color Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {colors.map((c) => {
            const isSelected = c.id === selectedColor;
            const deck = getDeckPreset(c.starterDeckId);
            const legendaryId = deck.cardIds.find(
              (cid) => getCardDef(cid).rarity === 'LEGENDARY',
            );
            const legendaryCard = legendaryId ? getCardDef(legendaryId) : null;

            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedColor(c.id)}
                className={`text-left p-3 rounded-2xl border-2 transition-all flex flex-col gap-2 ${
                  isSelected
                    ? 'border-tavern-gold-bright bg-tavern-wood-light/95 shadow-tavern-glow'
                    : 'border-tavern-gold/30 bg-black/30 hover:border-tavern-gold/65'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <HeroAvatarSvg color={c.id} size="md" />
                  <div className="min-w-0">
                    <div className="font-bold text-base text-tavern-parchment truncate">
                      {c.name}
                    </div>
                    <div className="text-[11px] font-display text-tavern-gold/85">
                      {c.nameEn}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-tavern-parchment/75 leading-snug">
                  {c.subtitle}
                </p>

                {legendaryCard && (
                  <div className="flex items-center gap-1 text-[11px] text-amber-300 font-semibold mt-auto">
                    <Crown className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">ตำนาน: {legendaryCard.name}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* AI Opponent Color Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-tavern-gold/25">
          <div className="flex items-center gap-2">
            <label htmlFor="modal-ai-color" className="text-xs font-bold text-tavern-parchment/85">
              สีพลังคู่ต่อสู้ AI:
            </label>
            <select
              id="modal-ai-color"
              value={selectedAiColor}
              onChange={(e) => setSelectedAiColor(e.target.value as ManaColor | 'random')}
              className="rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-1.5 text-xs text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
            >
              <option value="random">สุ่มต่างสี (Random)</option>
              {colors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.aiTitle} ({c.nameEn})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-tavern-wood border border-tavern-gold/40 text-xs font-bold text-tavern-parchment hover:brightness-110"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleStart}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 text-tavern-ink font-display font-extrabold text-sm border border-tavern-gold-bright flex items-center gap-1.5 shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>เริ่มแมตช์ใหม่</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
