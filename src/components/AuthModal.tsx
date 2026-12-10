import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Crown,
  Edit3,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Shield,
  User,
  X,
} from '@/components/ArcaneIcons';
import { useLocale } from '@/i18n/Locale';
import { useAuthStore } from '@/store/useAuthStore';
import { useGameStore } from '@/store/useGameStore';

type AuthFormMode = 'SIGN_IN' | 'REGISTER' | 'FORGOT';

const GoogleGlyph: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 flex-shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12Z"
    />
    <path
      fill="#34A853"
      d="M3.6 7.5 6.8 9.8C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5Z"
    />
    <path
      fill="#FBBC05"
      d="M12 21.5c2.5 0 4.7-.8 6.2-2.3l-2.9-2.4c-.8.6-1.9 1-3.3 1-3.9 0-5.2-2.6-5.5-3.9l-3.2 2.5c1.5 3 4.7 5.1 8.7 5.1Z"
    />
    <path
      fill="#4285F4"
      d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.2 2.5-2.2 3.1l2.9 2.4c1.7-1.6 2.9-4 2.9-7.8Z"
    />
  </svg>
);

export const AuthModal: React.FC = () => {
  const { locale, t } = useLocale();
  const open = useAuthStore((s) => s.authModalOpen);
  const status = useAuthStore((s) => s.status);
  const firebaseConfigured = useAuthStore((s) => s.firebaseConfigured);
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const maxCloudDecks = useAuthStore((s) => s.maxCloudDecks);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const syncNotice = useAuthStore((s) => s.syncNotice);
  const error = useAuthStore((s) => s.error);
  const busy = useAuthStore((s) => s.busy);

  const setAuthModalOpen = useAuthStore((s) => s.setAuthModalOpen);
  const clearError = useAuthStore((s) => s.clearError);
  const clearSyncNotice = useAuthStore((s) => s.clearSyncNotice);
  const signInGoogle = useAuthStore((s) => s.signInGoogle);
  const signInEmail = useAuthStore((s) => s.signInEmail);
  const registerEmail = useAuthStore((s) => s.registerEmail);
  const sendResetEmail = useAuthStore((s) => s.sendResetEmail);
  const signOut = useAuthStore((s) => s.signOut);
  const updateDisplayName = useAuthStore((s) => s.updateDisplayName);

  const customDecksCount = useGameStore((s) => s.customDecks.length);

  const [mode, setMode] = useState<AuthFormMode>('SIGN_IN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [nameSaved, setNameSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    setResetSent(false);
    setEditingName(false);
    setNameSaved(false);
    if (profile?.displayName) {
      setNameInput(profile.displayName);
    }
  }, [open, profile?.displayName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setAuthModalOpen]);

  if (!open) return null;

  const isAuthenticated = status === 'AUTHENTICATED' && user !== null;
  const shownName =
    profile?.displayName ?? user?.displayName ?? user?.email?.split('@')[0] ?? 'Duelist';

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setResetSent(false);

    if (mode === 'FORGOT') {
      const ok = await sendResetEmail(email, locale);
      if (ok) setResetSent(true);
      return;
    }

    if (mode === 'REGISTER') {
      await registerEmail(email, password, registerName, locale);
      return;
    }

    await signInEmail(email, password, locale);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateDisplayName(nameInput);
    if (ok) {
      setEditingName(false);
      setNameSaved(true);
      window.setTimeout(() => setNameSaved(false), 2000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={() => setAuthModalOpen(false)}
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-md w-full max-h-[92dvh] overflow-y-auto tavern-scroll rounded-3xl tavern-dialog tavern-wood-bg border-2 border-tavern-gold-bright shadow-[0_24px_70px_rgba(0,0,0,0.95)] p-4 sm:p-6 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-tavern-gold/30">
          <div className="space-y-1 min-w-0">
            <h2
              id="auth-modal-title"
              className="font-display font-extrabold text-xl text-tavern-gold-bright flex items-center gap-2"
            >
              <Shield className="w-5 h-5 text-amber-300 flex-shrink-0" />
              <span>
                {isAuthenticated
                  ? t('บัญชีนักผจญภัย', 'Duelist Account')
                  : t('เข้าสู่ระบบ & ซิงค์เด็ค', 'Sign In & Cloud Decks')}
              </span>
            </h2>
            <p className="text-xs text-tavern-parchment/75">
              {isAuthenticated
                ? t(
                    'เด็คสร้างเองและคะแนน Quick Match MMR ผูกกับบัญชีนี้',
                    'Your custom decks and Quick Match MMR are tied to this account.',
                  )
                : t(
                    'ซิงค์เด็คข้ามเครื่อง (สูงสุด 20 เด็ค) และบันทึก MMR ในโหมด Quick Match',
                    'Sync up to 20 custom decks across devices and track Quick Match MMR.',
                  )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label={t('ปิดหน้าต่างบัญชี', 'Close account dialog')}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-tavern-wood-light border border-tavern-gold/40 text-tavern-parchment hover:text-white flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/85 border border-rose-400/75 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-rose-100"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-300 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
            <button
              type="button"
              onClick={clearError}
              aria-label={t('ปิดข้อความแจ้งเตือน', 'Dismiss error')}
              className="p-1 rounded-lg hover:bg-rose-900/80 text-rose-200 flex-shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Sync Notice Banner */}
        {syncNotice && (
          <div className="rounded-xl bg-emerald-950/80 border border-emerald-400/60 px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-emerald-100">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 flex-shrink-0 mt-0.5" />
              <span>{syncNotice}</span>
            </div>
            <button
              type="button"
              onClick={clearSyncNotice}
              aria-label={t('ปิดประกาศการซิงค์', 'Dismiss sync notice')}
              className="p-1 rounded-lg hover:bg-emerald-900/80 text-emerald-200 flex-shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isAuthenticated ? (
          <div className="space-y-4">
            {/* Profile Card */}
            <div className="rounded-2xl bg-black/35 border border-tavern-gold/35 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-amber-950/90 border border-amber-300/60 flex items-center justify-center text-amber-200 flex-shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-base text-tavern-parchment truncate flex items-center gap-1.5">
                      <span className="truncate">{shownName}</span>
                      {nameSaved && (
                        <Check className="w-4 h-4 text-emerald-300 flex-shrink-0" />
                      )}
                    </div>
                    {user.email && (
                      <div className="text-xs text-tavern-parchment/65 truncate">
                        {user.email}
                      </div>
                    )}
                  </div>
                </div>

                {!editingName && (
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(shownName);
                      setEditingName(true);
                    }}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-tavern-wood-light border border-tavern-gold/40 text-xs font-semibold text-tavern-gold-bright hover:brightness-110 inline-flex items-center gap-1 flex-shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t('แก้ชื่อ', 'Edit')}</span>
                  </button>
                )}
              </div>

              {editingName && (
                <form onSubmit={handleSaveName} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={24}
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    aria-label={t('ชื่อในเกม', 'Display Name')}
                    className="flex-1 min-h-[40px] rounded-xl bg-tavern-wood border border-tavern-gold/50 px-3 py-1.5 text-sm text-tavern-parchment focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-amber-500 to-tavern-gold text-tavern-ink font-bold text-xs disabled:opacity-60"
                  >
                    {t('บันทึก', 'Save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-black/40 border border-tavern-gold/30 text-xs text-tavern-parchment/80"
                  >
                    {t('ยกเลิก', 'Cancel')}
                  </button>
                </form>
              )}

              {/* Stats Grid */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                <div className="rounded-xl bg-black/40 border border-amber-400/35 p-2 text-center">
                  <div className="text-[10px] font-bold text-amber-300/85 flex items-center justify-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>MMR</span>
                  </div>
                  <div className="font-display font-extrabold text-base text-tavern-gold-bright tabular-nums mt-0.5">
                    {profile?.mmr ?? 1000}
                  </div>
                </div>
                <div className="rounded-xl bg-black/40 border border-emerald-400/25 p-2 text-center">
                  <div className="text-[10px] font-bold text-emerald-300/85">
                    {t('ชนะ', 'Wins')}
                  </div>
                  <div className="font-display font-extrabold text-base text-emerald-200 tabular-nums mt-0.5">
                    {profile?.wins ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-black/40 border border-rose-400/25 p-2 text-center">
                  <div className="text-[10px] font-bold text-rose-300/85">
                    {t('แพ้', 'Losses')}
                  </div>
                  <div className="font-display font-extrabold text-base text-rose-200 tabular-nums mt-0.5">
                    {profile?.losses ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-black/40 border border-sky-400/25 p-2 text-center">
                  <div className="text-[10px] font-bold text-sky-300/85">
                    {t('เสมอ', 'Draws')}
                  </div>
                  <div className="font-display font-extrabold text-base text-sky-200 tabular-nums mt-0.5">
                    {profile?.draws ?? 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Cloud Decks Summary */}
            <div className="rounded-2xl bg-black/30 border border-tavern-gold/30 p-3.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <Layers className="w-4 h-4 text-cyan-300 flex-shrink-0" />
                <div>
                  <div className="font-bold text-tavern-parchment">
                    {t('เด็คบน Cloud', 'Cloud Custom Decks')}: {customDecksCount} / {maxCloudDecks}
                  </div>
                  <div className="text-[11px] text-tavern-parchment/65">
                    {syncStatus === 'SYNCING'
                      ? t('กำลังซิงค์ข้อมูล...', 'Syncing with server...')
                      : syncStatus === 'ERROR'
                        ? t('ซิงค์ไม่สำเร็จ ใช้แคชชั่วคราว', 'Sync failed; using local cache')
                        : t('ซิงค์อัตโนมัติพร้อมใช้งาน', 'Auto-synced and ready')}
                  </div>
                </div>
              </div>
              {syncStatus === 'SYNCING' ? (
                <Loader2 className="w-4 h-4 text-cyan-300 animate-spin flex-shrink-0" />
              ) : syncStatus === 'ERROR' ? (
                <CloudOff className="w-4 h-4 text-rose-300 flex-shrink-0" />
              ) : (
                <Cloud className="w-4 h-4 text-emerald-300 flex-shrink-0" />
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void signOut()}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-rose-950/85 hover:bg-rose-900 border border-rose-400/60 text-sm font-bold text-rose-100 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('ออกจากระบบ (กลับเป็น Guest)', 'Sign Out (Switch to Guest)')}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {!firebaseConfigured && (
              <div className="rounded-xl bg-amber-950/80 border border-amber-400/60 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed">
                {t(
                  'ยังไม่ได้ตั้งค่า Firebase Web Config (VITE_FIREBASE_*) ในสภาพแวดล้อมนี้ ระบบจึงทำงานในโหมดผู้เยี่ยมชม (Guest)',
                  'Firebase Web Config (VITE_FIREBASE_*) is not configured in this environment. Running in Guest mode.',
                )}
              </div>
            )}

            {/* Google Sign-In */}
            <button
              type="button"
              disabled={busy || !firebaseConfigured}
              onClick={() => void signInGoogle(locale)}
              className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-white hover:bg-neutral-100 text-neutral-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-md disabled:opacity-50 transition-colors"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleGlyph />}
              <span>{t('เข้าสู่ระบบด้วย Google', 'Continue with Google')}</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-tavern-parchment/55">
              <span className="flex-1 h-px bg-tavern-gold/25" />
              <span>{t('หรือใช้อีเมล', 'or with email')}</span>
              <span className="flex-1 h-px bg-tavern-gold/25" />
            </div>

            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/45 border border-tavern-gold/30">
              <button
                type="button"
                onClick={() => {
                  clearError();
                  setResetSent(false);
                  setMode('SIGN_IN');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                  mode === 'SIGN_IN' || mode === 'FORGOT'
                    ? 'bg-tavern-wood-light text-tavern-gold-bright border border-tavern-gold/50'
                    : 'text-tavern-parchment/70 hover:text-white'
                }`}
              >
                {t('เข้าสู่ระบบ', 'Sign In')}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearError();
                  setResetSent(false);
                  setMode('REGISTER');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                  mode === 'REGISTER'
                    ? 'bg-tavern-wood-light text-tavern-gold-bright border border-tavern-gold/50'
                    : 'text-tavern-parchment/70 hover:text-white'
                }`}
              >
                {t('สมัครสมาชิก', 'Create Account')}
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-3">
              {mode === 'REGISTER' && (
                <div className="space-y-1">
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-bold text-tavern-gold-bright"
                  >
                    {t('ชื่อผู้เล่น (ไม่บังคับ)', 'Display Name (optional)')}
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    maxLength={24}
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    placeholder={t('เช่น ArcaneMage', 'e.g. ArcaneMage')}
                    className="w-full min-h-[42px] rounded-xl bg-tavern-wood border border-tavern-gold/45 px-3 py-2 text-sm text-tavern-parchment placeholder:text-tavern-parchment/40 focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-bold text-tavern-gold-bright"
                >
                  {t('อีเมล', 'Email')}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="duelist@example.com"
                  className="w-full min-h-[42px] rounded-xl bg-tavern-wood border border-tavern-gold/45 px-3 py-2 text-sm text-tavern-parchment placeholder:text-tavern-parchment/40 focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                />
              </div>

              {mode !== 'FORGOT' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-bold text-tavern-gold-bright"
                    >
                      {t('รหัสผ่าน', 'Password')}
                    </label>
                    {mode === 'SIGN_IN' && (
                      <button
                        type="button"
                        onClick={() => {
                          clearError();
                          setResetSent(false);
                          setMode('FORGOT');
                        }}
                        className="text-[11px] font-semibold text-amber-300 hover:underline"
                      >
                        {t('ลืมรหัสผ่าน?', 'Forgot password?')}
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'REGISTER' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[42px] rounded-xl bg-tavern-wood border border-tavern-gold/45 px-3 py-2 text-sm text-tavern-parchment placeholder:text-tavern-parchment/40 focus:outline-none focus:ring-2 focus:ring-tavern-gold-bright"
                  />
                </div>
              )}

              {mode === 'FORGOT' && resetSent && (
                <div className="rounded-xl bg-emerald-950/80 border border-emerald-400/60 px-3 py-2 text-xs text-emerald-100">
                  {t(
                    'ส่งลิงก์รีเซ็ตรหัสผ่านไปยังอีเมลของคุณแล้ว กรุณาตรวจสอบกล่องจดหมาย',
                    'Password reset link sent. Please check your inbox.',
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !firebaseConfigured}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-tavern-gold hover:brightness-110 text-tavern-ink font-display font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === 'FORGOT' ? (
                  <Mail className="w-4 h-4" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>
                  {mode === 'FORGOT'
                    ? t('ส่งอีเมลรีเซ็ตรหัสผ่าน', 'Send Reset Email')
                    : mode === 'REGISTER'
                      ? t('สมัครสมาชิกและซิงค์เด็ค', 'Register & Sync Decks')
                      : t('เข้าสู่ระบบด้วยอีเมล', 'Sign In with Email')}
                </span>
              </button>

              {mode === 'FORGOT' && (
                <button
                  type="button"
                  onClick={() => setMode('SIGN_IN')}
                  className="w-full text-center text-xs text-tavern-parchment/75 hover:text-white py-1"
                >
                  {t('กลับไปหน้าเข้าสู่ระบบ', 'Back to Sign In')}
                </button>
              )}
            </form>

            <p className="text-[11px] text-center text-tavern-parchment/65 leading-relaxed">
              {t(
                'เด็คที่สร้างไว้ในเครื่องตอนเล่น Guest จะถูกนำเข้าสู่บัญชี Cloud อัตโนมัติเมื่อเข้าสู่ระบบ (สูงสุด 20 เด็ค)',
                'Any local Guest decks will be merged into your Cloud account automatically upon sign-in (up to 20 decks).',
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
