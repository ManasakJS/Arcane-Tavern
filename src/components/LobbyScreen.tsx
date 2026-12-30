import { findCardDef } from '@/engine/cardRegistry';
import { isMidasDeckSizeLegal } from '@/engine/midasCampaignRules';
import { isDeckCardAvailable } from '@/engine/deckVisibility';
import {packRequest} from '../store/useAuthStore';
import {Store,PackageOpen} from 'lucide-react';
import { localBotReplay } from '../storage/localBotReplay';
import { DECK_SIZE } from '@/engine/types';
import { cardText, useLocale } from '../i18n/Locale';
import { ManaCrest } from './ManaCrest';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Sparkle,
  Cog,
  ChevronRight,
  BookOpen,
  Volume2,
  VolumeX,
  Music,
  Clock,
  Sparkles,
  Bot,
  Crown,
  Layers,
  Zap,
  Trash2,
  Swords,
  Cloud,
  LogIn,
  RefreshCw,
} from '@/components/ArcaneIcons';
import type { AiDifficulty, DeckPreset, ManaColor } from '@/engine/types';
import { getAllDecks, getCardDef } from '@/engine/cardRegistry';
import { createEmptyManaPool, MANA_COLOR_ORDER } from '@/engine/manaBasics';
import { getColorDef } from '@/data/colors';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useAuthStore } from '@/store/useAuthStore';
import { useGameStore } from '@/store/useGameStore';
import { sfx } from '@/audio/sfx';
import { CardView, ManaCostPips } from './CardView';
import { HeroAvatarSvg } from './HeroAvatarSvg';
import { useDeckDoor } from './DeckDoorTransition';
import './LobbyScreen.css';
import { LobbyIdleScene } from './LobbyIdleScene';
import { InstallGameButton } from './InstallGameButton';

const LazyPackShop = lazy(() => import('./PackShop').then((m) => ({ default: m.PackShop })));
const LazyDeckBuilderModal = lazy(() =>
  import('./DeckBuilderModal').then((m) => ({ default: m.DeckBuilderModal })),
);
const LazyBotMatchSetupModal = lazy(() =>
  import('./HeroSelectModal').then((m) => ({ default: m.BotMatchSetupModal })),
);
const LazyOnlineLobbyModal = lazy(() =>
  import('./OnlineLobbyModal').then((m) => ({ default: m.OnlineLobbyModal })),
);

type LobbyPage = 'home' | 'decks' | 'settings';
type DeckGroup = 'mono' | 'guild' | 'custom';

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

export const LobbyScreen: React.FC<{onStartTutorial?: () => void; onOpenGlojoReview?: () => void; onOpenPve?: () => void; onLibraryViewChange?: (open: boolean) => void}> = ({onStartTutorial,onOpenGlojoReview,onOpenPve,onLibraryViewChange}) => {
  const { locale, setLocale, t } = useLocale();
  const [learning,setLearning]=useState(()=>localBotReplay.status());
  useEffect(()=>localBotReplay.subscribe(()=>setLearning(localBotReplay.status())),[]);
  const settings = useGameStore((s) => s.settings);
  const customDecks = useGameStore((s) => s.customDecks);
  const online = useGameStore((s) => s.online);
  const authStatus = useAuthStore((s) => s.status);
  const authProfile = useAuthStore((s) => s.profile);
  const authUser = useAuthStore((s) => s.user);
  const maxCloudDecks = useAuthStore((s) => s.maxCloudDecks);
  const setAuthModalOpen = useAuthStore((s) => s.setAuthModalOpen);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const deleteCustomDeck = useGameStore((s) => s.deleteCustomDeck);
  const setHowToPlayOpen = useGameStore((s) => s.setHowToPlayOpen);

  const { isMobile, isTouch } = useViewportMode();
  const [page, setPage] = useState<LobbyPage>('home');
  const [deckGroup, setDeckGroup] = useState<DeckGroup | null>(null);
  const [guildColor, setGuildColor] = useState<ManaColor | 'ALL'>('ALL');
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const changedPage = useRef(false);
  const { start: showDeckDoor, cancel: closeDeckDoor } = useDeckDoor();
  const goToPage = (next: LobbyPage) => {
    sfx.play('click');
    if (page === next) {
      if (next !== 'decks') closeDeckDoor();
      return;
    }
    const navigate = () => {
      changedPage.current = true;
      setPage(next);
    };
    if (next === 'decks') showDeckDoor(navigate);
    else { closeDeckDoor(); navigate(); }
  };
  useEffect(() => {
    if (!changedPage.current) return;
    pageHeading.current?.focus();
    window.scrollTo(0, 0);
  }, [page]);
  const [shop,setShop]=useState<'buy'|'open'>();
  const [deckBuilderOpen, setDeckBuilderOpen] = useState(false);
  const returnCardId = useGameStore((s) => s.practiceReturnCardId);
  const dismissPracticeReturn = useGameStore((s) => s.dismissPracticeReturn);
  const [collectionOpen, setCollectionOpen] = useState(Boolean(returnCardId));
  const libraryView = page === 'decks' || deckBuilderOpen || collectionOpen;
  useEffect(() => onLibraryViewChange?.(libraryView), [libraryView, onLibraryViewChange]);
  useEffect(() => () => onLibraryViewChange?.(false), [onLibraryViewChange]);
  const collectionMenu = useRef<HTMLButtonElement>(null);
  const closeCollection = () => {
    setCollectionOpen(false);
    dismissPracticeReturn();
    requestAnimationFrame(() => collectionMenu.current?.focus());
  };
  const [onlineLobbyOpen, setOnlineLobbyOpen] = useState(false);
  const [botSetupOpen, setBotSetupOpen] = useState(false);
  const refreshBlocked = onlineLobbyOpen || online.matchmakingStatus !== 'IDLE' || Boolean(online.roomJoinPending);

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

  const unavailableSlots = selectedDeck?.cardIds.filter(id => !isDeckCardAvailable(findCardDef(id))).length ?? 0;
  const activeGroup = deckGroup ?? (selectedDeck?.isCustom ? 'custom' : selectedDeck?.color === 'MULTI' ? 'guild' : 'mono');
  const groups = [
    { id: 'mono' as const, label: 'สีเดี่ยว', decks: monoDecks },
    { id: 'guild' as const, label: 'กิลด์สองสี', decks: guildDecks },
    { id: 'custom' as const, label: 'สร้างเอง', decks: customDecks },
  ];
  const groupDecks = groups.find((group) => group.id === activeGroup)?.decks ?? [];
  const visibleDecks = activeGroup === 'guild' && guildColor !== 'ALL'
    ? groupDecks.filter((deck) => deck.colors.includes(guildColor))
    : groupDecks;
  const activePreviewId = selectedDeck?.cardIds.includes(previewCardId) && isDeckCardAvailable(findCardDef(previewCardId)) ? previewCardId : selectedDeck?.cardIds.find(id => isDeckCardAvailable(findCardDef(id)));
  const { cardEntries, manaCurve, maxBucket, pipCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    const buckets = [0, 0, 0, 0, 0, 0, 0, 0];
    const pips = createEmptyManaPool();

    if (selectedDeck) {
      for (const id of selectedDeck.cardIds) {
        const def = findCardDef(id);
        if (!isDeckCardAvailable(def)) continue;
        counts.set(id, (counts.get(id) ?? 0) + 1);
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
    const legendary = deck.cardIds.find((cid) => isDeckCardAvailable(findCardDef(cid)) && getCardDef(cid).rarity === 'LEGENDARY');
    setPreviewCardId(legendary ?? deck.cardIds.find(id => isDeckCardAvailable(findCardDef(id))) ?? '');
  };

  const renderDeckButton = (deck: DeckPreset) => {
    const isSelected = deck.id === selectedDeck?.id;
    const legendaryId = deck.cardIds.find(
      (cid) => isDeckCardAvailable(findCardDef(cid)) && getCardDef(cid).rarity === 'LEGENDARY',
    );
    const legendaryCard = legendaryId ? getCardDef(legendaryId) : null;

    return (
      <div key={deck.id} className="relative group">
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => handleSelectDeck(deck)}
          className={`tavern-deck-choice w-full text-left p-2.5 rounded-xl border-2 transition-all ${deck.isCustom ? 'pr-12' : ''} ${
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
                    {t(deck.name, deck.nameEn)}
                  </span>
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    {deck.colors.map((c) => (
                      <ManaCrest key={c} color={c} title={getColorDef(c).nameEn} className="w-3.5 h-3.5" />
                    ))}
                  </div>
                </div>
                {legendaryCard && (
                  <span className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-950/80 border border-amber-400/55 text-[9px] font-bold text-amber-200 truncate max-w-[130px]">
                    <Crown className="w-2.5 h-2.5 text-amber-300 flex-shrink-0" />
                    <span className="truncate">{cardText(locale, legendaryCard).name}</span>
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-tavern-parchment/75 truncate mt-0.5">
                {t(deck.description, deck.descriptionEn)}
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
            aria-label={t(`ลบเด็ค ${t(deck.name, deck.nameEn)}`, `Delete deck ${t(deck.name, deck.nameEn)}`)}
            className="absolute top-1/2 right-1 -translate-y-1/2 min-w-[44px] min-h-[44px] grid place-items-center rounded-lg bg-rose-950/85 border border-rose-400/60 text-rose-200 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-rose-900"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  const selectedDeckSummary = selectedDeck && (
    <>
      <DeckAvatarBadge deck={selectedDeck} />
      <span className="lobby-active-deck__copy">
        <small>{t("เด็คที่ใช้อยู่")}</small>
        <strong>{t(selectedDeck.name, selectedDeck.nameEn)}</strong>
      </span>
    </>
  );

  return (
    <>
      <div className="tavern-lobby lobby-shell">
        <header className="lobby-header lobby-frame-width">
          <div className="lobby-header__identity">
          <button type="button" className="lobby-brand" onClick={() => goToPage('home')} aria-label={t("Project Arcane TCG หน้าหลัก")}>
            <span className="lobby-brand__seal"><Sparkle aria-hidden="true" /></span>
            <span><strong>Project Arcane TCG</strong><small>TRADING CARD GAME</small></span>
          </button>

          <div className="lobby-language" role="group" aria-label={t('ภาษา', 'Language')}>
            <button type="button" lang="th" aria-label="ภาษาไทย" aria-pressed={locale === 'th'} onClick={() => setLocale('th')}>TH</button>
            <button type="button" lang="en" aria-label="English" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>EN</button>
          </div>

          <button
            type="button"
            className={`lobby-account-pill ${authStatus === 'AUTHENTICATED' ? 'lobby-account-pill--signed-in' : ''}`}
            onClick={() => {
              sfx.play('click');
              setAuthModalOpen(true);
            }}
          >
            {authStatus === 'AUTHENTICATED' ? (
              <>
                <Cloud aria-hidden="true" className="w-3.5 h-3.5 text-emerald-300" />
                <span className="lobby-account-pill__name">
                  {authProfile?.displayName ?? authUser?.displayName ?? online.displayName}
                </span>
                <span className="lobby-account-pill__mmr">
                  {authProfile?.mmr ?? 1000} MMR
                  {authProfile?.pveProgress && <> · {authProfile.pveProgress.gold.toLocaleString()} Gold</>}
                </span>
              </>
            ) : (
              <>
                <LogIn aria-hidden="true" className="w-3.5 h-3.5 text-amber-300" />
                <span>{t('เข้าสู่ระบบ', 'Sign In')}</span>
              </>
            )}
          </button>
          </div>

          <nav aria-label={t("เมนูหลัก")} className="lobby-nav" onPointerOver={(event) => {
            if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
            const button = event.target.closest('button');
            if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
            sfx.play('hover');
          }}>
            <button type="button" aria-current={page === 'home' ? 'page' : undefined} onClick={() => goToPage('home')}><Play aria-hidden="true" />{t("เล่น")}</button>
            <button type="button" aria-current={page === 'decks' ? 'page' : undefined} onClick={() => goToPage('decks')}><Layers aria-hidden="true" />{t("เด็ค")}</button>
            {import.meta.env.VITE_SPARK !== '1' && <button type="button" onClick={()=>authUser&&authProfile?.id===authUser.uid?setShop('buy'):setAuthModalOpen(true)}><Store/>ร้านค้า</button>}
            {import.meta.env.VITE_SPARK !== '1' && <button type="button" onClick={()=>authUser&&authProfile?.id===authUser.uid?setShop('open'):setAuthModalOpen(true)}><PackageOpen/>เปิดแพ็ก</button>}
            <button type="button" ref={collectionMenu} aria-haspopup="dialog" onClick={() => { sfx.play('click'); setCollectionOpen(true); }}><BookOpen aria-hidden="true" />{t("คลังการ์ด", "Collection")}</button>
            <button type="button" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => goToPage('settings')}><Cog aria-hidden="true" />{t("ตั้งค่า")}</button>
            <button type="button" onClick={() => { sfx.play('click'); setHowToPlayOpen(true); }}><BookOpen aria-hidden="true" />{t("วิธีเล่น")}</button>
            {isMobile && (
              <button type="button" className="lobby-refresh" disabled={refreshBlocked}
                onClick={() => {
                  const live = useGameStore.getState();
                  if (!onlineLobbyOpen && live.screen === 'LOBBY' &&
                      live.online.matchmakingStatus === 'IDLE' && !live.online.roomJoinPending) {
                    window.location.reload();
                  }
                }}>
                <RefreshCw aria-hidden="true" />
                {t('รีเฟรช', 'Refresh')}
              </button>
            )}
            {onOpenGlojoReview&&<button type="button" onClick={onOpenGlojoReview}><Layers aria-hidden="true" />{t('ตรวจการ์ด GLOJO','Review GLOJO')}</button>}
          </nav>
        </header>

        {shop && authUser && authProfile?.id === authUser.uid && (
          <Suspense fallback={null}>
            <LazyPackShop key={authUser.uid} initial={shop} close={() => setShop(undefined)} request={(o) => packRequest(authUser.uid, o)} />
          </Suspense>
        )}
        <main className="lobby-frame-width lobby-main">
          {page === 'home' && (
            <>
              <section className="lobby-hero" aria-label={t("เลือกโหมดการเล่น")}>
                <LobbyIdleScene animate={settings.fxQuality === 'high'} />
                <div className="lobby-hero__copy">
                  <span className="lobby-hero__eyebrow"><span aria-hidden="true">◆</span> THE SEVEN CRESTS</span>
                  <h1 ref={pageHeading} tabIndex={-1} aria-label="Project Arcane TCG">
                    <span className="lobby-title__project">Project</span>{' '}
                    <span className="lobby-title__arcane">Arcane</span>{' '}
                    <span className="lobby-title__tcg">TCG</span>
                  </h1>
                  <div className="lobby-play">
                    <InstallGameButton />
                    <button type="button" aria-label={t("แบทเทิลออนไลน์ (Online PvP)")} className="lobby-play__button lobby-play__button--online" onClick={() => setOnlineLobbyOpen(true)}>
                      <span className="lobby-play__icon"><Swords aria-hidden="true" /></span>
                      <span><strong>{t("แบทเทิลออนไลน์")}</strong><small>{online.connectionStatus === 'CONNECTED' ? t(`${online.onlineCount} คนออนไลน์`, `${online.onlineCount} online`) : t("จับคู่หรือสร้างห้องกับเพื่อน")}</small></span>
                      <ChevronRight aria-hidden="true" className="lobby-play__arrow" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("เล่นกับบอท (Vs AI)")}
                      aria-haspopup="dialog"
                      className="lobby-play__button"
                      onClick={() => {
                        sfx.play('click');
                        setBotSetupOpen(true);
                      }}
                    >
                      <span className="lobby-play__icon"><Bot aria-hidden="true" /></span>
                      <span>
                        <strong>{t("เล่นกับบอท")}</strong>
                        <small>
                          {t("ฝึกมือและลองเด็ค")} ·{' '}
                          {settings.aiDifficulty === 'nightmare'
                            ? t('ฝันร้าย', 'Nightmare')
                            : settings.aiDifficulty === 'master'
                              ? t('มาสเตอร์', 'Master')
                              : settings.aiDifficulty === 'hard'
                                ? t('ท้าทาย', 'Hard')
                                : t('ปกติ', 'Normal')}
                        </small>
                      </span>
                      <ChevronRight aria-hidden="true" className="lobby-play__arrow" />
                    </button>
                    {onOpenPve && (
                      <button type="button" className="lobby-play__button" onClick={() => { sfx.play('click'); onOpenPve(); }}>
                        <span className="lobby-play__icon"><img className="h-8 w-8 object-contain" src={import.meta.env.BASE_URL + 'pve/icons/campaign.webp'} alt="" width={32} height={32} /></span>
                        <span><strong>{t('แคมเปญ PvE', 'PvE Campaign')}</strong><small>{t('คืนที่โลกไม่ยอมจบ · 7 บท', 'The Night That Would Not End · 7 chapters')}</small></span>
                        <ChevronRight aria-hidden="true" className="lobby-play__arrow" />
                      </button>
                    )}
                    {onStartTutorial && (
                      <button type="button" className="lobby-play__button" onClick={onStartTutorial}>
                        <span className="lobby-play__icon"><BookOpen aria-hidden="true" /></span>
                        <span><strong>{t('ฝึกเล่นทีละขั้น', 'Guided Practice')}</strong><small>{t('เรียนรู้ด้วยการลงมือเล่น', 'Learn by playing')}</small></span>
                        <ChevronRight aria-hidden="true" className="lobby-play__arrow" />
                      </button>
                    )}
                  </div>
                </div>
                <span className="lobby-hero__corner" aria-hidden="true">✦</span>
              </section>

              <button type="button" className="lobby-active-deck" onClick={() => goToPage('decks')}>
                {selectedDeckSummary}
                {unavailableSlots > 0 && <p className="text-xs text-amber-200">
                  {t(`เปลี่ยนการ์ดที่ใช้ไม่ได้ ${unavailableSlots} ช่องก่อนเล่น`, `Replace ${unavailableSlots} unavailable card slots before playing.`)}
                </p>}
                {selectedDeck && !isMidasDeckSizeLegal(selectedDeck.cardIds) && (
                  <p className="text-xs text-amber-200">{t(`เติมเด็คนี้ให้ครบ ${DECK_SIZE} ใบก่อนเล่น`, `Complete this deck to ${DECK_SIZE} cards before playing.`)}</p>
                )}
                <span className="lobby-active-deck__change">{t("เปลี่ยนเด็ค") + " "}<ChevronRight aria-hidden="true" /></span>
              </button>
            </>
          )}

          {page === 'decks' && (
            <>
              <div className="lobby-section-heading">
                <div><span className="tavern-kicker">DECKS</span><h1 ref={pageHeading} tabIndex={-1}>{t("คลังเด็ค")}</h1><p>{t("เลือกเด็คสำหรับลงสนาม หรือประกอบเด็คของคุณเอง")}</p></div>
                <button type="button" className="lobby-gold-button" onClick={() => { showDeckDoor(() => setDeckBuilderOpen(true)); }}><Layers aria-hidden="true" />{" " + t("สร้างเด็คเอง")}</button>
              </div>
              <div className="lobby-deck-grid">
                <section className="space-y-4 min-w-0">
                  <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-3.5 sm:p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display font-bold text-base text-tavern-gold-bright">{t("เลือกเด็ค")}</h2>
                      <span className="text-xs text-tavern-parchment/70">{allDecks.length}{" " + t("เด็ค", "decks")}</span>
                    </div>
                    <div className="lobby-deck-tabs" role="group" aria-label={t("ประเภทเด็ค")}>
                      {groups.map((group) => (
                        <button key={group.id} type="button" aria-pressed={activeGroup === group.id} onClick={() => setDeckGroup(group.id)}>
                          {t(group.label)} <span>{group.decks.length}</span>
                        </button>
                      ))}
                    </div>
                    {activeGroup === 'custom' && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-black/35 border border-tavern-gold/25 px-3 py-2 text-[11px]">
                        {authStatus === 'AUTHENTICATED' ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-200 font-semibold">
                            <Cloud className="w-3.5 h-3.5 text-emerald-300 flex-shrink-0" />
                            <span>
                              {t(
                                `ซิงค์บน Cloud • ${customDecks.length}/${maxCloudDecks} เด็ค`,
                                `Cloud Synced • ${customDecks.length}/${maxCloudDecks} decks`,
                              )}
                            </span>
                          </span>
                        ) : (
                          <>
                            <span className="text-tavern-parchment/75">
                              {t('โหมด Guest (เก็บเด็คในเครื่องนี้เท่านั้น)', 'Guest mode (stored locally)')}
                            </span>
                            <button
                              type="button"
                              onClick={() => setAuthModalOpen(true)}
                              className="text-amber-300 font-bold hover:underline flex-shrink-0"
                            >
                              {t('เข้าสู่ระบบเพื่อซิงค์', 'Sign in to sync')}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    {activeGroup === 'guild' && (
                      <label className="lobby-guild-filter">
                        <span id="lobby-guild-filter-label">{t('กรองคู่สี', 'Filter pair decks')}</span>
                        <select aria-labelledby="lobby-guild-filter-label" value={guildColor} onChange={(event) => setGuildColor(event.target.value as ManaColor | 'ALL')}>
                          <option value="ALL">{t('ทุกคู่สี', 'All pairs')} ({guildDecks.length})</option>
                          {MANA_COLOR_ORDER.map((color) => {
                            const def = getColorDef(color);
                            return <option key={color} value={color}>{t(def.name, def.nameEn)}</option>;
                          })}
                        </select>
                      </label>
                    )}
                    <div className="lobby-deck-list max-h-[360px] overflow-y-auto tavern-scroll py-1 px-1 space-y-1.5">
                      {visibleDecks.length > 0 ? visibleDecks.map(renderDeckButton) : <p className="lobby-empty">{t("ยังไม่มีเด็คสร้างเอง กด «สร้างเด็คเอง» เพื่อเริ่มจัดเด็ค")}</p>}
                    </div>
                  </div>
            {/* Mana Curve & Color Distribution */}
            {selectedDeck && (
              <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-tavern-gold-bright truncate">{t("กราฟค่าร่าย —") + " "}{t(selectedDeck.name, selectedDeck.nameEn)}
                  </h3>
                  <span className="text-xs text-tavern-parchment/70 flex-shrink-0">
                    {selectedDeck.cardIds.length}{" " + t("ใบ")}</span>
                </div>
                {!selectedDeck.isCustom && (
                  <div className="lobby-deck-plan">
                    <h4>{t('แนวทางคอมโบ', 'Combo plan')}</h4>
                    <p>{t(selectedDeck.description, selectedDeck.descriptionEn)}</p>
                  </div>
                )}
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
                  <span>{t("มานาที่ใช้:")}</span>
                  <div className="flex items-center gap-2">
                    {MANA_COLOR_ORDER.map((c) =>
                      pipCounts[c] > 0 ? (
                        <span key={c} className="inline-flex items-center gap-1 font-display font-bold">
                          <ManaCrest color={c} title={getColorDef(c).nameEn} className="w-3 h-3" />
                          {pipCounts[c]}
                        </span>
                      ) : null,
                    )}
                  </div>
                </div>
              </div>
            )}
                </section>
          <section className="lobby-card-panel tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-3.5 sm:p-4 flex flex-col gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-tavern-gold-bright truncate">{t("การ์ดในเด็ค")}</h2>
              <span className="text-[11px] text-tavern-parchment/70 flex-shrink-0">
                {isTouch ? t("แตะเพื่อดู") : t("ชี้เพื่อดู")}
              </span>
            </div>

            <div className="flex justify-center py-1">
              {activePreviewId && <CardView cardId={activePreviewId} paintedFrame size={isMobile ? 'md' : 'lg'} />}
            </div>

            {unavailableSlots > 0 && <p className="text-xs text-amber-200">{t(`มีการ์ดที่ใช้ไม่ได้ ${unavailableSlots} ช่อง กรุณาแก้เด็ค`, `${unavailableSlots} unavailable card slots. Edit this deck to replace them.`)}</p>}
            <div className="max-h-[280px] overflow-y-auto tavern-scroll pr-1 space-y-1">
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
                    className={`w-full min-h-[44px] flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      activePreviewId === card.id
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
                      <span className="font-semibold truncate">{cardText(locale, card).name}</span>
                    </div>
                    <span className="font-display font-bold text-tavern-gold-bright ml-2">
                      x{count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

              </div>
            </>
          )}

          {page === 'settings' && (
            <>
              <div className="lobby-section-heading">
                <div><span className="tavern-kicker">SETTINGS</span><h1 ref={pageHeading} tabIndex={-1}>{t("ตั้งค่า")}</h1><p>{t("ปรับคู่ต่อสู้และการแสดงผลตามที่ถนัด")}</p></div>
              </div>
              <div className="lobby-settings-grid">
            <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 space-y-4">
              <h2 className="font-display font-bold text-base text-tavern-gold-bright flex items-center gap-1.5">
                <Bot className="w-4 h-4" />
                <span>{t("คู่ต่อสู้บอท")}</span>
              </h2>

              {/* AI Deck Selector (All 10 Presets + Custom Decks) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="ai-deck-select"
                  className="block text-xs font-semibold text-tavern-parchment/80"
                >{t("เด็คของคู่ต่อสู้ AI")}</label>
                <select
                  id="ai-deck-select"
                  value={settings.aiDeckId}
                  onChange={(e) => updateSettings({ aiDeckId: e.target.value })}
                  className="w-full rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-2 text-xs sm:text-sm text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                >
                  <option value="random">{t("สุ่มต่างสี (Random Mono/Guild)")}</option>
                  <optgroup label={t(`${monoDecks.length} เด็คสีเดี่ยว (Mono-Color)`, `${monoDecks.length} Mono-Color Decks`)}>
                    {monoDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {t(`${d.name} (${d.nameEn})`, d.nameEn)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t(`${guildDecks.length} เด็คกิลด์ (Dual-Color Guilds)`, `${guildDecks.length} Dual-Color Guild Decks`)}>
                    {guildDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {t(d.name, d.nameEn)}
                      </option>
                    ))}
                  </optgroup>
                  {customDecks.length > 0 && (
                    <optgroup label={t("เด็คที่สร้างเอง (Custom)")}>
                      {customDecks.map((d) => (
                        <option key={d.id} value={d.id} disabled={!isMidasDeckSizeLegal(d.cardIds)}>
                          ★ {t(d.name, d.nameEn)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {/* AI Difficulty */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-tavern-parchment/80">{t("ระดับความยาก (Difficulty)")}</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['normal', 'hard', 'master', 'nightmare'] as AiDifficulty[]).map((diff) => {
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
                        {diff === 'normal'
                          ? t("ปกติ (Normal)")
                          : diff === 'master'
                            ? t("มาสเตอร์ (Master)", "Master")
                            : diff === 'nightmare'
                              ? t("ฝันร้าย (Nightmare)", "Nightmare")
                              : t("ท้าทาย (Hard)")}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 rounded-xl border border-tavern-gold/25 p-3">
                <label className="flex items-center justify-between gap-3 min-h-[44px] text-xs font-semibold">
                  <span>{t("ให้บอทเรียนจากแมตช์ของฉัน","Let the bot learn from my matches")}</span>
                  <input type="checkbox" checked={learning.enabled} className="h-4 w-4 accent-cyan-400"
                    onChange={event=>localBotReplay.setEnabled(event.target.checked)} />
                </label>
                <p className="text-[11px] leading-relaxed text-tavern-parchment/65">
                  {t("เรียนหลังชนะบอท จัดเก็บบนเครื่องเท่านั้น ปิดแล้วล้างข้อมูล ไม่เรียนจาก PvP",
                     "Learns after wins against the bot. Stored on this device only. Turning off clears the data. No PvP training.")}
                </p>
                {learning.enabled && <p className="text-[11px] text-tavern-gold-bright" aria-live="polite">
                  {learning.active?t("เปิดใช้แผนที่เรียนรู้แล้ว","Learned preferences active"):
                    t(`กำลังสะสมตัวอย่างจาก ${learning.matches} แมตช์`,`Learning examples from ${learning.matches} matches`)}
                </p>}
              </div>

            </div>
            <div className="tavern-panel rounded-2xl bg-black/30 border border-tavern-gold/40 p-4 lobby-settings-options">
              <h2 className="font-display font-bold text-base text-tavern-gold-bright flex items-center gap-2"><Cog className="w-4 h-4" />{" " + t("การเล่นและการแสดงผล")}</h2>
              <div className="space-y-1">
                <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-tavern-parchment/85">
                    <Zap className="w-3.5 h-3.5 text-cyan-300" />
                    <span>{t("เลือกมานาสีหลักอัตโนมัติ")}</span>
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
                    <span>{t("จับเวลาเทิร์น")}</span>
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
                    <span>{t("เปิดเสียงเกมทั้งหมด")}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={!settings.muted}
                    onChange={(e) => {
                      updateSettings({ muted: !e.target.checked });
                      if (e.target.checked) sfx.play('click');
                    }}
                    className="w-4 h-4 accent-emerald-500 rounded"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-tavern-parchment/85">
                    <Music
                      className={`w-3.5 h-3.5 ${
                        settings.muted || settings.bgmMuted ? 'text-rose-400' : 'text-amber-300'
                      }`}
                    />
                    <span>{t("เปิดเพลงพื้นหลัง (BGM)")}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={!settings.bgmMuted}
                    disabled={settings.muted}
                    onChange={(e) => updateSettings({ bgmMuted: !e.target.checked })}
                    className="w-4 h-4 accent-amber-400 rounded disabled:opacity-45"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <div className="flex items-center justify-between text-tavern-parchment/85">
                    <span className="font-semibold">{t("ความดังเพลง BGM")}</span>
                    <span className="tabular-nums text-[11px] text-tavern-parchment/70">
                      {settings.muted || settings.bgmMuted
                        ? 'OFF'
                        : `${Math.round(settings.bgmVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(settings.bgmVolume * 100)}
                    aria-label={t("ความดังเพลง BGM")}
                    disabled={settings.muted}
                    onChange={(e) => {
                      const next = Number(e.target.value) / 100;
                      updateSettings({
                        bgmVolume: next,
                        bgmMuted: next === 0 ? true : false,
                      });
                    }}
                    className="w-full accent-amber-400 cursor-pointer disabled:opacity-45"
                  />
                </label>
                <a href={`${import.meta.env.BASE_URL}audio/bgm/credits.txt`} target="_blank" rel="noopener noreferrer"
                  className="block text-[11px] text-tavern-parchment/75 underline underline-offset-2 hover:text-tavern-gold-bright">
                  {t('เครดิตและใบอนุญาตเพลงพื้นหลัง', 'Background music credits and licenses')}
                </a>

                <label className="block space-y-1 text-xs">
                  <div className="flex items-center justify-between text-tavern-parchment/85">
                    <span className="font-semibold">{t("ความดังเสียงเอฟเฟกต์")}</span>
                    <span className="tabular-nums text-[11px] text-tavern-parchment/70">
                      {settings.muted ? 'OFF' : `${Math.round(settings.sfxVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(settings.sfxVolume * 100)}
                    aria-label={t("ความดังเสียงเอฟเฟกต์")}
                    disabled={settings.muted}
                    onChange={(e) =>
                      updateSettings({ sfxVolume: Number(e.target.value) / 100 })
                    }
                    onPointerUp={() => sfx.play('click')}
                    onKeyUp={() => sfx.play('click')}
                    className="w-full accent-emerald-400 cursor-pointer disabled:opacity-45"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-tavern-parchment/85">
                    <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                    <span>{t("คุณภาพเอฟเฟกต์ภาพ")}</span>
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
                    FX: {settings.fxQuality === 'high' ? t("สูง") : t("เบา")}
                  </button>
                </div>
              </div>
            </div>

              </div>
            </>
          )}
        </main>
      </div>

      {onlineLobbyOpen && (
        <Suspense fallback={null}>
          <LazyOnlineLobbyModal
            open
            onClose={() => setOnlineLobbyOpen(false)}
            onOpenDeckBuilder={() => setDeckBuilderOpen(true)}
          />
        </Suspense>
      )}

      {botSetupOpen && (
        <Suspense fallback={null}>
          <LazyBotMatchSetupModal
            open
            onClose={() => setBotSetupOpen(false)}
          />
        </Suspense>
      )}

      {collectionOpen && (
        <Suspense fallback={null}>
          <LazyDeckBuilderModal open mode="collection" initialDetailId={returnCardId} onClose={closeCollection} />
        </Suspense>
      )}

      {deckBuilderOpen && (
        <Suspense fallback={null}>
          <LazyDeckBuilderModal
            open
            onClose={() => setDeckBuilderOpen(false)}
            onSelectDeck={(deckId) => {
              updateSettings({ playerDeckId: deckId });
              setDeckGroup(null);
              const created = useGameStore
                .getState()
                .getDeckList()
                .find((d) => d.id === deckId);
              if (created && created.cardIds[0]) {
                setPreviewCardId(created.cardIds[0]);
              }
            }}
          />
        </Suspense>
      )}
    </>
  );
};
