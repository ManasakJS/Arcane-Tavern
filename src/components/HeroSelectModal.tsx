import React, { useEffect, useState } from 'react';
import { X, Play, Sparkles, Shield, Flame, Sun } from 'lucide-react';
import type { HeroClass } from '@/engine/types';
import { getAllHeroClasses, getCardDef, getDeckPreset } from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { HeroAvatarSvg } from './HeroAvatarSvg';

interface HeroSelectModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmStart?: () => void;
}

const CLASS_ICON: Record<HeroClass, React.ReactNode> = {
  MAGE: <Flame className="w-3.5 h-3.5 text-orange-300" />,
  WARRIOR: <Shield className="w-3.5 h-3.5 text-amber-300" />,
  PRIEST: <Sun className="w-3.5 h-3.5 text-yellow-200" />,
};

export const HeroSelectModal: React.FC<HeroSelectModalProps> = ({
  open,
  onClose,
  onConfirmStart,
}) => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startMatch = useGameStore((s) => s.startMatch);

  const heroClasses = getAllHeroClasses();
  const [selectedClass, setSelectedClass] = useState<HeroClass>(settings.playerHeroClass);
  const [selectedAiClass, setSelectedAiClass] = useState<HeroClass | 'random'>(
    settings.aiHeroClass,
  );

  useEffect(() => {
    if (!open) return;
    setSelectedClass(settings.playerHeroClass);
    setSelectedAiClass(settings.aiHeroClass);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, settings.playerHeroClass, settings.aiHeroClass]);

  if (!open) return null;

  const handleStart = () => {
    updateSettings({
      playerHeroClass: selectedClass,
      aiHeroClass: selectedAiClass,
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
        className="max-w-3xl w-full rounded-3xl tavern-wood-bg border-2 border-tavern-gold-bright p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between border-b border-tavern-gold/30 pb-3">
          <div>
            <h2 id="hero-select-title" className="font-display font-extrabold text-2xl text-tavern-gold-bright">
              เลือกฮีโร่ของคุณ (Choose Your Hero)
            </h2>
            <p className="text-xs text-tavern-parchment/75">
              เลือกคลาสฮีโร่และคู่ต่อสู้ AI สำหรับแมตช์ถัดไป
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างเลือกฮีโร่"
            className="p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Hero Class Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {heroClasses.map((hc) => {
            const isSelected = hc.id === selectedClass;
            const deck = getDeckPreset(hc.starterDeckId);
            const legendaryId = deck.cardIds.find(
              (cid) => getCardDef(cid).rarity === 'LEGENDARY',
            );
            const legendaryCard = legendaryId ? getCardDef(legendaryId) : null;

            return (
              <button
                key={hc.id}
                type="button"
                onClick={() => setSelectedClass(hc.id)}
                className={`text-left p-3.5 rounded-2xl border-2 transition-all flex flex-col gap-2.5 ${
                  isSelected
                    ? 'border-tavern-gold-bright bg-tavern-wood-light/95 shadow-tavern-glow'
                    : 'border-tavern-gold/30 bg-black/30 hover:border-tavern-gold/65'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <HeroAvatarSvg heroClass={hc.id} size="md" />
                  <div>
                    <div className="font-bold text-base text-tavern-parchment">
                      {hc.name}
                    </div>
                    <div className="text-[11px] font-display text-tavern-gold/85">
                      {hc.nameEn}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-black/35 border border-tavern-gold/25 p-2 space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-sky-200">
                    {CLASS_ICON[hc.id]}
                    <span>{hc.heroPower.name}</span>
                    <span className="ml-auto text-[10px] text-sky-300">2 มานา</span>
                  </div>
                  <p className="text-[11px] text-tavern-parchment/75 leading-snug">
                    {hc.heroPower.description}
                  </p>
                </div>

                {legendaryCard && (
                  <div className="flex items-center gap-1 text-[11px] text-amber-300 font-semibold">
                    <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">ตำนาน: {legendaryCard.name}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* AI Opponent Class Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-tavern-gold/25">
          <div className="flex items-center gap-2">
            <label htmlFor="modal-ai-class" className="text-xs font-bold text-tavern-parchment/85">
              คลาสคู่ต่อสู้ AI:
            </label>
            <select
              id="modal-ai-class"
              value={selectedAiClass}
              onChange={(e) => setSelectedAiClass(e.target.value as HeroClass | 'random')}
              className="rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-1.5 text-xs text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
            >
              <option value="random">สุ่มต่างคลาส (Random)</option>
              {heroClasses.map((hc) => (
                <option key={hc.id} value={hc.id}>
                  {hc.aiTitle} ({hc.nameEn})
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
