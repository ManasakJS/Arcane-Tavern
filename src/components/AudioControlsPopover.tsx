import React, { useEffect, useRef, useState } from 'react';
import { Music, Volume2, VolumeX } from '@/components/ArcaneIcons';
import { sfx } from '@/audio/sfx';
import { useLocale } from '@/i18n/Locale';
import { useGameStore } from '@/store/useGameStore';

interface AudioControlsPopoverProps {
  buttonClassName?: string;
}

/** Compact HUD audio mixer popover with quick Mute, BGM toggle, and BGM/SFX volume sliders. */
export const AudioControlsPopover: React.FC<AudioControlsPopoverProps> = ({ buttonClassName }) => {
  const { t } = useLocale();
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const bgmPct = Math.round(settings.bgmVolume * 100);
  const sfxPct = Math.round(settings.sfxVolume * 100);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          sfx.play('click');
          setOpen((prev) => !prev);
        }}
        aria-label={t('ตั้งค่าเสียง')}
        aria-expanded={open}
        title={t('ตั้งค่าเสียง')}
        className={buttonClassName}
      >
        {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>

      {open && (
        <div
          role="region"
          aria-label={t('ปรับระดับเสียง')}
          onClick={(e) => e.stopPropagation()}
          className="phone-audio-popover absolute right-0 top-full mt-2 z-50 w-64 rounded-2xl border border-tavern-gold/70 bg-[#1a1319]/95 backdrop-blur-md p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.85)] space-y-3 text-xs text-tavern-parchment"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-tavern-gold/25">
            <span className="font-display font-bold text-tavern-gold-bright">
              {t('ตั้งค่าเสียง')}
            </span>
            <button
              type="button"
              onClick={() => updateSettings({ muted: !settings.muted })}
              aria-pressed={settings.muted}
              className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors ${
                settings.muted
                  ? 'border-rose-400/70 bg-rose-950/70 text-rose-200'
                  : 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200'
              }`}
            >
              {settings.muted ? t('ปิดเสียงทั้งหมด') : t('เปิดเสียงเกมทั้งหมด')}
            </button>
          </div>

          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ bgmMuted: !settings.bgmMuted })}
                aria-pressed={!settings.bgmMuted}
                className="inline-flex items-center gap-1.5 font-semibold text-tavern-parchment/90 hover:text-tavern-gold-bright"
              >
                <Music
                  className={`w-3.5 h-3.5 ${
                    settings.muted || settings.bgmMuted ? 'text-rose-400' : 'text-amber-300'
                  }`}
                />
                <span>{t('เพลงพื้นหลัง (BGM)')}</span>
              </button>
              <span className="tabular-nums text-[11px] text-tavern-parchment/75">
                {settings.muted || settings.bgmMuted ? 'OFF' : `${bgmPct}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={bgmPct}
              aria-label={t('ความดังเพลง BGM')}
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

          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-tavern-parchment/90">
                <Volume2
                  className={`w-3.5 h-3.5 ${settings.muted ? 'text-rose-400' : 'text-emerald-400'}`}
                />
                <span>{t('ความดังเสียงเอฟเฟกต์')}</span>
              </span>
              <span className="tabular-nums text-[11px] text-tavern-parchment/75">
                {settings.muted ? 'OFF' : `${sfxPct}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={sfxPct}
              aria-label={t('ความดังเสียงเอฟเฟกต์')}
              disabled={settings.muted}
              onChange={(e) =>
                updateSettings({ sfxVolume: Number(e.target.value) / 100 })
              }
              onPointerUp={() => sfx.play('click')}
              onKeyUp={() => sfx.play('click')}
              className="w-full accent-emerald-400 cursor-pointer disabled:opacity-45"
            />
          </label>
        </div>
      )}
    </div>
  );
};
