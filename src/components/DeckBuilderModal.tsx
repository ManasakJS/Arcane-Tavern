import { findCardDef } from '@/engine/cardRegistry';
import { addMidasDeckCard, removeMidasDeckCard, midasDeckLimit, isMidasDeckSizeLegal } from '@/engine/midasCampaignRules';
import { isDeckCardAvailable, isCollectionCardVisible } from '@/engine/deckVisibility';
import { MAX_COPIES_BY_RARITY, maxCopiesPerCard } from '@/engine/deckRules';
import { cardText, useLocale } from '../i18n/Locale';
import { ManaCrest } from './ManaCrest';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  Plus,
  Minus,
  Save,
  Trash2,
  Crown,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  CopyPlus,
  FilePlus2,
} from '@/components/ArcaneIcons';
import type {
  CardColor,
  CardDefinition,
  CardRarity,
  CardSet,
  CardType,
  DeckPreset,
  ManaColor,
} from '@/engine/types';
import {
  createEmptyManaPool,
  DECK_SIZE,
  getAllCards,
  getAllDecks,
  getCardDef,
  getColorDef,
  MANA_COLOR_ORDER,
} from '@/engine/index';
import { deriveDeckColors, validateCustomDeck } from '@/storage/customDecks';
import { decodeDeckCode, encodeDeckCode, MAX_DECK_CODE_LENGTH } from '@/storage/deckCode';
import { sfx } from '@/audio/sfx';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useGameStore } from '@/store/useGameStore';
import { CardView, ManaCostPips } from './CardView';
import { DeckCardDetail } from './DeckCardDetail';

export interface DeckBuilderModalProps {
  open: boolean;
  onClose: () => void;
  onSelectDeck?: (deckId: string) => void;
  mode?: 'deck' | 'collection';
  initialDetailId?: string | null;
}

type ColorFilter = 'ALL' | CardColor;
type TypeFilter = 'ALL' | CardType;
type CostFilter = 'ALL' | '0' | '1' | '2' | '3' | '4' | '5+';
type RarityFilter = 'ALL' | CardRarity;
type SetFilter = 'ALL' | CardSet;

// The lobby unmounts while practicing a card. Only restore the view when
// the lobby returns with the same practice card, not on a normal new visit.
type CollectionPracticeView = {
  cardId: string;
  searchQuery: string;
  colorFilter: ColorFilter;
  typeFilter: TypeFilter;
  costFilter: CostFilter;
  rarityFilter: RarityFilter;
  setFilter: SetFilter;
  page: number;
  scrollTop: number;
};
let lastPracticeView: CollectionPracticeView | undefined;

const COLOR_FILTERS: { id: ColorFilter; label: string; dot: string }[] = [
  { id: 'ALL', label: 'ทั้งหมด', dot: 'bg-stone-300' },
  { id: 'YELLOW', label: 'Y', dot: 'bg-yellow-400' },
  { id: 'WHITE', label: 'W', dot: 'bg-slate-100' },
  { id: 'BLUE', label: 'U', dot: 'bg-sky-400' },
  { id: 'BLACK', label: 'B', dot: 'bg-purple-400' },
  { id: 'RED', label: 'R', dot: 'bg-red-500' },
  { id: 'GREEN', label: 'G', dot: 'bg-emerald-500' },
  { id: 'GRAY', label: 'C', dot: 'bg-slate-400' },
  { id: 'MULTI', label: 'Multi', dot: 'bg-gradient-to-r from-amber-300 to-sky-400' },
  { id: 'COLORLESS', label: 'ไร้สี', dot: 'bg-stone-500' },
];

const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: 'ALL', label: 'ทุกชนิด' },
  { id: 'CREATURE', label: 'Creature' },
  { id: 'INSTANT', label: 'Instant' },
  { id: 'SORCERY', label: 'Sorcery' },
  { id: 'FIELD', label: 'Field' },
  { id: 'ALTAR', label: 'Altar' },
];

const COLLECTION_PAGE_SIZE = 48;

const COST_FILTERS: CostFilter[] = ['ALL', '0', '1', '2', '3', '4', '5+'];

const RARITY_FILTERS: { id: RarityFilter; labelTh: string; labelEn: string; activeClass: string }[] = [
  { id: 'ALL', labelTh: 'ทุกระดับ', labelEn: 'All Rarities', activeClass: 'bg-tavern-gold text-tavern-ink border-tavern-gold-bright' },
  { id: 'COMMON', labelTh: 'Common', labelEn: 'Common', activeClass: 'bg-stone-300 text-stone-950 border-stone-100' },
  { id: 'RARE', labelTh: 'Rare', labelEn: 'Rare', activeClass: 'bg-sky-500 text-white border-sky-200' },
  { id: 'EPIC', labelTh: 'Epic', labelEn: 'Epic', activeClass: 'bg-purple-500 text-white border-purple-200' },
  { id: 'LEGENDARY', labelTh: 'Legendary', labelEn: 'Legendary', activeClass: 'bg-amber-400 text-amber-950 border-amber-100' },
];

const SET_FILTERS: { id: SetFilter; labelTh: string; labelEn: string; activeClass: string }[] = [
  { id: 'ALL', labelTh: 'ทุกชุด', labelEn: 'All Sets', activeClass: 'bg-tavern-gold text-tavern-ink border-tavern-gold-bright' },
  { id: 'STANDARD', labelTh: 'มาตรฐาน', labelEn: 'Standard', activeClass: 'bg-emerald-500 text-emerald-950 border-emerald-200' },
  { id: 'CAMPAIGN', labelTh: 'แคมเปญ', labelEn: 'Campaign', activeClass: 'bg-indigo-500 text-white border-indigo-200' },
];

const PIP_BAR_COLOR: Record<ManaColor, string> = {
  YELLOW: 'bg-yellow-400 text-amber-950 border-yellow-100',
  WHITE: 'bg-slate-100 text-slate-900 border-white',
  BLUE: 'bg-sky-500 text-white border-sky-200',
  BLACK: 'bg-purple-600 text-white border-purple-300',
  RED: 'bg-red-600 text-white border-red-300',
  GREEN: 'bg-emerald-600 text-white border-emerald-300',
  GRAY: 'bg-slate-500 text-white border-slate-300',
};

export const DeckBuilderModal: React.FC<DeckBuilderModalProps> = ({
  open,
  onClose,
  onSelectDeck,
  mode = 'deck',
  initialDetailId,
}) => {
  const collection = mode === 'collection';
  const { locale, t } = useLocale();
  const customDecks = useGameStore((s) => s.customDecks);
  const saveCustomDeck = useGameStore((s) => s.saveCustomDeck);
  const deleteCustomDeck = useGameStore((s) => s.deleteCustomDeck);
  const startCardPractice = useGameStore((s) => s.startCardPractice);
  const practiceAvailable = useGameStore((s) => s.online.matchmakingStatus === 'IDLE' && !s.online.roomJoinPending);
  const { isMobile, isTouch } = useViewportMode();

  const presetDecks = useMemo(() => getAllDecks(), []);
  const galleryCards = useMemo(
    () =>
      getAllCards()
        .filter((c) => collection ? isCollectionCardVisible(c) : isDeckCardAvailable(c))
        .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name)),
    [collection],
  );

  const [mobileTab, setMobileTab] = useState<'GALLERY' | 'DECK'>('GALLERY');
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [deckName, setDeckName] = useState(() =>
    presetDecks[0] ? `${presetDecks[0].name} (Custom)` : 'เด็คผสมพลังใหม่',
  );
  const [draftCardIds, setDraftCardIds] = useState(() => [...(presetDecks[0]?.cardIds ?? [])]);
  const [practiceView] = useState(() =>
    collection && initialDetailId && lastPracticeView?.cardId === initialDetailId
      ? lastPracticeView : undefined,
  );
  const [searchQuery, setSearchQuery] = useState(practiceView?.searchQuery ?? '');
  const [colorFilter, setColorFilter] = useState<ColorFilter>(practiceView?.colorFilter ?? 'ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(practiceView?.typeFilter ?? 'ALL');
  const [costFilter, setCostFilter] = useState<CostFilter>(practiceView?.costFilter ?? 'ALL');
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>(practiceView?.rarityFilter ?? 'ALL');
  const [setFilter, setSetFilter] = useState<SetFilter>(practiceView?.setFilter ?? 'ALL');
  const [galleryPage, setGalleryPage] = useState(practiceView?.page ?? 0);
  const searchInput = useRef<HTMLInputElement>(null);
  const galleryScroll = useRef<HTMLDivElement>(null);
  const modalRoot = useRef<HTMLDivElement>(null);
  const [hoverPreviewCardId, setHoverPreviewCardId] = useState<string | null>(null);
  const [detailCard, setDetailCard] = useState<CardDefinition | null>(() => collection ? galleryCards.find(card => card.id === initialDetailId) ?? null : null);
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const openCardDetail = (card: CardDefinition, trigger: HTMLButtonElement) => {
    detailTrigger.current = trigger;
    setDetailCard(card);
  };
  const closeCardDetail = () => {
    const trigger = detailTrigger.current;
    setDetailCard(null);
    // Focus after the modal is removed; the browser enforces top-layer focus while open.
    requestAnimationFrame(() => (trigger ?? searchInput.current)?.focus({ preventScroll: collection }));
  };
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [deckCodeOpen, setDeckCodeOpen] = useState(false);
  const [deckCodeText, setDeckCodeText] = useState('');
  const [deckCodeError, setDeckCodeError] = useState<string | null>(null);
  const [manualCopy, setManualCopy] = useState(false);
  const deckCodeInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!open || !deckCodeOpen) return;
    const input = deckCodeInput.current;
    input?.focus();
    if (manualCopy) input?.select();
  }, [open, deckCodeOpen, manualCopy]);


  useEffect(() => {
    if (open) setStatusMessage(null);
    else {
      setDetailCard(null);
      setDeckCodeOpen(false);
      setDeckCodeText('');
      setDeckCodeError(null);
      setManualCopy(false);
    }
    if (open && collection && !initialDetailId) searchInput.current?.focus();
  }, [open, collection]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !detailCard && !e.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, detailCard]);

  const cardCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const id of draftCardIds) {
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [draftCardIds]);

  const filteredGallery = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return galleryCards.filter((card) => {
      if (colorFilter !== 'ALL') {
        if (colorFilter === 'MULTI') {
          if (card.color !== 'MULTI') return false;
        } else if (colorFilter === 'COLORLESS') {
          if (card.color !== 'COLORLESS') return false;
        } else {
          const matchesColor =
            card.color === colorFilter || card.colors.includes(colorFilter);
          if (!matchesColor) return false;
        }
      }
      if (typeFilter !== 'ALL' && card.type !== typeFilter) return false;
      if (rarityFilter !== 'ALL' && (card.rarity ?? 'COMMON') !== rarityFilter) return false;
      if (setFilter !== 'ALL' && card.cardSet !== setFilter) return false;
      if (costFilter !== 'ALL') {
        if (costFilter === '5+') {
          if (card.cost < 5) return false;
        } else if (card.cost !== Number(costFilter)) {
          return false;
        }
      }
      if (q) {
        const hay = `${card.name} ${card.nameEn} ${card.description} ${cardText(locale, card).description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [galleryCards, colorFilter, typeFilter, rarityFilter, setFilter, costFilter, searchQuery, locale]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    colorFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    costFilter !== 'ALL' ||
    rarityFilter !== 'ALL' ||
    setFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setColorFilter('ALL');
    setTypeFilter('ALL');
    setCostFilter('ALL');
    setRarityFilter('ALL');
    setSetFilter('ALL');
    setGalleryPage(0);
  };
  const pageCount = Math.max(1, Math.ceil(filteredGallery.length / COLLECTION_PAGE_SIZE));
  const activePage = Math.min(galleryPage, pageCount - 1);
  const visibleGallery = useMemo(
    () =>
      filteredGallery.slice(
        activePage * COLLECTION_PAGE_SIZE,
        (activePage + 1) * COLLECTION_PAGE_SIZE,
      ),
    [filteredGallery, activePage],
  );
  const previousGallery = useRef<{ page: number; cards: CardDefinition[] }>();
  useLayoutEffect(() => {
    if (!open || !galleryScroll.current) return;
    const previous = previousGallery.current;
    // Avoid resetting the restored scroll on StrictMode's repeated mount effect.
    if (previous?.page === activePage && previous.cards === filteredGallery) return;
    galleryScroll.current.scrollTop = previous ? 0 : (collection ? (practiceView?.scrollTop ?? 0) : 0);
    previousGallery.current = { page: activePage, cards: filteredGallery };
  }, [open, collection, activePage, filteredGallery, practiceView]);

  const { deckEntries, manaCurve, maxBucket, pipCounts, unavailableSlots } = useMemo(() => {
    const buckets = [0, 0, 0, 0, 0, 0, 0, 0];
    const pips = createEmptyManaPool();

    let unavailableSlots = 0;
    for (const id of draftCardIds) {
      const def = findCardDef(id);
      if (!isDeckCardAvailable(def)) { unavailableSlots++; continue; }
      buckets[Math.min(7, def.cost)] += 1;
      for (const c of MANA_COLOR_ORDER) {
        pips[c] += def.manaCost.colored[c] ?? 0;
      }
    }

    const entries = Array.from(cardCounts.entries())
      .flatMap(([id,count])=>{const card=findCardDef(id);return isDeckCardAvailable(card)?[{card,count}]:[];})
      .sort((a, b) => a.card.cost - b.card.cost || a.card.name.localeCompare(b.card.name));

    return {
      deckEntries: entries,
      unavailableSlots,
      manaCurve: buckets,
      maxBucket: Math.max(1, ...buckets),
      pipCounts: pips,
    };
  }, [draftCardIds, cardCounts]);

  const validation = useMemo(
    () => validateCustomDeck(draftCardIds, getCardDef, locale),
    [draftCardIds, locale],
  );

  const derivedColors = useMemo(
    () => deriveDeckColors(draftCardIds, getCardDef),
    [draftCardIds],
  );

  const deckLimit = midasDeckLimit(draftCardIds);
  if (!open) return null;

  const addCard = (card: CardDefinition) => {
    const maxCopies = maxCopiesPerCard(card.rarity);
    setDraftCardIds((prev) => {
      const next = addMidasDeckCard(prev,card.id);
      if (!next || prev.filter((id) => id === card.id).length >= maxCopies) {
        sfx.play('invalid');
        return prev;
      }
      sfx.play('click');
      return next;
    });
    setStatusMessage(null);
  };

  const removeCard = (cardId: string) => {
    setDraftCardIds((prev) => {
      const idx = prev.lastIndexOf(cardId);
      if (idx < 0) return prev;
      sfx.play('click');
      return removeMidasDeckCard(prev,cardId);
    });
    setStatusMessage(null);
  };

  const handleLoadTemplate = (deckId: string) => {
    const custom = customDecks.find((d) => d.id === deckId);
    if (custom) {
      setEditingDeckId(custom.id);
      setDeckName(custom.name);
      setDraftCardIds([...custom.cardIds]);
      setStatusMessage(t(`โหลดเด็ค "${custom.name}" เพื่อแก้ไข`, `Load "${custom.name}" to edit`));
      return;
    }
    const preset = presetDecks.find((d) => d.id === deckId);
    if (preset) {
      setEditingDeckId(null);
      setDeckName(`${preset.name} (Custom)`);
      setDraftCardIds([...preset.cardIds]);
      setStatusMessage(t(`คัดลอกต้นแบบจาก "${preset.name}"`, `Copy the "${preset.name}" preset`));
    }
  };

  const handleNewBlank = () => {
    setEditingDeckId(null);
    setDeckName('เด็คใหม่ของฉัน');
    setDraftCardIds([]);
    setStatusMessage(t(`เริ่มสร้างเด็คใหม่ (0/${DECK_SIZE})`, `New deck (0/${DECK_SIZE})`));
  };

  const handleCopyDeck = async () => {
    if (!validation.valid) return;
    const name = deckName.trim() || t('เด็คสร้างเอง', 'Custom deck');
    const code = encodeDeckCode(name, draftCardIds);
    setDeckCodeError(null);
    try {
      await navigator.clipboard.writeText(code);
      setStatusMessage(t('คัดลอกโค้ดเด็คแล้ว ส่งให้เพื่อนได้เลย', 'Deck code copied. Ready to share!'));
    } catch {
      setDeckCodeText(code);
      setManualCopy(true);
      setDeckCodeOpen(true);
      deckCodeInput.current?.focus();
      deckCodeInput.current?.select();
      setStatusMessage(t('แตะค้างที่ช่องโค้ดเพื่อคัดลอก', 'Copy the selected deck code manually.'));
    }
  };

  const handleImportDeck = () => {
    const result = decodeDeckCode(deckCodeText, getCardDef, locale);
    if (!result.ok) {
      setDeckCodeError(result.reason === 'rules'
        ? result.errors[0]
        : t('โค้ดเด็คไม่ถูกต้อง กรุณาคัดลอกโค้ดให้ครบ', 'Invalid deck code. Copy the entire code.'));
      return;
    }
    setEditingDeckId(null);
    setDeckName(result.name || t('เด็คนำเข้า', 'Imported deck'));
    setDraftCardIds(result.cardIds);
    setMobileTab('DECK');
    setDeckCodeOpen(false);
    setManualCopy(false);
    setDeckCodeText('');
    setDeckCodeError(null);
    setStatusMessage(t('จัดเด็คจากโค้ดแล้ว กดบันทึกเพื่อเก็บเป็นเด็คใหม่', 'Deck loaded. Save it as a new deck.'));
  };

  const handleSave = (andSelect = false) => {
    if (!validation.valid) {
      sfx.play('invalid');
      return;
    }
    sfx.play('click');
    const trimmedName = deckName.trim() || 'เด็คสร้างเอง';
    const colors = derivedColors.length > 0 ? derivedColors : (['WHITE'] as ManaColor[]);
    const primaryColor: CardColor =
      colors.length > 1 ? 'MULTI' : colors.length === 1 ? colors[0] : 'COLORLESS';
    const accentColor =
      colors.length > 0 ? getColorDef(colors[0]).accentColor : '#d4a84f';

    const id = editingDeckId ?? `custom_${Date.now()}`;
    const newDeck: DeckPreset = {
      id,
      name: trimmedName,
      nameEn: trimmedName,
      color: primaryColor,
      colors,
      isCustom: true,
      description: `เด็คสร้างเอง (${colors.map((c) => getColorDef(c).nameEn).join('/')})`,
      accentColor,
      cardIds: [...draftCardIds],
    };

    saveCustomDeck(newDeck);
    setEditingDeckId(id);
    setStatusMessage(t(`บันทึกเด็ค "${trimmedName}" เรียบร้อย!`, `Saved "${trimmedName}"!`));
    if (andSelect) {
      onSelectDeck?.(id);
      onClose();
    }
  };

  const handleDelete = () => {
    if (!editingDeckId) return;
    deleteCustomDeck(editingDeckId);
    setEditingDeckId(null);
    setDeckName('เด็คใหม่ของฉัน');
    setDraftCardIds([]);
    setStatusMessage(t("ลบเด็คเรียบร้อยแล้ว"));
  };

  const progressPct = Math.min(100, Math.round((draftCardIds.length / deckLimit) * 100));

  return (
    <div
      ref={modalRoot}
      role="dialog"
      aria-modal="true"
      aria-labelledby={collection ? 'card-collection-title' : 'deck-builder-title'}
      onKeyDown={(event) => {
        if (!collection || detailCard || event.key !== 'Tab') return;
        const controls = modalRoot.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input');
        const first = controls?.[0], last = controls?.[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-7xl w-full h-[94dvh] max-h-[94dvh] rounded-2xl sm:rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright shadow-[0_24px_70px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <header className="px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-tavern-gold/30 bg-black/35 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-5 h-5 text-tavern-gold-bright flex-shrink-0" />
            <div className="min-w-0">
              <h2
                id={collection ? 'card-collection-title' : 'deck-builder-title'}
                className="font-display font-extrabold text-base sm:text-xl text-tavern-gold-bright truncate"
              >{collection ? t('คลังการ์ด', 'Card Collection') : t(`จัดเด็ค 7 สี (${DECK_SIZE} ใบ)`, `Deck Builder — 7 Colors (${DECK_SIZE} Cards)`)}</h2>
              {collection ? (
                <p aria-live="polite" className="text-xs text-tavern-parchment/75">
                  {t(`${filteredGallery.length} จาก ${galleryCards.length} ใบ`, `${filteredGallery.length} of ${galleryCards.length} cards`)}
                </p>
              ) : <p className="text-[11px] text-tavern-parchment/75">
                {t('จำนวนสูงสุดต่อชื่อการ์ด', 'Copies per card')}: {' '}
                <span className="inline-block">Common {MAX_COPIES_BY_RARITY.COMMON}</span>{' · '}
                <span className="inline-block">Rare {MAX_COPIES_BY_RARITY.RARE}</span>{' · '}
                <span className="inline-block">Epic {MAX_COPIES_BY_RARITY.EPIC}</span>{' · '}
                <span className="inline-block">Legendary {MAX_COPIES_BY_RARITY.LEGENDARY}</span>
              </p>}
            </div>
          </div>

          <div className={`flex items-center gap-1.5 sm:gap-2 justify-end ${collection ? "" : "w-full sm:w-auto"}`}>
            {!collection && <>
            {/* Load Preset or Custom Deck Selector */}
            <label className="sr-only" htmlFor="load-template-select">{t("โหลดเด็คตัวอย่างหรือเด็คที่บันทึกไว้")}</label>
            <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-0">
              <CopyPlus className="w-4 h-4 text-sky-300 hidden sm:block flex-shrink-0" />
              <select
                id="load-template-select"
                value={editingDeckId ?? ''}
                onChange={(e) => {
                  if (e.target.value) handleLoadTemplate(e.target.value);
                }}
                className="w-full sm:w-auto min-h-[38px] rounded-xl bg-tavern-wood border border-tavern-gold/50 px-2.5 py-1.5 text-xs text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright sm:max-w-[230px]"
              >
                <option value="">{t("-- โหลดเด็คตัวอย่าง / เด็คที่บันทึก --")}</option>
                {customDecks.length > 0 && (
                  <optgroup label={t("เด็คที่สร้างเอง (Custom)")}>
                    {customDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        ★ {t(d.name, d.nameEn)} ({d.cardIds.length}/{midasDeckLimit(d.cardIds)})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={t(`เด็คมาตรฐาน ${presetDecks.length} ชุด (Presets)`, `${presetDecks.length} Preset Decks`)}>
                  {presetDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {t(d.name, d.nameEn)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <button
              type="button"
              onClick={handleNewBlank}
              aria-label={t("สร้างเด็คว่าง", "New empty deck")}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-tavern-wood-light border border-tavern-gold/45 text-xs font-bold text-tavern-parchment hover:border-tavern-gold-bright flex items-center gap-1 flex-shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden sm:inline">{t("เด็คว่าง")}</span>
            </button>
            </>}

            <button
              type="button"
              onClick={onClose}
              aria-label={collection ? t("ปิดคลังการ์ด", "Close collection") : t("ปิดหน้าต่างจัดเด็ค")}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center p-1.5 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Mobile (< lg) 2-Tab Switcher */}
        {!collection && <div className="lg:hidden grid grid-cols-2 gap-2 px-3 py-2 border-b border-tavern-gold/25 bg-black/35">
          <button
            type="button"
            onClick={() => setMobileTab('GALLERY')}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-extrabold transition-colors ${
              mobileTab === 'GALLERY'
                ? 'bg-tavern-gold text-tavern-ink border-tavern-gold-bright shadow'
                : 'bg-tavern-wood/70 text-tavern-parchment/80 border-tavern-gold/30'
            }`}
          >{t("คลังการ์ด (")}{filteredGallery.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('DECK')}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-extrabold transition-colors ${
              mobileTab === 'DECK'
                ? 'bg-gradient-to-r from-cyan-600 to-sky-600 text-white border-cyan-300 shadow'
                : 'bg-tavern-wood/70 text-tavern-parchment/80 border-tavern-gold/30'
            }`}
          >{t("เด็คของฉัน (")}{draftCardIds.length}/{deckLimit})
          </button>
        </div>}

        {/* Main Split Workspace */}
        <div className={`flex-1 min-h-0 grid grid-cols-1 ${collection ? "" : "lg:grid-cols-12"}`}>
          {/* LEFT PANEL: Searchable / Filterable Card Gallery */}
          <section
            className={`${
              collection || mobileTab === 'GALLERY' ? 'flex' : 'hidden'
            } lg:flex ${collection ? "" : "lg:col-span-8"} flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-tavern-gold/25 bg-black/20`}
          >
            {/* Filters Bar */}
            <div className="p-3 border-b border-tavern-gold/20 space-y-2 bg-black/25">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-tavern-gold/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    ref={searchInput}
                    aria-label={t("ค้นหาการ์ด", "Search cards")}
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setGalleryPage(0); }}
                    placeholder={t("ค้นหาชื่อการ์ด หรือความสามารถ...")}
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-tavern-wood border border-tavern-gold/45 text-xs text-tavern-parchment placeholder:text-tavern-parchment/45 focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                  />
                </div>

                {/* Type Filter */}
                <div className="flex items-center gap-1 flex-wrap">
                  {TYPE_FILTERS.map((tf) => (
                    <button
                      key={tf.id}
                      type="button"
                      aria-pressed={typeFilter === tf.id}
                      onClick={() => { setTypeFilter(tf.id); setGalleryPage(0); }}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                        typeFilter === tf.id
                          ? 'bg-tavern-gold text-tavern-ink border-tavern-gold-bright'
                          : 'bg-tavern-wood/70 text-tavern-parchment/80 border-tavern-gold/25 hover:border-tavern-gold/60'
                      }`}
                    >
                      {t(tf.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Color Filter */}
                <div className="flex items-center gap-1 flex-wrap">
                  {COLOR_FILTERS.map((cf) => (
                    <button
                      key={cf.id}
                      type="button"
                      aria-pressed={colorFilter === cf.id}
                      onClick={() => { setColorFilter(cf.id); setGalleryPage(0); }}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                        colorFilter === cf.id
                          ? 'bg-sky-500/25 text-white border-sky-300'
                          : 'bg-tavern-wood/60 text-tavern-parchment/80 border-tavern-gold/25 hover:border-tavern-gold/60'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${cf.dot}`} />
                      <span>{t(cf.label)}</span>
                    </button>
                  ))}
                </div>

                {/* Cost Filter */}
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-bold text-tavern-parchment/70 mr-1">
                    Cost:
                  </span>
                  {COST_FILTERS.map((cost) => (
                    <button
                      key={cost}
                      type="button"
                      aria-pressed={costFilter === cost}
                      onClick={() => { setCostFilter(cost); setGalleryPage(0); }}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-display font-bold transition-colors ${
                        costFilter === cost
                          ? 'bg-cyan-500 text-slate-950 border-cyan-200'
                          : 'bg-tavern-wood/60 text-tavern-parchment/80 border-tavern-gold/25 hover:border-tavern-gold/60'
                      }`}
                    >
                      {cost === 'ALL' ? t("ทั้งหมด") : cost}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Rarity Filter */}
                <div
                  role="group"
                  aria-label={t('กรองระดับการ์ด', 'Filter by rarity')}
                  className="flex items-center gap-1 flex-wrap"
                >
                  {RARITY_FILTERS.map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      aria-pressed={rarityFilter === rf.id}
                      onClick={() => { setRarityFilter(rf.id); setGalleryPage(0); }}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                        rarityFilter === rf.id
                          ? rf.activeClass
                          : 'bg-tavern-wood/60 text-tavern-parchment/80 border-tavern-gold/25 hover:border-tavern-gold/60'
                      }`}
                    >
                      {t(rf.labelTh, rf.labelEn)}
                    </button>
                  ))}
                </div>

                {/* Card Set Filter + Reset */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div
                    role="group"
                    aria-label={t('กรองชุดการ์ด', 'Filter by card set')}
                    className="flex items-center gap-1 flex-wrap"
                  >
                    {SET_FILTERS.map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        aria-pressed={setFilter === sf.id}
                        onClick={() => { setSetFilter(sf.id); setGalleryPage(0); }}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                          setFilter === sf.id
                            ? sf.activeClass
                            : 'bg-tavern-wood/60 text-tavern-parchment/80 border-tavern-gold/25 hover:border-tavern-gold/60'
                        }`}
                      >
                        {t(sf.labelTh, sf.labelEn)}
                      </button>
                    ))}
                  </div>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-2.5 py-1 rounded-lg border border-rose-400/50 bg-rose-950/50 text-[11px] font-bold text-rose-200 hover:bg-rose-900/60 hover:border-rose-300 transition-colors"
                    >
                      {t('ล้างตัวกรอง', 'Clear filters')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Gallery Grid */}
            <div ref={galleryScroll} className="flex-1 min-h-0 overflow-y-auto tavern-scroll p-3 sm:p-4">
              {filteredGallery.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-tavern-parchment/60">{t("ไม่พบการ์ดที่ตรงกับเงื่อนไขการค้นหา")}</div>
              ) : (
                <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 ${collection ? "lg:grid-cols-5 xl:grid-cols-6" : ""} gap-3 sm:gap-4 justify-items-center`}>
                  {visibleGallery.map((card) => {
                    const count = cardCounts.get(card.id) ?? 0;
                    const maxCopies = maxCopiesPerCard(card.rarity);
                    const canAdd =
                      count < maxCopies && addMidasDeckCard(draftCardIds,card.id) !== null;

                    return (
                      <div
                        key={card.id}
                        onMouseEnter={() => {
                          if (!collection && !isTouch) setHoverPreviewCardId(card.id);
                        }}
                        onMouseLeave={() => {
                          if (!collection && !isTouch) setHoverPreviewCardId(null);
                        }}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={(event) => openCardDetail(card, event.currentTarget)}
                          aria-haspopup="dialog"
                          aria-label={t(`ดูรายละเอียด ${cardText(locale, card).name}`, `View details for ${cardText(locale, card).name}`)}
                          className="group relative rounded-xl transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright hover:-translate-y-1 cursor-pointer"
                        >
                          <CardView
                            card={card}
                            size={isMobile ? 'xs' : 'sm'}
                            playable={!collection && count > 0}
                            dimmed={!collection && !canAdd && count === 0}
                          />
                        </button>

                        {!collection && <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => removeCard(card.id)}
                            disabled={count <= 0}
                            aria-label={t(`ลด ${cardText(locale, card).name}`, `Remove ${cardText(locale, card).name}`)}
                            className="w-8 h-8 sm:w-6 sm:h-6 rounded-md bg-tavern-wood-light border border-tavern-gold/40 flex items-center justify-center text-tavern-parchment disabled:opacity-30 hover:border-rose-400"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-md font-display font-bold text-xs tabular-nums border ${
                              count === maxCopies
                                ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                                : count > 0
                                ? 'bg-emerald-950/80 border-emerald-400 text-emerald-200'
                                : 'bg-black/40 border-tavern-gold/25 text-tavern-parchment/70'
                            }`}
                          >
                            {count}/{maxCopies}
                          </span>
                          <button
                            type="button"
                            onClick={() => addCard(card)}
                            disabled={!canAdd}
                            aria-label={t(`เพิ่ม ${cardText(locale, card).name}`, `Add ${cardText(locale, card).name}`)}
                            className="w-8 h-8 sm:w-6 sm:h-6 rounded-md bg-tavern-wood-light border border-tavern-gold/40 flex items-center justify-center text-tavern-parchment disabled:opacity-30 hover:border-emerald-400"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {pageCount > 1 && (
              <nav aria-label={collection ? t('หน้าคลังการ์ด', 'Collection pages') : t('หน้ารายการการ์ด', 'Card gallery pages')} className="flex justify-center items-center gap-3 p-2 bg-black/35 border-t border-tavern-gold/25 text-xs text-tavern-parchment">
                <button type="button" disabled={!activePage} onClick={() => setGalleryPage(activePage - 1)}
                  className="min-h-10 px-3 rounded-lg border border-tavern-gold/40 bg-tavern-wood-light disabled:opacity-40 hover:border-tavern-gold-bright">{t('ก่อนหน้า', 'Previous')}</button>
                <span aria-live="polite">{activePage + 1} / {pageCount}</span>
                <button type="button" disabled={activePage >= pageCount - 1} onClick={() => setGalleryPage(activePage + 1)}
                  className="min-h-10 px-3 rounded-lg border border-tavern-gold/40 bg-tavern-wood-light disabled:opacity-40 hover:border-tavern-gold-bright">{t('ถัดไป', 'Next')}</button>
              </nav>
            )}
          </section>

          {/* RIGHT PANEL: Deck Stats, Curve, Color Pips, Card List & Save/Delete */}
          {!collection && <aside
            className={`${
              mobileTab === 'DECK' ? 'flex' : 'hidden'
            } lg:flex lg:col-span-4 flex-col min-h-0 bg-black/35 p-3.5 sm:p-4 space-y-3 overflow-y-auto tavern-scroll`}
          >
            {/* Deck Name + Deck Size Progress */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="custom-deck-name"
                  className="text-xs font-bold text-tavern-gold-bright"
                >{t("ชื่อเด็ค (Deck Name)")}</label>
                <span
                  className={`font-display font-extrabold text-sm tabular-nums ${
                    isMidasDeckSizeLegal(draftCardIds)
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                >
                  {draftCardIds.length}/{deckLimit}{" " + t("ใบ")}</span>
              </div>

              <input
                id="custom-deck-name"
                type="text"
                maxLength={40}
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                className="w-full rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-2 text-sm font-bold text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
              />

              <div className="w-full h-2 rounded-full bg-black/50 border border-tavern-gold/30 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isMidasDeckSizeLegal(draftCardIds)
                      ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                      : 'bg-gradient-to-r from-amber-600 to-amber-300'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-tavern-gold/30 bg-black/30 px-2.5 py-2">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handleCopyDeck} disabled={!validation.valid}
                  className="min-h-11 rounded-lg border border-sky-400/50 px-2 text-xs font-bold text-sky-200 hover:bg-sky-950/80 disabled:opacity-40">
                  {t('คัดลอกเด็ค', 'Copy deck code')}
                </button>
                <button type="button" aria-expanded={deckCodeOpen} aria-controls="deck-code-panel"
                  onClick={() => {
                    setDeckCodeOpen(!deckCodeOpen);
                    setManualCopy(false);
                    setDeckCodeError(null);
                    setDeckCodeText('');
                    setStatusMessage(null);
                  }}
                  className="min-h-11 rounded-lg border border-tavern-gold/55 px-2 text-xs font-bold text-tavern-gold-bright hover:bg-tavern-wood-light">
                  {t('วางโค้ดเด็ค', 'Paste deck code')}
                </button>
              </div>
              {deckCodeOpen && (
                <div id="deck-code-panel" className="space-y-2">
                  <label htmlFor="deck-code-text" className="text-xs text-tavern-parchment">
                    {manualCopy ? t('โค้ดสำหรับคัดลอก', 'Code to copy') : t('โค้ดเด็ค', 'Deck code')}
                  </label>
                  <textarea id="deck-code-text" ref={deckCodeInput} rows={3} spellCheck={false}
                    autoCapitalize="off" autoCorrect="off" maxLength={MAX_DECK_CODE_LENGTH}
                    aria-invalid={Boolean(deckCodeError)} aria-describedby="deck-code-help"
                    readOnly={manualCopy} value={deckCodeText}
                    onChange={(e) => { setDeckCodeText(e.target.value); setDeckCodeError(null); }}
                    className="w-full resize-y rounded-lg border border-tavern-gold/40 bg-tavern-wood px-2 py-2 text-sm text-tavern-parchment focus:ring-2 focus:ring-tavern-gold-bright"
                  />
                  <p id="deck-code-help" className="text-[11px] text-tavern-parchment/80">
                    {manualCopy ? t('เลือกและคัดลอกโค้ดนี้ได้เลย', 'Select and copy this code.')
                      : t('จัดแทนฉบับร่างในหน้านี้เท่านั้น ไม่ทับเด็คที่บันทึกไว้', 'Replaces the draft on this screen only. Saved decks are not overwritten.')}
                  </p>
                  {deckCodeError && <p role="alert" className="text-xs text-rose-300">{deckCodeError}</p>}
                  {!manualCopy && <button type="button" onClick={handleImportDeck} disabled={!deckCodeText.trim()}
                    className="min-h-11 w-full rounded-lg border border-tavern-gold bg-tavern-wood-light px-3 text-xs font-bold text-tavern-gold-bright disabled:opacity-40">
                    {t('จัดเด็คจากโค้ด', 'Load deck from code')}
                  </button>}
                </div>
              )}
            </div>

            {/* Color Pip Distribution & Derived Identity */}
            <div className="rounded-xl bg-black/30 border border-tavern-gold/25 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-tavern-parchment/85">{t("อัตลักษณ์สี & สัดส่วน Pip มานา")}</span>
                <span className="text-tavern-gold/90 font-semibold">
                  {derivedColors.length > 0
                    ? derivedColors.map((c) => getColorDef(c).nameEn).join(' / ')
                    : 'Colorless'}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {MANA_COLOR_ORDER.map((c) => {
                  return (
                    <div
                      key={c}
                      className={`px-1 py-1 rounded-lg border flex items-center justify-center gap-0.5 text-center text-[10px] font-display font-extrabold tabular-nums ${PIP_BAR_COLOR[c]}`}
                    >
                      <ManaCrest color={c} title={getColorDef(c).nameEn} className="w-3.5 h-3.5"/>
                      <span>{pipCounts[c]}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mana Curve Mini Chart */}
            <div className="rounded-xl bg-black/30 border border-tavern-gold/25 p-2.5">
              <div className="text-[11px] font-bold text-tavern-parchment/85 mb-1.5">{t("กราฟค่าร่าย (Mana Curve)")}</div>
              <div className="grid grid-cols-8 gap-1 items-end h-14">
                {manaCurve.map((count, idx) => {
                  const pct = Math.round((count / maxBucket) * 100);
                  return (
                    <div key={idx} className="flex flex-col items-center justify-end h-full">
                      <span className="text-[9px] font-bold text-sky-200 tabular-nums">
                        {count > 0 ? count : ''}
                      </span>
                      <div className="w-full flex-1 flex items-end bg-black/35 rounded-t px-0.5">
                        <div
                          className="w-full rounded-t-sm bg-gradient-to-t from-blue-700 via-sky-500 to-cyan-300"
                          style={{
                            height: `${count === 0 ? 4 : Math.max(16, pct)}%`,
                            opacity: count === 0 ? 0.25 : 1,
                          }}
                        />
                      </div>
                      <span className="text-[9px] font-display font-bold text-tavern-gold mt-0.5">
                        {idx === 7 ? '7+' : idx}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Hover Zoom Preview (compact) */}
            {hoverPreviewCardId && (
              <div className="hidden xl:flex justify-center py-1">
                <CardView cardId={hoverPreviewCardId} size="sm" />
              </div>
            )}

            {unavailableSlots > 0 && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-950/50 p-3 text-xs text-amber-200">
                <p>{t(`มีช่องการ์ดที่ไม่สามารถใช้ได้ ${unavailableSlots} ช่อง`, `${unavailableSlots} unavailable card slots`)}</p>
                <p>{t('นำช่องเหล่านี้ออกจากเด็คร่างแล้วเพิ่มการ์ดใบใหม่ เด็คที่บันทึกไว้จะยังไม่เปลี่ยนจนกว่าจะกดบันทึก', 'Remove these slots from the draft and add replacements. The saved deck will not change until you save.')}</p>
                <button type="button" className="mt-2 px-3 py-2 rounded border border-amber-300"
                  onClick={() => {
                    setDraftCardIds(prev => prev.filter(id => isDeckCardAvailable(findCardDef(id))));
                    setHoverPreviewCardId(null);
                    setStatusMessage(null);
                  }}>
                  {t('นำช่องที่ใช้ไม่ได้ออกจากเด็คร่าง', 'Remove unavailable slots from draft')}
                </button>
              </div>
            )}
            {/* Deck Card List */}
            <div className="flex-1 min-h-[150px] overflow-y-auto tavern-scroll pr-1 space-y-1">
              {deckEntries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-tavern-parchment/55 text-center p-4 border border-dashed border-tavern-gold/25 rounded-xl">{t("กด + ใต้การ์ดในคลังเพื่อเพิ่มเข้าเด็ค", "Press + under a card in the collection to add it to your deck.")}</div>
              ) : (
                deckEntries.map(({ card, count }) => {
                  const isLegendary = card.rarity === 'LEGENDARY';
                  const maxCopies = maxCopiesPerCard(card.rarity);
                  return (
                    <div
                      key={card.id}
                      onMouseEnter={() => setHoverPreviewCardId(card.id)}
                      onMouseLeave={() => setHoverPreviewCardId(null)}
                      className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-xs ${
                        isLegendary
                          ? 'bg-amber-950/45 border-amber-400/50 text-amber-100'
                          : 'bg-tavern-wood/70 border-tavern-gold/20 text-tavern-parchment'
                      }`}
                    >
                      <button type="button" aria-haspopup="dialog"
                        aria-label={t(`ดูรายละเอียด ${cardText(locale, card).name} ในเด็ค`, `View details for ${cardText(locale, card).name} in deck`)}
                        onClick={(event) => openCardDetail(card, event.currentTarget)}
                        className="flex flex-1 items-center gap-1.5 min-w-0 min-h-8 text-left rounded-md hover:underline focus-visible:ring-2 focus-visible:ring-tavern-gold-bright">
                        <ManaCostPips manaCost={card.manaCost} size="xs" />
                        {isLegendary && (
                          <Crown className="w-3 h-3 text-amber-300 flex-shrink-0" />
                        )}
                        <span className="font-semibold truncate">{cardText(locale, card).name}</span>
                      </button>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => removeCard(card.id)}
                          aria-label={t(`เอา ${cardText(locale, card).name} ออก 1 ใบ`, `Remove one copy of ${cardText(locale, card).name}`)}
                          className="w-5 h-5 rounded bg-black/40 border border-tavern-gold/30 flex items-center justify-center hover:border-rose-400"
                        >
                          <Minus className="w-2.5 h-2.5" />
                        </button>
                        <span className="font-display font-bold text-[11px] w-7 text-center text-tavern-gold-bright tabular-nums">
                          {count}/{maxCopies}
                        </span>
                        <button
                          type="button"
                          onClick={() => addCard(card)}
                          disabled={count >= maxCopies || addMidasDeckCard(draftCardIds,card.id) === null}
                          aria-label={t(`เพิ่ม ${cardText(locale, card).name} 1 ใบ`, `Add one copy of ${cardText(locale, card).name}`)}
                          className="w-5 h-5 rounded bg-black/40 border border-tavern-gold/30 flex items-center justify-center disabled:opacity-30 hover:border-emerald-400"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Validation / Status Feedback */}
            {validation.errors.length > 0 ? (
              <div className="rounded-xl bg-rose-950/50 border border-rose-400/50 px-3 py-2 text-[11px] text-rose-200 flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-300 flex-shrink-0 mt-0.5" />
                <span>{validation.errors[0]}</span>
              </div>
            ) : (
              <div className="rounded-xl bg-emerald-950/45 border border-emerald-400/50 px-3 py-2 text-[11px] text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 flex-shrink-0" />
                <span>{t("เด็คพร้อมใช้งาน (")}{draftCardIds.length}/{deckLimit}{" " + t("ใบ)!")}</span>
              </div>
            )}

            {statusMessage && (
              <div role="status" className="text-[11px] font-semibold text-cyan-200 text-center">
                {statusMessage}
              </div>
            )}

            {/* Save / Use / Delete Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={!validation.valid}
                onClick={() => handleSave(false)}
                className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-bold text-xs border border-emerald-300/70 flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t("บันทึกเด็ค")}</span>
              </button>

              {onSelectDeck && (
                <button
                  type="button"
                  disabled={!validation.valid}
                  onClick={() => handleSave(true)}
                  className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-gradient-to-r from-amber-600 to-tavern-gold hover:brightness-110 disabled:opacity-40 text-tavern-ink font-display font-extrabold text-xs border border-tavern-gold-bright flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t("บันทึก & เลือกใช้")}</span>
                </button>
              )}

              {editingDeckId && (
                <button
                  type="button"
                  onClick={handleDelete}
                  aria-label={t("ลบเด็คที่เลือก")}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-400/60"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </aside>}
        </div>
      </div>
      {detailCard && (
        <DeckCardDetail card={detailCard} onClose={closeCardDetail}
          onPractice={collection && practiceAvailable ? () => {
            lastPracticeView = {
              cardId: detailCard.id, searchQuery, colorFilter, typeFilter, costFilter,
              rarityFilter, setFilter, page: activePage,
              scrollTop: galleryScroll.current?.scrollTop ?? 0,
            };
            startCardPractice(detailCard.id);
          } : undefined}
          onPracticeCard={collection && practiceAvailable ? (target) => {
            lastPracticeView = {
              cardId: target.id, searchQuery, colorFilter, typeFilter, costFilter,
              rarityFilter, setFilter, page: activePage,
              scrollTop: galleryScroll.current?.scrollTop ?? 0,
            };
            startCardPractice(target.id);
          } : undefined}
          getCardDeckAction={collection ? undefined : (target) => target.collectible ? ({
            onAdd: () => addCard(target),
            copies: cardCounts.get(target.id) ?? 0,
            copyLimit: maxCopiesPerCard(target.rarity),
            total: draftCardIds.length,
            deckLimit,
          }) : undefined}
          deckAction={collection ? undefined : {
          onAdd: () => addCard(detailCard),
          copies: cardCounts.get(detailCard.id) ?? 0,
          copyLimit: maxCopiesPerCard(detailCard.rarity),
          total: draftCardIds.length,
          deckLimit,
        }} />
      )}
    </div>
  );
};
