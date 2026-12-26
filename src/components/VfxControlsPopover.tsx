import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from '@/components/ArcaneIcons';
import { sfx } from '@/audio/sfx';
import { useLocale } from '@/i18n/Locale';
import { useGameStore, type ArenaCameraAngle } from '@/store/useGameStore';
import { ARENA_CAMERA_MIN_VIEWPORT_HEIGHT } from '@/components/arena3d/arenaCameraConstants';
import type { VfxPreset } from '@/vfx/types';

interface VfxControlsPopoverProps {
  buttonClassName?: string;
  compact?: boolean;
}

const PRESET_OPTIONS: Array<{ value: VfxPreset; labelTh: string; labelEn: string }> = [
  { value: 'minimal', labelTh: 'เบาสุด', labelEn: 'Minimal' },
  { value: 'balanced', labelTh: 'สมดุล', labelEn: 'Balanced' },
  { value: 'cinematic', labelTh: 'จัดเต็ม', labelEn: 'Cinematic' },
];

const CAMERA_ANGLE_OPTIONS: Array<{ value: ArenaCameraAngle; labelTh: string; labelEn: string }> = [
  { value: 'cinematic', labelTh: 'มุมกว้าง', labelEn: 'Cinematic' },
  { value: 'balanced', labelTh: 'สมดุล', labelEn: 'Balanced' },
  { value: 'tactical', labelTh: 'มุมสูง', labelEn: 'Tactical' },
];

function isDesktopCameraViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerHeight >= ARENA_CAMERA_MIN_VIEWPORT_HEIGHT;
}

/** Compact HUD VFX popover: Minimal / Balanced / Cinematic + Reduce Flashes + Reduce Shake + 3D Quality. */
export const VfxControlsPopover: React.FC<VfxControlsPopoverProps> = ({
  buttonClassName,
  compact = false,
}) => {
  const { t } = useLocale();
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [open, setOpen] = useState(false);
  const [canChooseCamera, setCanChooseCamera] = useState<boolean>(isDesktopCameraViewport);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => setCanChooseCamera(isDesktopCameraViewport());
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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

  const presetMeta =
    PRESET_OPTIONS.find((opt) => opt.value === settings.vfxPreset) ?? PRESET_OPTIONS[1];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          sfx.play('click');
          setOpen((prev) => !prev);
        }}
        aria-label={t(
          `ตั้งค่าเอฟเฟกต์ (${presetMeta.labelTh})`,
          `VFX Settings (${presetMeta.labelEn})`,
        )}
        aria-expanded={open}
        title={t('ตั้งค่าเอฟเฟกต์ (VFX Settings)', 'VFX Settings')}
        className={buttonClassName}
      >
        <Sparkles className={compact ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
        {!compact && (
          <span className="hidden lg:inline">
            FX: {settings.fxQuality === 'low' ? t('เบา', 'Low') : t(presetMeta.labelTh, presetMeta.labelEn)}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label={t('ตั้งค่าเอฟเฟกต์', 'VFX Settings')}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-2 z-50 w-64 rounded-2xl border border-tavern-gold/70 bg-[#1a1319]/95 backdrop-blur-md p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.85)] space-y-3 text-xs text-tavern-parchment"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-tavern-gold/25">
            <span className="font-display font-bold text-tavern-gold-bright">
              {t('ตั้งค่าเอฟเฟกต์ (VFX)', 'VFX Settings')}
            </span>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  fxQuality: settings.fxQuality === 'high' ? 'low' : 'high',
                })
              }
              aria-pressed={settings.fxQuality === 'high'}
              className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors ${
                settings.fxQuality === 'high'
                  ? 'border-sky-400/70 bg-indigo-950/75 text-sky-200'
                  : 'border-amber-500/40 bg-stone-900/80 text-tavern-parchment/80'
              }`}
            >
              {settings.fxQuality === 'high' ? t('3D สูง', '3D High') : t('2D เบา', '2D Low')}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-tavern-parchment/80">
              {t('ระดับความเข้มเอฟเฟกต์', 'Intensity Preset')}
            </div>
            <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={t('ระดับความเข้มเอฟเฟกต์', 'VFX Intensity Preset')}>
              {PRESET_OPTIONS.map((opt) => {
                const active = settings.vfxPreset === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      sfx.play('click');
                      updateSettings({ vfxPreset: opt.value });
                    }}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                      active
                        ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                        : 'border-tavern-gold/25 bg-black/30 text-tavern-parchment/75 hover:border-tavern-gold/55'
                    }`}
                  >
                    {t(opt.labelTh, opt.labelEn)}
                  </button>
                );
              })}
            </div>
          </div>

          {settings.fxQuality === 'high' && canChooseCamera && (
            <div className="space-y-1.5 pt-1 border-t border-tavern-gold/20">
              <div className="text-[11px] font-semibold text-tavern-parchment/80">
                {t('มุมกล้องอารีน่า', 'Arena Camera')}
              </div>
              <div
                className="grid grid-cols-3 gap-1"
                role="radiogroup"
                aria-label={t('มุมกล้องอารีน่า', 'Arena Camera Angle')}
              >
                {CAMERA_ANGLE_OPTIONS.map((opt) => {
                  const active = settings.arenaCameraAngle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        sfx.play('click');
                        updateSettings({ arenaCameraAngle: opt.value });
                      }}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                        active
                          ? 'border-sky-300 bg-sky-500/20 text-sky-100'
                          : 'border-tavern-gold/25 bg-black/30 text-tavern-parchment/75 hover:border-tavern-gold/55'
                      }`}
                    >
                      {t(opt.labelTh, opt.labelEn)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-1 border-t border-tavern-gold/20">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold text-tavern-parchment/90">{t('ปิดอนิเมชั่น Legendary','Disable Legendary animations')}</span>
              <input type="checkbox" checked={!!settings.disableLegendaryAnimations}
                onChange={e=>updateSettings({disableLegendaryAnimations:e.target.checked})}
                className="h-4 w-4 accent-amber-400 cursor-pointer" />
            </label>
            <p className="text-[11px] leading-relaxed text-tavern-parchment/70">
              {t('ข้ามฉากเวทและอัญเชิญ Legendary แต่ยังแสดงผลการ์ดตามปกติ','Skip Legendary spell and summon cinematics; normal card effects still resolve.')}
            </p>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold text-tavern-parchment/90">
                {t('ลดแฟลชสว่าง', 'Reduce Flashes')}
              </span>
              <input
                type="checkbox"
                checked={settings.reduceFlashes}
                onChange={(e) => updateSettings({ reduceFlashes: e.target.checked })}
                className="h-4 w-4 accent-amber-400 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-semibold text-tavern-parchment/90">
                {t('ลดการสั่นสนาม', 'Reduce Shake')}
              </span>
              <input
                type="checkbox"
                checked={settings.reduceShake}
                onChange={(e) => updateSettings({ reduceShake: e.target.checked })}
                className="h-4 w-4 accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
