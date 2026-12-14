import type { CardColor, ManaColor, PlayerId, StatusKind, TimeOfDay } from '@/engine';

import type { SpellCue } from './spellShowcase';

export type VfxElement =
  | 'fire'
  | 'lightning'
  | 'frost'
  | 'arcane'
  | 'holy'
  | 'nature'
  | 'iron'
  | 'shadow'
  | 'gold'
  | 'divine'
  | 'temporal';

export type FxQuality = 'high' | 'low';

export interface Point {
  x: number;
  y: number;
}

export type VfxCommand =
  | { type: 'FALLING_STAR'; at: Point; index: number }
  | { type: 'SPELL_SHOWCASE'; cues: readonly SpellCue[] }
  | { type: 'COLOR_STRIKE'; color: CardColor; from: Point; to: Point; damage: number }
  | { type: 'PROJECTILE'; from: Point; to: Point; element: VfxElement; durationMs?: number }
  | { type: 'LIGHTNING_BOLT'; from: Point; to: Point; color?: string; branches?: number }
  | {
      type: 'IMPACT_BURST';
      at: Point;
      element: VfxElement;
      intensity?: 'light' | 'medium' | 'heavy';
    }
  | { type: 'SLASH_ARC'; at: Point; angleRad: number; element: VfxElement }
  | { type: 'AOE_WAVE'; origin: Point; side: PlayerId | 'ALL_ENEMIES'; element: VfxElement }
  | { type: 'HEAL_MOTES'; at: Point; count?: number }
  | { type: 'BUFF_RING'; at: Point; element?: VfxElement }
  | { type: 'DEATH_SHATTER'; at: Point; element: VfxElement }
  | { type: 'CARD_BURN'; at: Point }
  | { type: 'DRAG_TRAIL'; at: Point; vx: number; vy: number; element: VfxElement }
  | { type: 'ARMOR_SHIELD'; at: Point; amount?: number }
  | { type: 'STATUS_PROC'; at: Point; status: StatusKind }
  | { type: 'REANIMATE_RISE'; at: Point; element?: VfxElement }
  | { type: 'DAY_NIGHT_SHIFT'; to: TimeOfDay }
  | { type: 'LAND_TAP_SHIMMER'; at: Point; color: ManaColor }
  | { type: 'CLEAR_ALL' };
