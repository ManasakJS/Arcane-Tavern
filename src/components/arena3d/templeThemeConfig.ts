/**
 * Central Dev configuration for locking the primary 3D Temple Arena and
 * switching its active seasonal / reskin Theme Pack from a single place.
 *
 * - Flip `ACTIVE_TEMPLE_THEME` to switch the entire game (3D scene, lighting,
 *   vista panorama, surface shaders, particles, seasonal props & 2D Low fallback).
 * - In local Dev (`import.meta.env.DEV`), append `?templeTheme=<id>` to the URL
 *   to preview any registered theme without modifying code. Production builds
 *   strictly ignore the URL query parameter.
 */

export const TEMPLE_THEME_IDS = ['default', 'christmas'] as const;

export type TempleThemeId = (typeof TEMPLE_THEME_IDS)[number];

/**
 * Keep all matches locked to the upgraded primary STONE 3D Temple arena
 * (ignoring elemental Field card biome swaps) unless explicitly unlocked.
 */
export const LOCK_PRIMARY_TEMPLE_ARENA = true;

/**
 * Active Temple Theme Pack used across the entire game.
 * Change this single constant to switch seasonal themes globally.
 */
export const ACTIVE_TEMPLE_THEME: TempleThemeId = 'christmas';

export function isValidTempleThemeId(value: unknown): value is TempleThemeId {
  return (
    typeof value === 'string' &&
    (TEMPLE_THEME_IDS as readonly string[]).includes(value)
  );
}

export interface ResolveTempleThemeOptions {
  /** Override dev-mode check (defaults to `import.meta.env?.DEV`). */
  devMode?: boolean;
  /** Override URL search string (defaults to `window.location.search`). */
  search?: string;
  /** Fallback theme id if no valid dev override is present (defaults to `ACTIVE_TEMPLE_THEME`). */
  fallback?: TempleThemeId;
}

/**
 * Resolves the active Temple Theme Pack ID.
 * Supports `?templeTheme=<id>` strictly in Dev mode; production always returns `ACTIVE_TEMPLE_THEME`.
 */
export function resolveActiveTempleThemeId(
  options: ResolveTempleThemeOptions = {},
): TempleThemeId {
  const fallback = options.fallback ?? ACTIVE_TEMPLE_THEME;
  const devMode = options.devMode ?? Boolean(import.meta.env?.DEV);
  if (!devMode) {
    return fallback;
  }

  const rawSearch =
    options.search ??
    (typeof window !== 'undefined' ? window.location.search : '');
  if (!rawSearch) {
    return fallback;
  }

  try {
    const params = new URLSearchParams(rawSearch);
    const candidate = params.get('templeTheme');
    if (isValidTempleThemeId(candidate)) {
      return candidate;
    }
  } catch {
    // Ignore malformed query strings and use configured default
  }

  return fallback;
}
