import type { VfxPreset } from './types';

export interface VfxPreferences {
  preset: VfxPreset;
  reduceFlashes: boolean;
  reduceShake: boolean;
}

export interface ShakeOffset {
  x: number;
  y: number;
}

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/**
 * Single owner of visual-only VFX timing, trauma-based board shake,
 * WCAG 2.3.1 flash-rate limiting (<= 3 large flashes/sec), and VFX preferences.
 *
 * Never pauses or delays the game-engine store queue or player input.
 */
class VfxClockController {
  private prefs: VfxPreferences = {
    preset: 'balanced',
    reduceFlashes: false,
    reduceShake: false,
  };

  // Visual-only hit-stop / slow-motion state (shared deadline, never speeds up existing slow-mo)
  private slowUntilMs = 0;
  private slowScale = 1;

  // Trauma-based camera/board shake state (summed sines, decays in real time, snaps to 0 at rest)
  private trauma = 0;
  private shakePhase = 0;
  private lastShakeSampleMs = 0;
  private readonly shakeListeners = new Set<(offset: ShakeOffset) => void>();
  private shakeRafId: number | null = null;

  // Sliding 1000ms window for WCAG 2.3.1 (<= 3 large flashes per second)
  private readonly flashTimestamps: number[] = [];

  setPreferences(partial: Partial<VfxPreferences>): void {
    this.prefs = { ...this.prefs, ...partial };
    if (this.prefs.reduceShake || this.prefs.preset === 'minimal') {
      this.resetShake();
    }
  }

  getPreferences(): Readonly<VfxPreferences> {
    return this.prefs;
  }

  getPreset(): VfxPreset {
    return this.prefs.preset;
  }

  isReduceFlashes(): boolean {
    return this.prefs.reduceFlashes || prefersReducedMotionNow();
  }

  isReduceShake(): boolean {
    return this.prefs.reduceShake || this.prefs.preset === 'minimal' || prefersReducedMotionNow();
  }

  /**
   * Brief visual-only impact freeze (default 70ms at 5% speed).
   * Overlapping calls extend the shared deadline and keep the slowest timeScale.
   */
  triggerHitStop(durationMs = 70, slowScale = 0.05, nowMs = performance.now()): void {
    if (durationMs <= 0) return;
    if (this.prefs.preset === 'minimal' || prefersReducedMotionNow()) return;
    const clampedDuration = Math.min(150, durationMs);
    const clampedScale = Math.max(0.02, Math.min(1, slowScale));
    const deadline = nowMs + clampedDuration;
    if (nowMs >= this.slowUntilMs) {
      this.slowScale = clampedScale;
      this.slowUntilMs = deadline;
    } else {
      this.slowUntilMs = Math.max(this.slowUntilMs, deadline);
      this.slowScale = Math.min(this.slowScale, clampedScale);
    }
  }

  /**
   * Brief dramatic slow-motion for lethal climax (visual-only, never blocks input).
   */
  triggerSlowMo(durationMs = 600, slowScale = 0.4, nowMs = performance.now()): void {
    if (durationMs <= 0) return;
    if (this.prefs.preset === 'minimal' || prefersReducedMotionNow()) return;
    const clampedDuration = Math.min(900, durationMs);
    const clampedScale = Math.max(0.15, Math.min(1, slowScale));
    const deadline = nowMs + clampedDuration;
    if (nowMs >= this.slowUntilMs) {
      this.slowScale = clampedScale;
      this.slowUntilMs = deadline;
    } else {
      this.slowUntilMs = Math.max(this.slowUntilMs, deadline);
      this.slowScale = Math.min(this.slowScale, clampedScale);
    }
  }

  /**
   * Returns visual timeScale in [0.02, 1.0]. Restores to 1.0 automatically once deadline passes.
   */
  getTimeScale(nowMs = performance.now()): number {
    if (this.slowUntilMs <= 0) return 1;
    if (nowMs >= this.slowUntilMs) {
      this.slowUntilMs = 0;
      this.slowScale = 1;
      return 1;
    }
    return this.slowScale;
  }

  /**
   * WCAG 2.3.1 governor: allows at most 3 large bright flashes in any rolling 1000ms window.
   */
  canEmitFlash(nowMs = performance.now()): boolean {
    if (this.isReduceFlashes()) return false;
    while (this.flashTimestamps.length > 0 && nowMs - this.flashTimestamps[0] >= 1000) {
      this.flashTimestamps.shift();
    }
    if (this.flashTimestamps.length >= 3) {
      return false;
    }
    this.flashTimestamps.push(nowMs);
    return true;
  }

  /**
   * Adds decaying trauma in [0, 1] for board container shake (max 6px offset).
   */
  addBoardTrauma(amount: number, nowMs = performance.now()): void {
    if (amount <= 0 || this.isReduceShake()) return;
    if (this.trauma <= 0) {
      this.lastShakeSampleMs = nowMs;
    }
    this.trauma = Math.min(1, this.trauma + amount);
    this.ensureShakeLoop();
  }

  getTrauma(): number {
    return this.trauma;
  }

  /**
   * Steps trauma decay in real time and returns the current pixel offset (snaps to 0 at rest).
   */
  sampleBoardShake(nowMs = performance.now()): ShakeOffset {
    if (this.trauma <= 0 || this.isReduceShake()) {
      this.trauma = 0;
      return { x: 0, y: 0 };
    }
    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastShakeSampleMs) / 1000));
    this.lastShakeSampleMs = nowMs;
    this.trauma = Math.max(0, this.trauma - 2.1 * dt);
    if (this.trauma <= 0.001) {
      this.trauma = 0;
      return { x: 0, y: 0 };
    }
    const strength = this.trauma * this.trauma;
    this.shakePhase += dt * 36;
    const maxOffset = this.prefs.preset === 'cinematic' ? 6.5 : 5.2;
    return {
      x: Math.sin(this.shakePhase * 1.7) * maxOffset * strength,
      y: Math.sin(this.shakePhase * 2.3) * (maxOffset * 0.72) * strength,
    };
  }

  subscribeShake(listener: (offset: ShakeOffset) => void): () => void {
    this.shakeListeners.add(listener);
    return () => {
      this.shakeListeners.delete(listener);
      if (this.shakeListeners.size === 0 && this.shakeRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this.shakeRafId);
        this.shakeRafId = null;
      }
    };
  }

  resetShake(): void {
    this.trauma = 0;
    if (this.shakeRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.shakeRafId);
      this.shakeRafId = null;
    }
    for (const listener of this.shakeListeners) {
      listener({ x: 0, y: 0 });
    }
  }

  reset(): void {
    this.slowUntilMs = 0;
    this.slowScale = 1;
    this.flashTimestamps.length = 0;
    this.resetShake();
  }

  private ensureShakeLoop(): void {
    if (
      this.shakeRafId !== null ||
      this.shakeListeners.size === 0 ||
      typeof requestAnimationFrame === 'undefined'
    ) {
      return;
    }
    const tick = (nowMs: number) => {
      this.shakeRafId = null;
      const offset = this.sampleBoardShake(nowMs);
      for (const listener of this.shakeListeners) {
        listener(offset);
      }
      if (this.trauma > 0 && this.shakeListeners.size > 0) {
        this.shakeRafId = requestAnimationFrame(tick);
      }
    };
    this.shakeRafId = requestAnimationFrame(tick);
  }
}

export const vfxClock = new VfxClockController();
