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

export type VfxPreset = 'minimal' | 'balanced' | 'cinematic';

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
  | {
      type: 'AOE_WAVE';
      origin: Point;
      side: PlayerId | 'ALL_ENEMIES';
      element: VfxElement;
      hasAtmosphere?: boolean;
    }
  | { type: 'HEAL_MOTES'; at: Point; count?: number; amount?: number }
  | { type: 'BUFF_RING'; at: Point; element?: VfxElement; amount?: number; isLegendary?: boolean }
  | { type: 'DEATH_SHATTER'; at: Point; element: VfxElement }
  | { type: 'CARD_BURN'; at: Point }
  | { type: 'DRAG_TRAIL'; at: Point; vx: number; vy: number; element: VfxElement }
  | { type: 'ARMOR_SHIELD'; at: Point; amount?: number }
  | { type: 'STATUS_PROC'; at: Point; status: StatusKind; sourceAt?: Point; targetId?: string; isTick?: boolean }
  | { type: 'BLIZZARD_FREEZE'; side: PlayerId | 'BOTH'; targetIds?: string[] }
  | { type: 'DELUGE_WET'; side: PlayerId | 'BOTH'; targetIds?: string[] }
  | { type: 'INFERNO_BURN'; side: PlayerId | 'BOTH'; targetIds?: string[] }
  | { type: 'BURN_COMBUSTION'; at: Point; targetId?: string }
  | { type: 'REANIMATE_RISE'; at: Point; element?: VfxElement }
  | { type: 'DAY_NIGHT_SHIFT'; to: TimeOfDay }
  | { type: 'LAND_TAP_SHIMMER'; at: Point; color: ManaColor }
  | { type: 'MANA_SPEND'; from: Point; to: Point; color: ManaColor }
  | { type: 'SPELL_ORIGIN'; at: Point; element: VfxElement }
  | { type: 'LETHAL_CLIMAX'; at: Point; winner: 'PLAYER_WIN' | 'AI_WIN' | 'DRAW' }
  | { type: 'CLEAR_ALL' };
