import { findCardDef } from '@/engine/cardRegistry';
import { isMidasDeckSizeLegal } from '@/engine/midasCampaignRules';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Clock,
  Crown,
  Layers,
  Play,
  RefreshCw,
  Swords,
  X,
  Zap,
} from '@/components/ArcaneIcons';
import type { AiDifficulty, DeckPreset, ManaColor } from '@/engine/types';
import { DECK_SIZE } from '@/engine/types';
import { isDeckCardAvailable } from '@/engine/deckVisibility';
import { getAllDecks, getCardDef, getColorDef, MANA_COLOR_ORDER } from '@/engine/index';
import { localBotReplay } from '@/storage/localBotReplay';
import { useGameStore } from '@/store/useGameStore';
import { sfx } from '@/audio/sfx';
import { cardText, useLocale } from '../i18n/Locale';
import { HeroAvatarSvg } from './HeroAvatarSvg';
import { ManaCrest } from './ManaCrest';

const LazyDeckBuilderModal = lazy(() =>
  import('./DeckBuilderModal').then((m) => ({ default: m.DeckBuilderModal })),
);

export interface BotMatchSetupModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmStart?: () => void;
  /** Optional custom CTA label (e.g. "เริ่มแมตช์ใหม่" from GameOverModal). */
  confirmLabelTh?: string;
  confirmLabelEn?: string;
}

type DeckCategoryTab = 'custom' | 'mono' | 'guild';
type MobileSideTab = 'player' | 'bot';

interface DifficultyMeta {
  id: AiDifficulty;
  titleTh: string;
  titleEn: string;
  badgeTh: string;
  badgeEn: string;
  descTh: string;
  descEn: string;
  accent: string;
}

const DIFFICULTY_TIERS: readonly DifficultyMeta[] = [
  {
    id: 'normal',
    titleTh: 'ปกติ',
    titleEn: 'Normal',
    badgeTh: 'สบายๆ',
    badgeEn: 'Casual',
    descTh: 'เล่นพื้นฐาน อ่านการ์ดใหม่เป็น เหมาะลองเด็ค',
    descEn: 'Steady fundamentals, great for testing decks',
    accent: 'border-emerald-400/70 bg-emerald-950/45 text-emerald-200',
  },
  {
    id: 'hard',
    titleTh: 'ท้าทาย',
    titleEn: 'Hard',
    badgeTh: 'ไว · คม',
    badgeEn: 'Fast & Sharp',
    descTh: 'เล่นคอมโบ แลกคุ้ม จำลองผลการ์ดทุกชุด',
    descEn: 'Smart combos, efficient trades, full card awareness',
    accent: 'border-sky-400/70 bg-sky-950/45 text-sky-200',
  },
  {
    id: 'master',
    titleTh: 'มาสเตอร์',
    titleEn: 'Master',
    badgeTh: 'ยุติธรรม 100%',
    badgeEn: '100% Fair',
    descTh: 'ไม่แอบดูมือ/เด็ค · จำลองแผนล่วงหน้าหลายเทิร์น',
    descEn: 'Zero peeking · multi-turn lookahead & combat minimax',
    accent: 'border-amber-400/80 bg-amber-950/50 text-amber-200',
  },
  {
    id: 'nightmare',
    titleTh: 'ฝันร้าย',
    titleEn: 'Nightmare',
    badgeTh: 'ยุติธรรม · ลึกสุด',
    badgeEn: 'Fair · Deepest',
    descTh: 'ไม่โกง ไม่แอบดู · ค้นหาคอมโบ & ปิดเกมลึกสุด',
    descEn: 'Zero peeking · deepest combo & forced-lethal search',
    accent: 'border-rose-400/80 bg-rose-950/50 text-rose-200',
  },
];

const DeckMiniAvatars: React.FC<{ colors: readonly ManaColor[] }> = ({ colors }) => {
  const list = colors.length > 0 ? colors : (['WHITE'] as ManaColor[]);
  if (list.length === 1) {
    return <HeroAvatarSvg color={list[0]} size="sm" />;
  }
  return (
    <div className="flex items-center -space-x-2 flex-shrink-0">
      <HeroAvatarSvg color={list[0]} size="sm" />
      <HeroAvatarSvg color={list[1]} size="sm" className="ring-2 ring-amber-300/70" />
    </div>
  );
};

function isDeckPlayable(deck: DeckPreset): boolean {
  return (
    isMidasDeckSizeLegal(deck.cardIds) &&
    deck.cardIds.every((id) => isDeckCardAvailable(findCardDef(id)))
  );
}

function getDeckLegendaryName(deck: DeckPreset, locale: 'th' | 'en'): string | null {
  const legId = deck.cardIds.find((id) => {
    const def = findCardDef(id);
    return isDeckCardAvailable(def) && def.rarity === 'LEGENDARY';
  });
  return legId ? cardText(locale, getCardDef(legId)).name : null;
}

interface DeckPickerColumnProps {
  side: 'player' | 'bot';
  title: string;
  selectedId: string;
  onSelect: (id: string) => void;
  monoDecks: DeckPreset[];
  guildDecks: DeckPreset[];
  customDecks: DeckPreset[];
  allDecks: DeckPreset[];
  allowRandomOption?: boolean;
  onOpenDeckBuilder?: () => void;
}

const DeckPickerColumn: React.FC<DeckPickerColumnProps> = ({
  side,
  title,
  selectedId,
  onSelect,
  monoDecks,
  guildDecks,
  customDecks,
  allDecks,
  allowRandomOption = false,
  onOpenDeckBuilder,
}) => {
  const { locale, t } = useLocale();
  const initialSelected = allDecks.find((d) => d.id === selectedId);
  const [tab, setTab] = useState<DeckCategoryTab>(() =>
    initialSelected?.isCustom
      ? 'custom'
      : initialSelected?.color === 'MULTI'
        ? 'guild'
        : 'mono',
  );
  const [colorFilter, setColorFilter] = useState<ManaColor | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  // Keep active tab synced when an external action (e.g. Deck Builder or Random) changes selection
  useEffect(() => {
    const d = allDecks.find((x) => x.id === selectedId);
    if (!d) return;
    if (d.isCustom) setTab('custom');
    else if (d.color === 'MULTI') setTab('guild');
    else setTab('mono');
  }, [allDecks, selectedId]);

  const tabDecks = useMemo(() => {
    if (tab === 'custom') return customDecks;
    if (tab === 'guild') return guildDecks;
    return monoDecks;
  }, [tab, customDecks, guildDecks, monoDecks]);

  const filteredDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tabDecks.filter((deck) => {
      if (colorFilter !== 'ALL' && !deck.colors.includes(colorFilter)) return false;
      if (!q) return true;
      return (
        deck.name.toLowerCase().includes(q) ||
        (deck.nameEn ?? '').toLowerCase().includes(q) ||
        deck.description.toLowerCase().includes(q) ||
        (deck.descriptionEn ?? '').toLowerCase().includes(q)
      );
    });
  }, [tabDecks, colorFilter, query]);

  const handlePickRandomConcrete = () => {
    const pool = (filteredDecks.length > 0 ? filteredDecks : allDecks).filter(isDeckPlayable);
    if (!pool.length) return;
    const others = pool.filter((d) => d.id !== selectedId);
    const source = others.length > 0 ? others : pool;
    const picked = source[Math.floor(Math.random() * source.length)];
    sfx.play('click');
    onSelect(picked.id);
  };

  const isPlayer = side === 'player';

  return (
    <section
      aria-label={title}
      className={`rounded-2xl border p-3 sm:p-3.5 flex flex-col gap-2.5 min-w-0 ${
        isPlayer
          ? 'border-amber-400/45 bg-black/35'
          : 'border-rose-400/35 bg-black/35'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isPlayer ? (
            <Swords className="w-4 h-4 text-amber-300 flex-shrink-0" />
          ) : (
            <Bot className="w-4 h-4 text-rose-300 flex-shrink-0" />
          )}
          <h3 className="font-display font-bold text-sm text-tavern-gold-bright truncate">
            {title}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={handlePickRandomConcrete}
            title={t('สุ่มเลือกเด็คให้ทันที', 'Pick a random deck')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-tavern-gold/35 bg-tavern-wood/80 hover:border-tavern-gold-bright text-[11px] font-bold text-tavern-parchment"
          >
            <RefreshCw className="w-3 h-3 text-amber-300" />
            <span>{t('สุ่มเด็ค', 'Random')}</span>
          </button>
          {isPlayer && onOpenDeckBuilder && (
            <button
              type="button"
              onClick={onOpenDeckBuilder}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cyan-300/60 bg-cyan-950/75 hover:brightness-115 text-[11px] font-bold text-cyan-100"
            >
              <Layers className="w-3 h-3 text-cyan-300" />
              <span>{t('สร้างเด็ค', 'Build')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Special "Random Opponent Every Match" button for Bot side */}
      {allowRandomOption && (
        <button
          type="button"
          aria-pressed={selectedId === 'random'}
          onClick={() => {
            sfx.play('click');
            onSelect('random');
          }}
          className={`w-full text-left px-3 py-2 rounded-xl border-2 transition-all flex items-center justify-between gap-2 ${
            selectedId === 'random'
              ? 'border-rose-400 bg-rose-950/55 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.22)]'
              : 'border-tavern-gold/25 bg-black/30 text-tavern-parchment/85 hover:border-rose-400/55'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-rose-900/60 border border-rose-400/50 grid place-items-center flex-shrink-0">
              <Bot className="w-4 h-4 text-rose-200" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">
                {t('สุ่มเด็คบอทอัตโนมัติ (Random)', 'Random Bot Deck')}
              </div>
              <div className="text-[10.5px] opacity-75 truncate">
                {t('สุ่มจากเด็คสีเดี่ยวและกิลด์ที่พร้อมเล่นทุกแมตช์', 'Randomly picks from all legal mono & guild decks')}
              </div>
            </div>
          </div>
          {selectedId === 'random' && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/30 border border-rose-300/60 text-[10px] font-bold text-rose-100 flex-shrink-0">
              {t('เลือกอยู่', 'Active')}
            </span>
          )}
        </button>
      )}

      {/* Category tabs */}
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t('หมวดเด็ค', 'Deck categories')}>
        {(
          [
            { id: 'mono' as const, label: t('สีเดี่ยว', 'Mono'), count: monoDecks.length },
            { id: 'guild' as const, label: t('กิลด์ 2 สี', 'Guild'), count: guildDecks.length },
            { id: 'custom' as const, label: t('สร้างเอง', 'Custom'), count: customDecks.length },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
              tab === item.id
                ? 'border-tavern-gold-bright bg-tavern-wood-light text-tavern-gold-bright'
                : 'border-tavern-gold/20 bg-black/30 text-tavern-parchment/75 hover:border-tavern-gold/50'
            }`}
          >
            <span>{item.label}</span>
            <span className="opacity-70 text-[10px]">({item.count})</span>
          </button>
        ))}
      </div>

      {/* Search + Mana Color Filter */}
      <div className="space-y-1.5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('ค้นหาชื่อเด็ค...', 'Search decks...')}
          aria-label={t(`ค้นหา${title}`, `Search ${title}`)}
          className="w-full rounded-lg bg-black/45 border border-tavern-gold/30 px-2.5 py-1.5 text-xs text-tavern-parchment placeholder:text-tavern-parchment/45 focus:outline-none focus:ring-1 focus:ring-tavern-gold-bright"
        />
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            aria-pressed={colorFilter === 'ALL'}
            onClick={() => setColorFilter('ALL')}
            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
              colorFilter === 'ALL'
                ? 'border-tavern-gold-bright bg-tavern-wood-light text-tavern-gold-bright'
                : 'border-tavern-gold/20 bg-black/30 text-tavern-parchment/70 hover:border-tavern-gold/50'
            }`}
          >
            {t('ทุกสี', 'All')}
          </button>
          {MANA_COLOR_ORDER.map((c) => {
            const active = colorFilter === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                title={t(getColorDef(c).name, getColorDef(c).nameEn)}
                onClick={() => setColorFilter(active ? 'ALL' : c)}
                className={`p-1 rounded-md border transition-all ${
                  active
                    ? 'border-tavern-gold-bright bg-tavern-wood-light ring-1 ring-amber-300/60'
                    : 'border-tavern-gold/20 bg-black/30 opacity-75 hover:opacity-100'
                }`}
              >
                <ManaCrest color={c} className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Deck Cards */}
      <div className="max-h-[240px] sm:max-h-[265px] overflow-y-auto tavern-scroll pr-1 space-y-1.5">
        {filteredDecks.length === 0 ? (
          <p className="text-center text-xs text-tavern-parchment/60 py-6">
            {tab === 'custom' && customDecks.length === 0
              ? t('ยังไม่มีเด็คสร้างเอง กด «สร้างเด็ค» ด้านบนเพื่อสร้างได้เลย', 'No custom decks yet — click Build above to create one.')
              : t('ไม่พบเด็คที่ตรงเงื่อนไข', 'No decks match this filter.')}
          </p>
        ) : (
          filteredDecks.map((deck) => {
            const isSelected = deck.id === selectedId;
            const playable = isDeckPlayable(deck);
            const legName = getDeckLegendaryName(deck, locale);
            return (
              <button
                key={deck.id}
                type="button"
                aria-pressed={isSelected}
                disabled={!playable}
                onClick={() => {
                  sfx.play('click');
                  onSelect(deck.id);
                }}
                className={`w-full text-left p-2 rounded-xl border transition-all flex items-center gap-2.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSelected
                    ? isPlayer
                      ? 'border-tavern-gold-bright bg-tavern-wood-light/95 shadow-tavern-glow'
                      : 'border-rose-400 bg-rose-950/45 shadow-[0_0_14px_rgba(244,63,94,0.2)]'
                    : 'border-tavern-gold/20 bg-black/25 hover:border-tavern-gold/60'
                }`}
              >
                <DeckMiniAvatars colors={deck.colors} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-bold text-xs text-tavern-parchment truncate">
                        {t(deck.name, deck.nameEn)}
                      </span>
                      <span className="flex items-center gap-0.5 flex-shrink-0">
                        {deck.colors.map((c) => (
                          <ManaCrest key={c} color={c} className="w-3 h-3" />
                        ))}
                      </span>
                    </div>
                    {legName && (
                      <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-950/75 border border-amber-400/45 text-[9px] font-bold text-amber-200 max-w-[115px] truncate flex-shrink-0">
                        <Crown className="w-2.5 h-2.5 text-amber-300 flex-shrink-0" />
                        <span className="truncate">{legName}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-tavern-parchment/70 truncate mt-0.5">
                    {!playable
                      ? t(`เด็คยังไม่พร้อมเล่น (${deck.cardIds.length}/${DECK_SIZE} ใบ)`, `Incomplete deck (${deck.cardIds.length}/${DECK_SIZE})`)
                      : t(deck.description, deck.descriptionEn)}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};

export const BotMatchSetupModal: React.FC<BotMatchSetupModalProps> = ({
  open,
  onClose,
  onConfirmStart,
  confirmLabelTh,
  confirmLabelEn,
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
  const [turnTimer, setTurnTimer] = useState<boolean>(settings.turnTimerEnabled);
  const [botLearning, setBotLearning] = useState<boolean>(() => localBotReplay.status().enabled);
  const [mobileSide, setMobileSide] = useState<MobileSideTab>('player');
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
    setTurnTimer(settings.turnTimerEnabled);
    setBotLearning(localBotReplay.status().enabled);
  }, [
    open,
    settings.playerDeckId,
    settings.aiDeckId,
    settings.aiDifficulty,
    settings.autoPickPrimaryMana,
    settings.turnTimerEnabled,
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

  const playerDeck = allDecks.find((d) => d.id === selectedDeckId) ?? allDecks[0];
  const botDeck = selectedAiDeckId === 'random' ? null : allDecks.find((d) => d.id === selectedAiDeckId) ?? null;
  const playerValid = Boolean(playerDeck && isDeckPlayable(playerDeck));
  const botValid = selectedAiDeckId === 'random' || Boolean(botDeck && isDeckPlayable(botDeck));
  const canStart = playerValid && botValid;

  const handleStart = () => {
    if (!canStart) return;
    sfx.play('click');
    updateSettings({
      playerDeckId: selectedDeckId,
      aiDeckId: selectedAiDeckId,
      aiDifficulty: selectedDifficulty,
      autoPickPrimaryMana: autoPick,
      turnTimerEnabled: turnTimer,
    });
    if (localBotReplay.status().enabled !== botLearning) {
      localBotReplay.setEnabled(botLearning);
    }
    onClose();
    if (onConfirmStart) {
      onConfirmStart();
    } else {
      startMatch();
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bot-setup-title"
        data-testid="bot-match-setup-modal"
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-w-5xl w-full max-h-[94dvh] overflow-y-auto tavern-scroll rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright p-3.5 sm:p-5 shadow-2xl space-y-3.5"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-tavern-gold/30 pb-2.5">
            <div className="min-w-0">
              <h2
                id="bot-setup-title"
                className="font-display font-extrabold text-xl sm:text-2xl text-tavern-gold-bright truncate"
              >
                {t('ตั้งค่าแมตช์กับบอท', 'Bot Match Setup')}
              </h2>
              <p className="text-[11.5px] text-tavern-parchment/75">
                {t(
                  'เลือกเด็คของคุณ เด็คคู่ต่อสู้ และระดับความยากในหน้าเดียว · จำค่าล่าสุดให้อัตโนมัติ',
                  'Pick your deck, bot opponent, and difficulty in one place · remembers your last setup',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('ปิดหน้าต่างตั้งค่าแมตช์กับบอท', 'Close bot match setup')}
              className="p-2 rounded-xl bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Live Matchup Summary Banner */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 rounded-2xl border border-tavern-gold/35 bg-black/45 px-3 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {playerDeck && <DeckMiniAvatars colors={playerDeck.colors} />}
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                  {t('เด็คของคุณ', 'Your Deck')}
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-tavern-parchment truncate">
                  {playerDeck ? t(playerDeck.name, playerDeck.nameEn) : '—'}
                </div>
                {playerDeck && !playerValid && (
                  <div className="text-[10px] font-bold text-rose-300">
                    {t('เด็คไม่ครบ 40 ใบหรือมีการ์ดใช้ไม่ได้', 'Deck incomplete or unavailable')}
                  </div>
                )}
              </div>
            </div>

            <div className="px-2.5 py-1 rounded-full border border-tavern-gold/50 bg-tavern-wood/90 font-display font-extrabold text-xs text-tavern-gold-bright">
              VS
            </div>

            <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300/90">
                  {t('เด็คบอท AI', 'Bot Deck')}
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-tavern-parchment truncate">
                  {botDeck
                    ? t(botDeck.name, botDeck.nameEn)
                    : t('สุ่มเด็คอัตโนมัติ (Random)', 'Random Deck')}
                </div>
                {botDeck && !botValid && (
                  <div className="text-[10px] font-bold text-rose-300">
                    {t('เด็คบอทไม่พร้อมเล่น', 'Bot deck invalid')}
                  </div>
                )}
              </div>
              {botDeck ? (
                <DeckMiniAvatars colors={botDeck.colors} />
              ) : (
                <span className="w-8 h-8 rounded-full border border-rose-400/50 bg-rose-950/70 grid place-items-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-rose-200" />
                </span>
              )}
            </div>
          </div>

          {/* 4 Fair Difficulty Tiers */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-tavern-parchment/85">
                {t('ระดับความยากของบอท (ยุติธรรม 100% ทุกระดับ)', 'Bot Difficulty (100% Fair All Tiers)')}
              </span>
              <span className="text-[10.5px] text-tavern-parchment/60 hidden sm:inline">
                {selectedDifficulty === 'nightmare'
                  ? t('ค้นหาลึกสุดใน Web Worker (~1.5–2.5 วิ/แอ็กชัน)', 'Deepest Web Worker search (~1.5–2.5s/move)')
                  : selectedDifficulty === 'master'
                    ? t('จำลองหลายเทิร์นใน Web Worker (~0.6–1.0 วิ/แอ็กชัน)', 'Multi-turn Web Worker search (~0.6–1.0s/move)')
                    : t('ตอบสนองทันที (<0.1 วิ)', 'Instant response (<0.1s)')}
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {DIFFICULTY_TIERS.map((tier) => {
                const active = selectedDifficulty === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      sfx.play('click');
                      setSelectedDifficulty(tier.id);
                    }}
                    className={`text-left p-2.5 rounded-xl border-2 transition-all ${
                      active
                        ? `${tier.accent} shadow-md`
                        : 'border-tavern-gold/20 bg-black/30 text-tavern-parchment/80 hover:border-tavern-gold/55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display font-extrabold text-xs sm:text-sm">
                        {locale === 'en' ? tier.titleEn : `${tier.titleTh} (${tier.titleEn})`}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-black/40 border border-current/30 text-[9.5px] font-bold flex-shrink-0">
                        {t(tier.badgeTh, tier.badgeEn)}
                      </span>
                    </div>
                    <p className="text-[10.5px] opacity-80 leading-snug mt-1">
                      {t(tier.descTh, tier.descEn)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Side Switcher */}
          <div className="grid grid-cols-2 gap-1.5 lg:hidden">
            <button
              type="button"
              aria-pressed={mobileSide === 'player'}
              onClick={() => setMobileSide('player')}
              className={`py-2 rounded-xl border text-xs font-extrabold ${
                mobileSide === 'player'
                  ? 'border-tavern-gold-bright bg-tavern-wood-light text-tavern-gold-bright'
                  : 'border-tavern-gold/25 bg-black/35 text-tavern-parchment/75'
              }`}
            >
              {t('เลือกเด็คของคุณ', 'Pick Your Deck')}
            </button>
            <button
              type="button"
              aria-pressed={mobileSide === 'bot'}
              onClick={() => setMobileSide('bot')}
              className={`py-2 rounded-xl border text-xs font-extrabold ${
                mobileSide === 'bot'
                  ? 'border-rose-400 bg-rose-950/55 text-rose-100'
                  : 'border-tavern-gold/25 bg-black/35 text-tavern-parchment/75'
              }`}
            >
              {t('เลือกเด็คบอท AI', 'Pick Bot Deck')}
            </button>
          </div>

          {/* Matchup VS Side-by-Side Deck Pickers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className={mobileSide === 'player' ? 'block' : 'hidden lg:block'}>
              <DeckPickerColumn
                side="player"
                title={t('เด็คของคุณ', 'Your Deck')}
                selectedId={selectedDeckId}
                onSelect={setSelectedDeckId}
                monoDecks={monoDecks}
                guildDecks={guildDecks}
                customDecks={customDecks}
                allDecks={allDecks}
                onOpenDeckBuilder={() => setDeckBuilderOpen(true)}
              />
            </div>
            <div className={mobileSide === 'bot' ? 'block' : 'hidden lg:block'}>
              <DeckPickerColumn
                side="bot"
                title={t('เด็คบอท AI', 'Bot Deck')}
                selectedId={selectedAiDeckId}
                onSelect={setSelectedAiDeckId}
                monoDecks={monoDecks}
                guildDecks={guildDecks}
                customDecks={customDecks}
                allDecks={allDecks}
                allowRandomOption
              />
            </div>
          </div>

          {/* Footer: Quick Match Options + Primary Launch CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-tavern-gold/25">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-tavern-parchment/85">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPick}
                  onChange={(e) => setAutoPick(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400 rounded"
                />
                <Zap className="w-3.5 h-3.5 text-cyan-300" />
                <span>{t('Auto-Pick มานาสีหลัก', 'Auto-Pick Primary Mana')}</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={turnTimer}
                  onChange={(e) => setTurnTimer(e.target.checked)}
                  className="w-4 h-4 accent-amber-400 rounded"
                />
                <Clock className="w-3.5 h-3.5 text-amber-300" />
                <span>{t('จับเวลาเทิร์น', 'Turn Timer')}</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={botLearning}
                  onChange={(e) => setBotLearning(e.target.checked)}
                  className="w-4 h-4 accent-emerald-400 rounded"
                />
                <Bot className="w-3.5 h-3.5 text-emerald-300" />
                <span>{t('ให้บอทเรียนจากแมตช์', 'Bot Learns Locally')}</span>
              </label>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-tavern-wood border border-tavern-gold/40 text-xs font-bold text-tavern-parchment hover:brightness-110"
              >
                {t('ยกเลิก', 'Cancel')}
              </button>
              <button
                type="button"
                data-testid="bot-setup-confirm-start"
                disabled={!canStart}
                onClick={handleStart}
                className="min-h-[44px] px-6 py-2 rounded-xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-tavern-ink font-display font-extrabold text-sm border border-tavern-gold-bright flex items-center gap-1.5 shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {t(
                    confirmLabelTh ?? 'เริ่มแมตช์กับบอท',
                    confirmLabelEn ?? 'Start Bot Match',
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {deckBuilderOpen && (
        <Suspense fallback={null}>
          <LazyDeckBuilderModal
            open
            onClose={() => setDeckBuilderOpen(false)}
            onSelectDeck={(deckId) => {
              setSelectedDeckId(deckId);
            }}
          />
        </Suspense>
      )}
    </>
  );
};

// Re-export under legacy name so GameOverModal and any other callers stay 100% compatible
export const HeroSelectModal = BotMatchSetupModal;
