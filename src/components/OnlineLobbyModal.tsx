import { findCardDef } from '@/engine/cardRegistry';
import { isMidasDeckSizeLegal, midasDeckLimit } from '@/engine/midasCampaignRules';
import { isDeckCardAvailable } from '@/engine/deckVisibility';
import { useLocale } from '../i18n/Locale';
import { ManaCrest } from './ManaCrest';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Swords,
  Users,
  KeyRound,
  Copy,
  Check,
  Loader2,
  Wifi,
  WifiOff,
  AlertCircle,
  Layers,
  User,
  LogIn,
  RefreshCw,
  Cloud,
  Crown,
} from '@/components/ArcaneIcons';
import { DECK_SIZE, type DeckPreset } from '@/engine/types';
import { getAllDecks, getColorDef } from '@/engine/index';
import { useAuthStore } from '@/store/useAuthStore';
import { useGameStore } from '@/store/useGameStore';
import { rankedPvpEnabled, spark } from '@/net/rankedConfig';

export interface OnlineLobbyModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDeckBuilder?: () => void;
}

type OnlineTab = 'QUICK' | 'PRIVATE';

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  open,
  onClose,
  onOpenDeckBuilder,
}) => {
  const { t } = useLocale();
  const online = useGameStore((s) => s.online);
  const settings = useGameStore((s) => s.settings);
  const customDecks = useGameStore((s) => s.customDecks);
  const setDisplayName = useGameStore((s) => s.setDisplayName);
  const connectOnline = useGameStore((s) => s.connectOnline);
  const joinQuickMatch = useGameStore((s) => s.joinQuickMatch);
  const leaveQuickMatch = useGameStore((s) => s.leaveQuickMatch);
  const createPrivateRoom = useGameStore((s) => s.createPrivateRoom);
  const joinPrivateRoom = useGameStore((s) => s.joinPrivateRoom);
  const leaveOnlineMatch = useGameStore((s) => s.leaveOnlineMatch);
  const clearOnlineError = useGameStore((s) => s.clearOnlineError);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const authStatus = useAuthStore((s) => s.status);
  const authProfile = useAuthStore((s) => s.profile);
  const setAuthModalOpen = useAuthStore((s) => s.setAuthModalOpen);

  const [activeTab, setActiveTab] = useState<OnlineTab>(spark && !rankedPvpEnabled ? 'PRIVATE' : 'QUICK');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const presetDecks = useMemo(() => getAllDecks(), []);
  const monoDecks = useMemo(
    () => presetDecks.filter((d) => d.color !== 'MULTI'),
    [presetDecks],
  );
  const guildDecks = useMemo(
    () => presetDecks.filter((d) => d.color === 'MULTI'),
    [presetDecks],
  );
  const allDecks: DeckPreset[] = useMemo(
    () => [...presetDecks, ...customDecks],
    [presetDecks, customDecks],
  );
  const selectedDeck = useMemo(
    () => allDecks.find((d) => d.id === settings.playerDeckId) ?? allDecks[0],
    [allDecks, settings.playerDeckId],
  );

  const unavailableSlots = selectedDeck?.cardIds.filter(id => !isDeckCardAvailable(findCardDef(id))).length ?? 0;
  const wrongDeckSize = Boolean(selectedDeck && !isMidasDeckSizeLegal(selectedDeck.cardIds));
  const invalidDeck = wrongDeckSize || unavailableSlots > 0;

  // Connect automatically when modal opens
  useEffect(() => {
    if (!open) return;
    connectOnline();
  }, [open, connectOnline]);

  // Sync tab when server creates a room or restores waiting room
  useEffect(() => {
    if (online.matchmakingStatus === 'WAITING_ROOM') {
      setActiveTab('PRIVATE');
    } else if (online.matchmakingStatus === 'QUEUING') {
      setActiveTab('QUICK');
    }
  }, [online.matchmakingStatus]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const isQueuing = online.matchmakingStatus === 'QUEUING';
  const isWaitingRoom = online.matchmakingStatus === 'WAITING_ROOM';
  const isBusyMatchmaking = isQueuing || isWaitingRoom || Boolean(online.roomJoinPending);
  const isConnected = online.connectionStatus === 'CONNECTED';

  const statusBadge = (() => {
    switch (online.connectionStatus) {
      case 'CONNECTED':
        return {
          label: 'เชื่อมต่อแล้ว',
          cls: 'bg-emerald-950/85 border-emerald-400/70 text-emerald-200',
          icon: <Wifi className="w-3.5 h-3.5 text-emerald-300" />,
        };
      case 'CONNECTING':
        return {
          label: 'กำลังเชื่อมต่อ...',
          cls: 'bg-amber-950/85 border-amber-400/70 text-amber-200',
          icon: <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" />,
        };
      case 'RECONNECTING':
        return {
          label: 'กำลังเชื่อมต่อใหม่...',
          cls: 'bg-amber-950/85 border-amber-400/70 text-amber-200',
          icon: <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" />,
        };
      default:
        return {
          label: 'ยังไม่เชื่อมต่อ',
          cls: 'bg-rose-950/85 border-rose-400/70 text-rose-200',
          icon: <WifiOff className="w-3.5 h-3.5 text-rose-300" />,
        };
    }
  })();

  const handleCopyRoomCode = async () => {
    if (!online.roomCode) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(online.roomCode);
      }
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCodeInput.trim() || invalidDeck || isBusyMatchmaking) return;
    if (spark && authStatus !== "AUTHENTICATED") { setAuthModalOpen(true); return; }
    joinPrivateRoom(roomCodeInput);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-lobby-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-xl w-full max-h-[92dvh] overflow-y-auto tavern-scroll rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright shadow-[0_24px_70px_rgba(0,0,0,0.95)] p-4 sm:p-6 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-tavern-gold/30">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="online-lobby-title"
                className="font-display font-extrabold text-xl sm:text-2xl text-tavern-gold-bright flex items-center gap-2"
              >
                <Swords className="w-5 h-5 text-cyan-300 flex-shrink-0" />
                <span>{t("แบทเทิลออนไลน์ (Online PvP)")}</span>
              </h2>
            </div>

            {/* Live Server Status Badge */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-bold ${statusBadge.cls}`}
              >
                {statusBadge.icon}
                <span>{statusBadge.label}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 border border-tavern-gold/35 text-tavern-parchment/90 font-semibold tabular-nums">
                <Users className="w-3.5 h-3.5 text-sky-300" />
                <span>{t("ออนไลน์") + " "}{online.onlineCount}{" " + t("คน")}</span>
              </span>

              {online.connectionStatus === 'DISCONNECTED' && (
                <button
                  type="button"
                  onClick={() => connectOnline()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-900/80 hover:bg-sky-800 border border-sky-400/60 text-sky-100 font-bold"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t("เชื่อมต่อใหม่")}</span>
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("ปิดหน้าต่างแบทเทิลออนไลน์")}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Banner */}
        {online.error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/85 border border-rose-400/75 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-rose-100"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-300 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">{online.error}</span>
            </div>
            <button
              type="button"
              onClick={clearOnlineError}
              aria-label={t("ปิดข้อความแจ้งเตือน")}
              className="p-1 rounded-lg hover:bg-rose-900/80 text-rose-200 flex-shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Player Identity & Deck Selector */}
        <div className="rounded-2xl bg-black/35 border border-tavern-gold/30 p-3.5 sm:p-4 space-y-3">
          {/* Account & Ranked MMR Status */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-black/40 border border-tavern-gold/25 px-3 py-2 text-xs">
            {authStatus === 'AUTHENTICATED' ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-emerald-200 font-semibold min-w-0">
                  <Cloud className="w-3.5 h-3.5 text-emerald-300 flex-shrink-0" />
                  <span className="truncate">
                    {t('บัญชี:', 'Account:')} {authProfile?.displayName ?? online.displayName}
                  </span>
                </span>
                {!spark && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/45 text-amber-200 font-bold text-[11px] flex-shrink-0">
                  <Crown className="w-3 h-3 text-amber-300" />
                  <span>{authProfile?.mmr ?? 1000} MMR</span>
                </span>}
              </>
            ) : (
              <>
                <span className="text-tavern-parchment/75">
                  {t('โหมด Guest (Quick Match ไม่บันทึก MMR)', 'Guest mode (Quick Match MMR not saved)')}
                </span>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="text-amber-300 font-bold hover:underline flex-shrink-0"
                >
                  {t('เข้าสู่ระบบ', 'Sign In')}
                </button>
              </>
            )}
          </div>

          {/* Display Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="online-display-name"
              className="flex items-center gap-1.5 text-xs font-bold text-tavern-gold-bright"
            >
              <User className="w-3.5 h-3.5 text-sky-300" />
              <span>{t("ชื่อผู้เล่น (Display Name)")}</span>
            </label>
            <input
              id="online-display-name"
              type="text"
              maxLength={24}
              disabled={isBusyMatchmaking}
              value={online.displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("กรอกชื่อที่ต้องการแสดง...")}
              className="w-full min-h-[44px] rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-2 text-sm font-semibold text-tavern-parchment placeholder:text-tavern-parchment/45 focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright disabled:opacity-60"
            />
          </div>

          {/* Deck Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="online-deck-select"
                className="text-xs font-bold text-tavern-gold-bright"
              >{t("เด็คที่ใช้ลงแข่ง (")}{selectedDeck?.cardIds.length ?? DECK_SIZE}{" " + t("ใบ)")}</label>
              {selectedDeck && (
                <div className="flex items-center gap-1">
                  {selectedDeck.colors.map((c) => (
                    <ManaCrest key={c} color={c} title={getColorDef(c).nameEn} className="w-3.5 h-3.5" />
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                id="online-deck-select"
                disabled={isBusyMatchmaking}
                value={settings.playerDeckId}
                onChange={(e) => updateSettings({ playerDeckId: e.target.value })}
                className="flex-1 min-h-[44px] rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-2 text-xs sm:text-sm text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright disabled:opacity-60"
              >
                {customDecks.length > 0 && (
                  <optgroup label={t("เด็คที่สร้างเอง (Custom)")}>
                    {customDecks.map((d) => (
                      <option key={d.id} value={d.id}>
                        ★ {t(d.name, d.nameEn)} ({d.cardIds.length}/{midasDeckLimit(d.cardIds)})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label={t("5 เด็คสีเดี่ยว (Mono-Color)")}>
                  {monoDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {t(`${d.name} (${d.nameEn})`, d.nameEn)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t(`${guildDecks.length} เด็คสองสี`, `${guildDecks.length} Dual-Color Guild Decks`)}>
                  {guildDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {t(d.name, d.nameEn)}
                    </option>
                  ))}
                </optgroup>
              </select>

              {onOpenDeckBuilder && (
                <button
                  type="button"
                  disabled={isBusyMatchmaking}
                  onClick={onOpenDeckBuilder}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-700 to-indigo-700 hover:brightness-110 disabled:opacity-50 border border-cyan-300/75 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 flex-shrink-0"
                >
                  <Layers className="w-4 h-4 text-cyan-200" />
                  <span>{t("จัดเด็ค (Deck Builder)")}</span>
                </button>
              )}
            </div>
          </div>
        </div>

          {unavailableSlots > 0 && <p className="text-xs text-amber-200">{t(`เปลี่ยนการ์ดที่ใช้ไม่ได้ ${unavailableSlots} ช่องก่อนเล่น`, `Replace ${unavailableSlots} unavailable card slots before playing.`)}</p>}
          {wrongDeckSize && <p className="text-xs text-amber-200">{t(`เติมเด็คนี้ให้ครบ ${DECK_SIZE} ใบก่อนเล่น`, `Complete this deck to ${DECK_SIZE} cards before playing.`)}</p>}

        {spark && activeTab === 'PRIVATE' && <div className="rounded-xl border border-amber-400/40 bg-black/50 px-4 py-3 text-sm text-amber-100">
            <strong>ห้องเพื่อน • PvP</strong> สร้างห้องแล้วส่งรหัสให้เพื่อน เปิดหน้าต่างเกมไว้ตลอดการแข่งขัน
            <div className="text-xs mt-1">เชื่อมต่อโดยตรงกับเจ้าของห้อง เล่นกับคนที่ไว้ใจได้ • ไม่มีทองหรือคะแนนจัดอันดับ</div>
          </div>}
        {(!spark || rankedPvpEnabled) && <>
        <div
          role="tablist"
          aria-label={t("โหมดการจับคู่ออนไลน์")}
          className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/45 border border-tavern-gold/30"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'QUICK'}
            disabled={isWaitingRoom}
            onClick={() => setActiveTab('QUICK')}
            className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 ${
              activeTab === 'QUICK'
                ? 'bg-gradient-to-r from-cyan-600 to-sky-600 text-white border border-cyan-300/80 shadow-lg'
                : 'text-tavern-parchment/75 hover:text-white'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>{spark ? t("PvP รับทอง", "Ranked PvP") : t("Quick Match (จับคู่อัตโนมัติ)")}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'PRIVATE'}
            disabled={isQueuing}
            onClick={() => setActiveTab('PRIVATE')}
            className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 ${
              activeTab === 'PRIVATE'
                ? 'bg-gradient-to-r from-amber-600 to-tavern-gold text-tavern-ink border border-tavern-gold-bright shadow-lg'
                : 'text-tavern-parchment/75 hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>{t("Private Room (เล่นกับเพื่อน)")}</span>
          </button>
        </div>

        {/* Tab Body: Quick Match */}
        {activeTab === 'QUICK' && (
          <div className="rounded-2xl bg-black/35 border border-cyan-400/35 p-4 sm:p-5 space-y-4">
            {isQueuing ? (
              <div className="text-center space-y-4 py-2">
                <div className="mx-auto w-14 h-14 rounded-full bg-cyan-500/15 border-2 border-cyan-300/80 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.45)]">
                  <Loader2 className="w-7 h-7 text-cyan-300 animate-spin" />
                </div>
                <div className="space-y-1">
                  <div className="font-display font-extrabold text-lg text-cyan-200">{t("กำลังค้นหาคู่ต่อสู้...")}</div>
                  <p className="text-xs text-tavern-parchment/80 tabular-nums">{t("ออนไลน์") + " "}{online.onlineCount}{" " + t("คน • ผู้เล่นในคิว")}{' '}
                    {Math.max(1, online.queueCount)}{" " + t("คน • กำลังแข่ง")}{' '}
                    {online.activeMatches}{" " + t("แมตช์")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => leaveQuickMatch()}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-900/85 hover:bg-rose-800 border border-rose-400/70 text-sm font-bold text-rose-100 transition-colors"
                >{t("ยกเลิกการค้นหา")}</button>
              </div>
            ) : (
              <div className="space-y-3 text-center">
                <p className="text-xs text-tavern-parchment/80 leading-relaxed">{t("กดค้นหาเพื่อเข้าคิว ระบบจะจับคู่ให้เองโดยไม่ต้องใช้รหัสห้อง", "Join the queue to match automatically. No room code needed.")}</p>
                <button
                  type="button"
                  disabled={invalidDeck || isBusyMatchmaking}
                  onClick={() => spark && authStatus !== 'AUTHENTICATED' ? setAuthModalOpen(true) : void joinQuickMatch()}
                  className="w-full min-h-[48px] py-3 px-5 rounded-2xl bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500 hover:brightness-110 active:scale-[0.99] border-2 border-cyan-200 text-white font-display font-extrabold text-base shadow-[0_10px_28px_rgba(14,165,233,0.4)] flex items-center justify-center gap-2 transition-all"
                >
                  <Swords className="w-5 h-5" />
                  <span>{t("ค้นหาคู่ต่อสู้", "Find opponent")}</span>
                </button>
                {!isConnected && (
                  <p className="text-[11px] text-amber-200/85">{t("กำลังเตรียมการเชื่อมต่อเซิร์ฟเวอร์ — กดค้นหาเพื่อเข้าคิวทันทีที่เชื่อมต่อสำเร็จ")}</p>
                )}
              </div>
            )}
          </div>
        )}

        </>}
        {/* Tab Body: Private Room */}
        {activeTab === 'PRIVATE' && (
          <div className="rounded-2xl bg-black/35 border border-tavern-gold/35 p-4 sm:p-5 space-y-4">
            {isWaitingRoom ? (
              <div className="text-center space-y-4 py-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-950/80 border border-amber-400/60 text-xs font-bold text-amber-200">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t("กำลังรอเพื่อนเข้าร่วมห้อง...")}</span>
                </div>

                <div className="rounded-2xl bg-black/55 border-2 border-tavern-gold-bright px-4 py-4 space-y-2">
                  <div className="text-[11px] font-semibold text-tavern-parchment/75 uppercase tracking-wider">{t("รหัสห้องส่วนตัว (Room Code)")}</div>
                  <div
                    data-testid="private-room-code"
                    className="font-display font-black text-xl sm:text-3xl tracking-wider text-tavern-gold-bright select-all break-all"
                  >
                    {online.roomCode ?? '......'}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!online.roomCode}
                    onClick={() => void handleCopyRoomCode()}
                    className="min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-700/90 hover:bg-amber-600 disabled:opacity-50 border border-amber-300 text-sm font-bold text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-200" />
                        <span>{t("คัดลอกแล้ว!")}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>{t("คัดลอกรหัส")}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => leaveOnlineMatch()}
                    className="min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-900/85 hover:bg-rose-800 border border-rose-400/70 text-sm font-bold text-rose-100 transition-colors"
                  >{t("ยกเลิกห้อง")}</button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Create Private Room */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-tavern-gold-bright">{t("สร้างห้องเล่นกับเพื่อน")}</div>
                  <button
                    type="button"
                    disabled={invalidDeck || isBusyMatchmaking}
                    onClick={() => spark && authStatus !== "AUTHENTICATED" ? setAuthModalOpen(true) : createPrivateRoom()}
                    className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-600 via-tavern-gold to-amber-600 hover:brightness-110 border border-tavern-gold-bright text-tavern-ink font-display font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 transition-all"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{spark ? t("สร้างห้องส่วนตัว (12 ตัว)", "Create private room (12 characters)") : t("สร้างห้องส่วนตัว (6 หลัก)")}</span>
                  </button>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-tavern-parchment/55">
                  <div className="h-px flex-1 bg-tavern-gold/25" />
                  <span>{t("หรือ")}</span>
                  <div className="h-px flex-1 bg-tavern-gold/25" />
                </div>

                {/* Join by Room Code */}
                <form onSubmit={handleJoinRoom} className="space-y-2">
                  <label
                    htmlFor="join-room-code-input"
                    className="block text-xs font-bold text-sky-200"
                  >{t("เข้าร่วมด้วยรหัสห้อง")}</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="join-room-code-input"
                      type="text"
                      maxLength={spark ? 12 : 6}
                      value={roomCodeInput}
                      onChange={(e) =>
                        setRoomCodeInput(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, spark ? 12 : 6),
                        )
                      }
                      placeholder={spark ? "A7K9P2X4M8TZ" : t("เช่น A7K9P2")}
                      className="flex-1 min-h-[44px] rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3.5 py-2 font-display font-extrabold text-base tracking-[0.22em] uppercase text-center sm:text-left text-tavern-parchment placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:text-tavern-parchment/45 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={invalidDeck || isBusyMatchmaking || roomCodeInput.trim().length < (spark ? 12 : 6)}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 border border-sky-300 text-sm font-extrabold text-white flex items-center justify-center gap-1.5 transition-colors flex-shrink-0"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{online.roomJoinPending ? t("กำลังเข้าร่วมห้อง…", "Joining room…") : t("เข้าร่วมห้อง")}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
