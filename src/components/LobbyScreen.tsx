import React, { useMemo, useState } from 'react';
import {
  Play,
  BookOpen,
  Volume2,
  VolumeX,
  Clock,
  Sparkles,
  Bot,
  Crown,
} from 'lucide-react';
import type { AiDifficulty, ColorIdentityDefinition, ManaColor } from '@/engine/types';
import {
  getAllColors,
  getAllDecks,
  getCardDef,
  getColorDef,
  getDeckPreset,
} from '@/engine/index';
import { useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';
import { HeroAvatarSvg } from './HeroAvatarSvg';

export const LobbyScreen: React.FC = () => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startMatch = useGameStore((s) => s.startMatch);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const colors = useMemo(() => getAllColors(), []);
  const decks = useMemo(() => getAllDecks(), []);

  const selectedColorDef = useMemo(
    () => getColorDef(settings.playerColor),
    [settings.playerColor],
  );

  const selectedDeck = useMemo(
    () =>
      decks.find((d) => d.id === selectedColorDef.starterDeckId) ??
      getDeckPreset(selectedColorDef.starterDeckId),
    [decks, selectedColorDef.starterDeckId],
  );

  const [previewCardId, setPreviewCardId] = useState<string>(
    selectedDeck?.cardIds[0] ?? 'inferno_hellkite',
  );

  const { cardEntries, manaCurve, maxBucket } = useMemo(() => {
    const counts = new Map<string, number>();
    const buckets = [0, 0, 0, 0, 0, 0, 0, 0];

    for (const id of selectedDeck.cardIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
      const def = getCardDef(id);
      const bucketIdx = Math.min(7, def.cost);
      buckets[bucketIdx] += 1;
    }

    const entries = Array.from(counts.entries())
      .map(([cardId, count]) => ({
        card: getCardDef(cardId),
        count,
      }))
      .sort((a, b) => a.card.cost - b.card.cost || a.card.name.localeCompare(b.card.name));

    return {
      cardEntries: entries,
      manaCurve: buckets,
      maxBucket: Math.max(1, ...buckets),
    };
  }, [selectedDeck]);

  const handleSelectColor = (c: ColorIdentityDefinition) => {
    updateSettings({ playerColor: c.id });
    const deck = getDeckPreset(c.starterDeckId);
    const legendary = deck.cardIds.find((cid) => getCardDef(cid).rarity === 'LEGENDARY');
    setPreviewCardId(legendary ?? deck.cardIds[0]);
  };

  return (
    <div className="min-h-screen w-full tavern-wood-bg flex flex-col justify-between p-4 md:p-6 overflow-y-auto tavern-scroll">
      {/* Header Banner */}
      <header className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-tavern-gold/30">
        <div>
          <h1 className="font-display font-extrabold text-3xl md:text-4xl text-tavern-gold-bright tracking-wider drop-shadow-[0_3px_10px_rgba(0,0,0,0.8)]">
            ARCANE TAVERN
          </h1>
          <p className="text-sm text-tavern-parchment/80 mt-0.5">
            เกมการ์ดกลยุทธ์ 5 สีพลังสไตล์ MTG — ประกาศบุก ประกาศบล็อก และพลิกเกมด้วย Instant
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setHowToPlayOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-tavern-wood-light border border-tavern-gold/50 hover:border-tavern-gold-bright text-sm font-semibold text-tavern-parchment transition-colors"
          >
            <BookOpen className="w-4 h-4 text-tavern-gold-bright" />
            <span>วิธีเล่น (How to Play)</span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ muted: !settings.muted })}
            aria-label={settings.muted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
            className="p-2.5 rounded-xl bg-tavern-wood-light border border-tavern-gold/50 hover:border-tavern-gold-bright text-tavern-gold-bright transition-colors"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="max-w-6xl w-full mx-auto my-4 grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 items-start">
        {/* Left: Choose Your Color + Mana Curve */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-2.5">
            <h2 className="font-display font-bold text-base text-tavern-gold-bright">
              1. เลือกสีพลังของคุณ (Choose Your Color)
            </h2>

            <div className="space-y-2">
              {colors.map((c) => {
                const isSelected = c.id === settings.playerColor;
                const colorDeck = getDeckPreset(c.starterDeckId);
                const legendaryId = colorDeck.cardIds.find(
                  (cid) => getCardDef(cid).rarity === 'LEGENDARY',
                );
                const legendaryCard = legendaryId ? getCardDef(legendaryId) : null;

                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectColor(c)}
                    className={`w-full text-left p-2.5 rounded-xl border-2 transition-all ${
                      isSelected
                        ? 'border-tavern-gold-bright bg-tavern-wood-light/95 shadow-tavern-glow'
                        : 'border-tavern-gold/25 bg-tavern-wood/70 hover:border-tavern-gold/60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <HeroAvatarSvg color={c.id} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-sm text-tavern-parchment">
                              {c.name}
                            </span>
                            <span className="ml-2 text-xs font-display text-tavern-gold/85">
                              {c.nameEn}
                            </span>
                          </div>
                          {legendaryCard && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-400/55 text-[10px] font-bold text-amber-200 truncate max-w-[160px]">
                              <Crown className="w-3 h-3 text-amber-300 flex-shrink-0" />
                              <span className="truncate">{legendaryCard.name}</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-tavern-parchment/75 truncate mt-0.5">
                          {c.subtitle}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mana Curve Chart */}
          <div className="rounded-2xl bg-black/30 border border-tavern-gold/40 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-tavern-gold-bright">
                กราฟค่าร่ายมานา — {selectedDeck.name}
              </h3>
              <span className="text-xs text-tavern-parchment/70">
                ทั้งหมด {selectedDeck.cardIds.length} ใบ
              </span>
            </div>
            <div className="grid grid-cols-8 gap-1.5 items-end h-20 pt-2">
              {manaCurve.map((count, idx) => {
                const pct = Math.round((count / maxBucket) * 100);
                return (
                  <div key={idx} className="flex flex-col items-center justify-end h-full">
                    <span className="text-[10px] font-bold text-sky-200 mb-0.5 tabular-nums">
                      {count > 0 ? count : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end bg-black/35 rounded-t-md overflow-hidden px-1">
                      <div
                        className="w-full rounded-t-sm bg-gradient-to-t from-blue-700 via-sky-500 to-cyan-300 transition-all duration-300"
                        style={{
                          height: `${count === 0 ? 4 : Math.max(14, pct)}%`,
                          opacity: count === 0 ? 0.25 : 1,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-display font-bold text-tavern-gold mt-1">
                      {idx === 7 ? '7+' : idx}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Middle: Deck Card List & Live Card Zoom Preview */}
        <section className="lg:col-span-4 rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-tavern-gold-bright">
              เด็คประจำสี ({selectedDeck.name})
            </h2>
            <span className="text-[11px] text-tavern-parchment/70">Hover เพื่อดู</span>
          </div>

          <div className="flex justify-center py-2">
            <CardView cardId={previewCardId} size="lg" />
          </div>

          <div className="max-h-[210px] overflow-y-auto tavern-scroll pr-1 space-y-1">
            {cardEntries.map(({ card, count }) => {
              const isLegendary = card.rarity === 'LEGENDARY';
              return (
                <button
                  key={card.id}
                  type="button"
                  onMouseEnter={() => setPreviewCardId(card.id)}
                  onFocus={() => setPreviewCardId(card.id)}
                  onClick={() => setPreviewCardId(card.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                    previewCardId === card.id
                      ? 'bg-tavern-wood-light border-tavern-gold-bright text-white'
                      : isLegendary
                      ? 'bg-amber-950/45 border-amber-400/55 text-amber-100 hover:border-amber-300'
                      : 'bg-tavern-wood/60 border-tavern-gold/20 text-tavern-parchment/90 hover:border-tavern-gold/55'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-sky-700 border border-sky-300 text-white font-display font-bold flex items-center justify-center text-[11px] flex-shrink-0">
                      {card.cost}
                    </span>
                    {isLegendary && (
                      <Crown className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
                    )}
                    <span className="font-semibold truncate">{card.name}</span>
                  </div>
                  <span className="font-display font-bold text-tavern-gold-bright ml-2">
                    x{count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: AI Config, Settings & Play Match */}
        <section className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-4">
            <h2 className="font-display font-bold text-base text-tavern-gold-bright flex items-center gap-1.5">
              <Bot className="w-4 h-4" />
              <span>2. ตั้งค่าคู่ต่อสู้ AI</span>
            </h2>

            {/* AI Opponent Color Selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="ai-color-select"
                className="block text-xs font-semibold text-tavern-parchment/80"
              >
                สีพลังของคู่ต่อสู้ AI
              </label>
              <select
                id="ai-color-select"
                value={settings.aiColor}
                onChange={(e) =>
                  updateSettings({ aiColor: e.target.value as ManaColor | 'random' })
                }
                className="w-full rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-2 text-sm text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
              >
                <option value="random">สุ่มต่างสี (Random)</option>
                {colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.aiTitle} ({c.nameEn})
                  </option>
                ))}
              </select>
            </div>

            {/* AI Difficulty */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-tavern-parchment/80">
                ระดับความยาก (Difficulty)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['normal', 'hard'] as AiDifficulty[]).map((diff) => {
                  const isSelected = settings.aiDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => updateSettings({ aiDifficulty: diff })}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                        isSelected
                          ? 'border-tavern-gold-bright bg-tavern-wood-light text-tavern-gold-bright shadow-tavern-glow'
                          : 'border-tavern-gold/25 bg-tavern-wood/60 text-tavern-parchment/75 hover:border-tavern-gold/50'
                      }`}
                    >
                      {diff === 'normal' ? 'ปกติ (Normal)' : 'ท้าทาย (Hard)'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Settings Toggles */}
            <div className="pt-2 border-t border-tavern-gold/25 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-tavern-parchment/85">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>จับเวลาเทิร์น (60 วินาที)</span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.turnTimerEnabled}
                  onChange={(e) => updateSettings({ turnTimerEnabled: e.target.checked })}
                  className="w-4 h-4 accent-amber-500 rounded"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-tavern-parchment/85">
                  {settings.muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>เปิดเสียงเอฟเฟกต์</span>
                </span>
                <input
                  type="checkbox"
                  checked={!settings.muted}
                  onChange={(e) => updateSettings({ muted: !e.target.checked })}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
              </label>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-tavern-parchment/85">
                  <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                  <span>เอฟเฟกต์ภาพ (FX Quality)</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      fxQuality: settings.fxQuality === 'high' ? 'low' : 'high',
                    })
                  }
                  aria-label={`สลับคุณภาพเอฟเฟกต์ ปัจจุบัน ${
                    settings.fxQuality === 'high' ? 'สูง' : 'เบา'
                  }`}
                  className={`px-2.5 py-1 rounded-lg border font-bold transition-colors ${
                    settings.fxQuality === 'high'
                      ? 'bg-indigo-950/80 border-sky-400/70 text-sky-200'
                      : 'bg-tavern-wood border-tavern-gold/40 text-tavern-parchment/75'
                  }`}
                >
                  FX: {settings.fxQuality === 'high' ? 'สูง' : 'เบา'}
                </button>
              </div>
            </div>
          </div>

          {/* Start Match CTA */}
          <button
            type="button"
            onClick={() => startMatch()}
            className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 active:scale-[0.99] text-tavern-ink font-display font-extrabold text-lg shadow-[0_10px_28px_rgba(212,168,79,0.45)] border-2 border-tavern-gold-bright flex items-center justify-center gap-2 transition-all"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>เริ่มเกม (Play Match)</span>
          </button>
        </section>
      </main>
    </div>
  );
};
