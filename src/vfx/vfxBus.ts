import { findCardDef } from '@/engine';
import type { VfxCommand, VfxElement } from './types';

type VfxListener = (cmd: VfxCommand) => void;

const listeners = new Set<VfxListener>();

export const vfxBus = {
  emit(cmd: VfxCommand): void {
    if (listeners.size === 0) return;
    for (const listener of Array.from(listeners)) {
      listener(cmd);
    }
  },

  subscribe(listener: VfxListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

const CARD_VFX_OVERRIDES: Record<string, VfxElement> = {
  // Fire
  ember_imp: 'fire',
  crimson_charger: 'fire',
  fireball: 'fire',
  flame_wave: 'fire',
  inferno_dragon: 'fire',
  flame_archer: 'fire',
  pyro_apprentice: 'fire',
  archmage_solaris: 'fire',
  // Lightning
  lightning_bolt: 'lightning',
  storm_lancer: 'lightning',
  swift_raider: 'lightning',
  arcane_spark: 'lightning',
  arcane_tempest: 'lightning',
  hero_power: 'lightning',
  // Frost
  frost_bolt: 'frost',
  // Iron
  warlord_strike: 'iron',
  iron_bulwark: 'iron',
  shield_maiden: 'iron',
  // Holy
  village_healer: 'holy',
  holy_restoration: 'holy',
  sun_guardian: 'holy',
  radiant_cleric: 'holy',
  divine_blessing: 'holy',
  seraphina_dawn: 'holy',
  // Nature
  pack_leader: 'nature',
  // Gold
  the_coin: 'gold',
  war_banner: 'gold',
  battle_smith: 'gold',
  tavern_captain: 'gold',
  iron_colossus: 'gold',
};

export function resolveCardVfxElement(cardId?: string): VfxElement {
  if (!cardId) {
    return 'arcane';
  }

  const mapped = CARD_VFX_OVERRIDES[cardId];
  if (mapped) {
    return mapped;
  }

  const card = findCardDef(cardId);
  if (!card) {
    return 'arcane';
  }

  if (card.keywords.includes('CHARGE')) {
    return 'lightning';
  }

  return card.art.theme;
}
