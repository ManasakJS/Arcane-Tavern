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
  Layers,
  Zap,
  Trash2,
  Swords,
} from 'lucide-react';
import type { AiDifficulty, DeckPreset, ManaColor } from '@/engine/types';
import {
  createEmptyManaPool,
  getAllDecks,
  getCardDef,
  getColorDef,
  MANA_COLOR_ORDER,
} from '@/engine/index';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useGameStore } from '@/store/useGameStore';
import { CardView, ManaCostPips } from './CardView';
import { HeroAvatarSvg } from './HeroAvatarSvg';
import { DeckBuilderModal } from './DeckBuilderModal';
import { OnlineLobbyModal } from './OnlineLobbyModal';

const COLOR_DOT_CLS: Record<ManaColor, string> = {
  YELLOW: 'bg-yellow-400 border-yellow-100',
  WHITE: 'bg-slate-100 border-white',
  BLUE: 'bg-sky-400 border-sky-100',
  BLACK: 'bg-purple-500 border-purple-200',
  RED: 'bg-red-500 border-red-200',
  GREEN: 'bg-emerald-500 border-emerald-200',
  GRAY: 'bg-slate-400 border-slate-100',
};

const DeckAvatarBadge: React.FC<{ deck: DeckPreset }> = ({ deck }) => {
  const colors = deck.colors.length > 0 ? deck.colors : (['WHITE'] as ManaColor[]);
  if (colors.length === 1) {
    return <HeroAvatarSvg color={colors[0]} size="sm" />;
  }
  return (
    <div className="relative flex items-center -space-x-2 flex-shrink-0">
      <HeroAvatarSvg color={colors[0]} size="sm" />
      <HeroAvatarSvg color={colors[1]} size="sm" className="ring-2 ring-amber-300/70" />
    </div>
  );
};

export const LobbyScreen: React.FC = () => {
  const settings = useGameStore((s) => s.settings);
  const customDecks = useGameStore((s) => s.customDecks);
  const online = useGameStore((s) => s.online);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const deleteCustomDeck = useGameStore((s) => s.deleteCustomDeck);
  const startMatch = useGameStore((s) => s.startMatch);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const { isMobile, isTouch } = useViewportMode();
  const [deckBuilderOpen, setDeckBuilderOpen] = useState(false);
  const [onlineLobbyOpen, setOnlineLobbyOpen] = useState(false);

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

  const selectedDeck = useMemo(
    () =>
      allDecks.find((d) => d.id === settings.playerDeckId) ??
      allDecks[0],
    [allDecks, settings.playerDeckId],
  );

  const [previewCardId, setPreviewCardId] = useState<string>(
    selectedDeck?.cardIds[0] ?? 'inferno_hellkite',
  );

  const { cardEntries, manaCurve, maxBucket, pipCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    const buckets = [0, 0, 0, 0, 0, 0, 0, 0];
    const pips = createEmptyManaPool();

    if (selectedDeck) {
      for (const id of selectedDeck.cardIds) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
        const def = getCardDef(id);
        buckets[Math.min(7, def.cost)] += 1;
        for (const c of MANA_COLOR_ORDER) {
          pips[c] += def.manaCost.colored[c] ?? 0;
        }
      }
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
      pipCounts: pips,
    };
  }, [selectedDeck]);

  const handleSelectDeck = (deck: DeckPreset) => {
    updateSettings({ playerDeckId: deck.id });
    const legendary = deck.cardIds.find((cid) => getCardDef(cid).rarity === 'LEGENDARY');
    setPreviewCardId(legendary ?? deck.cardIds[0]);
  };

  const renderDeckButton = (deck: DeckPreset) => {
    const isSelected = deck.id === selectedDeck?.id;
    const legendaryId = deck.cardIds.find(
      (cid) => getCardDef(cid).rarity === 'LEGENDARY',
    );
    const legendaryCard = legendaryId ? getCardDef(legendaryId) : null;

    return (
      <div key={deck.id} className="relative group">
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => handleSelectDeck(deck)}
          className={`tavern-deck-choice w-full text-left p-2.5 rounded-xl border-2 transition-all ${
            isSelected
              ? 'border-tavern-gold-bright bg-tavern-wood-light/95 shadow-tavern-glow'
              : 'border-tavern-gold/25 bg-tavern-wood/70 hover:border-tavern-gold/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <DeckAvatarBadge deck={deck} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-xs sm:text-sm text-tavern-parchment truncate">
                    {deck.name}
                  </span>
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    {deck.colors.map((c) => (
                      <span
                        key={c}
                        title={getColorDef(c).nameEn}
                        className={`w-2.5 h-2.5 rounded-full border ${COLOR_DOT_CLS[c]}`}
                      />
                    ))}
                  </div>
                </div>
                {legendaryCard && (
                  <span className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-950/80 border border-amber-400/55 text-[9px] font-bold text-amber-200 truncate max-w-[130px]">
                    <Crown className="w-2.5 h-2.5 text-amber-300 flex-shrink-0" />
                    <span className="truncate">{legendaryCard.name}</span>
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-tavern-parchment/75 truncate mt-0.5">
                {deck.description}
              </p>
            </div>
          </div>
        </button>

        {deck.isCustom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteCustomDeck(deck.id);
            }}
            aria-label={`ลบเด็ค ${deck.name}`}
            className="absolute top-2 right-2 p-1.5 rounded-lg bg-rose-950/85 border border-rose-400/60 text-rose-200 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-rose-900"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="tavern-lobby min-h-[100dvh] w-full tavern-wood-bg flex flex-col justify-between px-3 py-4 sm:p-5 md:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-x-hidden overflow-y-auto tavern-scroll">
        {/* Header Banner */}
        <header className="tavern-masthead max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-tavern-gold/30">
          <div className="min-w-0">
            <span className="tavern-kicker">THE SEVEN CRESTS</span>
            <h1 className="tavern-wordmark font-display font-extrabold text-2xl sm:text-3xl md:text-4xl text-tavern-gold-bright tracking-wider drop-shadow-[0_3px_10px_rgba(0,0,0,0.8)]">
              ARCANE TAVERN
            </h1>
            <p className="text-xs sm:text-sm text-tavern-parchment/80 mt-0.5">
              ศึกการ์ดเจ็ดสี • อารีน่า 3D • ดวลออนไลน์หรือฝึกฝีมือกับบอท
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setDeckBuilderOpen(true)}
              className="tavern-control flex-1 sm:flex-initial tavern-control min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600/90 via-sky-600/90 to-indigo-600/90 hover:brightness-110 border border-cyan-300/80 text-xs sm:text-sm font-extrabold text-white shadow-[0_0_18px_rgba(34,211,238,0.35)] transition-all"
            >
              <Layers className="w-4 h-4 text-cyan-200 flex-shrink-0" />
              <span>สร้างเด็คเอง (Deck Builder)</span>
            </button>

            <button
              type="button"
              onClick={() => setHowToPlayOpen(true)}
              className="tavern-control min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-tavern-wood-light border border-tavern-gold/50 hover:border-tavern-gold-bright text-xs sm:text-sm font-semibold text-tavern-parchment transition-colors"
            >
              <BookOpen className="w-4 h-4 text-tavern-gold-bright flex-shrink-0" />
              <span>วิธีเล่น</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ muted: !settings.muted })}
              aria-label={settings.muted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
              className="tavern-control min-w-[44px] min-h-[44px] flex items-center justify-center p-2.5 rounded-xl bg-tavern-wood-light border border-tavern-gold/50 hover:border-tavern-gold-bright text-tavern-gold-bright transition-colors"
            >
              {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Top Dual-Mode CTA Bar */}
        <section
          aria-label="เลือกโหมดการเล่น"
          className="max-w-7xl w-full mx-auto mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <button
            type="button"
            onClick={() => setOnlineLobbyOpen(true)}
            className="tavern-mode tavern-mode-pvp min-h-[56px] w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-cyan-600 via-sky-500 to-indigo-600 hover:brightness-110 active:scale-[0.99] text-white font-display font-extrabold text-base sm:text-lg shadow-[0_10px_28px_rgba(14,165,233,0.38)] border-2 border-cyan-200/90 flex items-center justify-center gap-2.5 transition-all"
          >
            <Swords className="w-5 h-5 flex-shrink-0" />
            <span>แบทเทิลออนไลน์ (Online PvP)</span>
            {online.connectionStatus === 'CONNECTED' && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-black/35 border border-cyan-200/60 text-[11px] font-sans font-bold text-cyan-100 tabular-nums">
                {online.onlineCount} ออนไลน์
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => startMatch()}
            className="tavern-mode tavern-mode-ai min-h-[56px] w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 active:scale-[0.99] text-tavern-ink font-display font-extrabold text-base sm:text-lg shadow-[0_10px_28px_rgba(212,168,79,0.4)] border-2 border-tavern-gold-bright flex items-center justify-center gap-2.5 transition-all"
          >
            <Play className="w-5 h-5 fill-current flex-shrink-0" />
            <span>เล่นกับบอท (Vs AI)</span>
          </button>
        </section>

        {/* Main Content Grid */}
        <main className="max-w-7xl w-full mx-auto my-4 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 flex-1 items-start">
          {/* Left: Choose Deck (5 Mono + 5 Dual-Color Guilds + Custom) + Mana Curve */}
          <section className="lg:col-span-5 space-y-4">
            <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-3 max-h-[520px] overflow-y-auto tavern-scroll">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-tavern-gold-bright">
                  1. เลือกเด็คของคุณ (Choose Deck)
                </h2>
                <span className="text-[11px] text-tavern-parchment/70">
                  {allDecks.length} เด็ค
                </span>
              </div>

              {customDecks.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                    เด็คสร้างเอง (Custom Decks)
                  </div>
                  <div className="space-y-1.5">{customDecks.map(renderDeckButton)}</div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                  {monoDecks.length} เด็คสีเดี่ยว (Mono-Color)
                </div>
                <div className="space-y-1.5">{monoDecks.map(renderDeckButton)}</div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-sky-300 uppercase tracking-wider">
                  {guildDecks.length} เด็คกิลด์ผสม 2 สี (Dual-Color Guilds)
                </div>
                <div className="space-y-1.5">{guildDecks.map(renderDeckButton)}</div>
              </div>
            </div>

            {/* Mana Curve & Color Distribution */}
            {selectedDeck && (
              <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-tavern-gold-bright truncate">
                    กราฟค่าร่าย — {selectedDeck.name}
                  </h3>
                  <span className="text-xs text-tavern-parchment/70 flex-shrink-0">
                    {selectedDeck.cardIds.length} ใบ
                  </span>
                </div>
                <div className="grid grid-cols-8 gap-1.5 items-end h-16 pt-1">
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
                        <span className="text-[10px] font-display font-bold text-tavern-gold mt-1">
                          {idx === 7 ? '7+' : idx}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-tavern-gold/20 text-[10px] text-tavern-parchment/80">
                  <span>สัดส่วน Pips:</span>
                  <div className="flex items-center gap-2">
                    {MANA_COLOR_ORDER.map((c) =>
                      pipCounts[c] > 0 ? (
                        <span key={c} className="inline-flex items-center gap-1 font-display font-bold">
                          <span className={`w-2 h-2 rounded-full border ${COLOR_DOT_CLS[c]}`} />
                          {pipCounts[c]}
                        </span>
                      ) : null,
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Middle: Deck Card List & Live Card Zoom Preview */}
          <section className="lg:col-span-4 tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-3.5 sm:p-4 flex flex-col gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-tavern-gold-bright truncate">
                รายการการ์ด ({selectedDeck?.name})
              </h2>
              <span className="text-[11px] text-tavern-parchment/70 flex-shrink-0">
                {isTouch ? 'แตะเพื่อดู' : 'Hover เพื่อดู'}
              </span>
            </div>

            <div className="flex justify-center py-1">
              <CardView cardId={previewCardId} paintedFrame size={isMobile ? 'md' : 'lg'} />
            </div>

            <div className="max-h-[215px] overflow-y-auto tavern-scroll pr-1 space-y-1">
              {cardEntries.map(({ card, count }) => {
                const isLegendary = card.rarity === 'LEGENDARY';
                return (
                  <button
                    key={card.id}
                    type="button"
                    onMouseEnter={() => {
                      if (!isTouch) setPreviewCardId(card.id);
                    }}
                    onFocus={() => setPreviewCardId(card.id)}
                    onClick={() => setPreviewCardId(card.id)}
                    className={`w-full min-h-[38px] flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      previewCardId === card.id
                        ? 'bg-tavern-wood-light border-tavern-gold-bright text-white'
                        : isLegendary
                        ? 'bg-amber-950/45 border-amber-400/55 text-amber-100 hover:border-amber-300'
                        : 'bg-tavern-wood/60 border-tavern-gold/20 text-tavern-parchment/90 hover:border-tavern-gold/55'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ManaCostPips manaCost={card.manaCost} size="xs" />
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
            <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-4">
              <h2 className="font-display font-bold text-base text-tavern-gold-bright flex items-center gap-1.5">
                <Bot className="w-4 h-4" />
                <span>2. ตั้งค่าคู่ต่อสู้ AI</span>
              </h2>

              {/* AI Deck Selector (All 10 Presets + Custom Decks) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="ai-deck-select"
                  className="block text-xs font-semibold text-tavern-parchment/80"
                >
                  เด็คของคู่ต่อสู้ AI
                </label>
                <select
                  id="ai-deck-select"
                  value={settings.aiDeckId}
                  onChange={(e) => updateSettings({ aiDeckId: e.target.value })}
                  className="w-full rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-2 text-xs sm:text-sm text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                >
                  <option value="random">สุ่มต่างสี (Random Mono/Guild)</option>
                  <optgroup label={`${monoDecks.length} เด็คสีเดี่ยว (Mono-Color)`}>
                    {monoDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.nameEn})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={`${guildDecks.length} เด็คกิลด์ (Dual-Color Guilds)`}>
                    {guildDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </optgroup>
                  {customDecks.length > 0 && (
                    <optgroup label="เด็คที่สร้างเอง (Custom)">
                      {customDecks.map((d) => (
                        <option key={d.id} value={d.id}>
                          ★ {d.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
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
                        className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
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
                    <Zap className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Auto-Pick มานาสีหลักอัตโนมัติ</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.autoPickPrimaryMana}
                    onChange={(e) =>
                      updateSettings({ autoPickPrimaryMana: e.target.checked })
                    }
                    className="w-4 h-4 accent-cyan-400 rounded"
                  />
                </label>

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
              className="tavern-mode tavern-mode-ai w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 active:scale-[0.99] text-tavern-ink font-display font-extrabold text-base sm:text-lg shadow-[0_10px_28px_rgba(212,168,79,0.45)] border-2 border-tavern-gold-bright flex items-center justify-center gap-2 transition-all"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>เล่นกับบอท (Vs AI)</span>
            </button>
          </section>
        </main>
      </div>

      <OnlineLobbyModal
        open={onlineLobbyOpen}
        onClose={() => setOnlineLobbyOpen(false)}
        onOpenDeckBuilder={() => {
          setDeckBuilderOpen(true);
        }}
      />

      <DeckBuilderModal
        open={deckBuilderOpen}
        onClose={() => setDeckBuilderOpen(false)}
        onSelectDeck={(deckId) => {
          updateSettings({ playerDeckId: deckId });
          const created = useGameStore
            .getState()
            .getDeckList()
            .find((d) => d.id === deckId);
          if (created && created.cardIds[0]) {
            setPreviewCardId(created.cardIds[0]);
          }
        }}
      />
    </>
  );
};
