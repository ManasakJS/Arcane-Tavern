export interface AudioSettingsSnapshot {
  muted: boolean;
  bgmMuted: boolean;
  sfxVolume: number;
  bgmVolume: number;
}

export const AUDIO_SETTINGS_STORAGE_KEY = 'arcane_tavern_audio_v1';

export const DEFAULT_AUDIO_SETTINGS: AudioSettingsSnapshot = {
  muted: false,
  bgmMuted: false,
  sfxVolume: 0.8,
  bgmVolume: 0.45,
};

export function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(1, value));
}

/** Loads persisted audio preferences safely, returning clamped defaults on missing or invalid storage. */
export function loadAudioSettings(): AudioSettingsSnapshot {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
  try {
    const raw = window.localStorage?.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettingsSnapshot> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_AUDIO_SETTINGS.muted,
      bgmMuted:
        typeof parsed.bgmMuted === 'boolean' ? parsed.bgmMuted : DEFAULT_AUDIO_SETTINGS.bgmMuted,
      sfxVolume: clampVolume(parsed.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
      bgmVolume: clampVolume(parsed.bgmVolume, DEFAULT_AUDIO_SETTINGS.bgmVolume),
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

/** Persists user audio preferences (non-PII) to localStorage without throwing on restricted contexts. */
export function saveAudioSettings(settings: AudioSettingsSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized: AudioSettingsSnapshot = {
      muted: Boolean(settings.muted),
      bgmMuted: Boolean(settings.bgmMuted),
      sfxVolume: clampVolume(settings.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
      bgmVolume: clampVolume(settings.bgmVolume, DEFAULT_AUDIO_SETTINGS.bgmVolume),
    };
    window.localStorage?.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Storage failures (quota / privacy mode) must never disrupt audio or gameplay.
  }
}
