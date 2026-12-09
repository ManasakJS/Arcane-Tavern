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
  ember_goblin: 'fire',
  spark_striker: 'fire',
  cinder_raider: 'fire',
  pyro_archer: 'fire',
  crimson_charger: 'fire',
  fireball: 'fire',
  flame_wave: 'fire',
  flame_sweep: 'fire',
  volcanic_burst: 'fire',
  blaze_x_invocation: 'fire',
  meteor_cataclysm: 'fire',
  inferno_dragon: 'fire',
  inferno_hellkite: 'fire',
  ember_forge: 'fire',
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
  frost_bind: 'frost',
  frost_mage: 'frost',
  unsummon_wave: 'frost',
  leviathan_tempest: 'frost',
  tidal_mana_geode: 'frost',
  chronos_elemental: 'frost',
  mind_tide_x: 'arcane',
  // Iron
  warlord_strike: 'iron',
  iron_bulwark: 'iron',
  shield_maiden: 'iron',
  iron_golem: 'iron',
  stone_sentinel: 'iron',
  clockwork_knight: 'iron',
  obsidian_titan: 'iron',
  // Holy
  village_healer: 'holy',
  holy_restoration: 'holy',
  sun_guardian: 'holy',
  radiant_cleric: 'holy',
  divine_blessing: 'holy',
  seraphina_dawn: 'holy',
  archangel_aurelia: 'holy',
  radiant_smite: 'holy',
  valiant_stance: 'holy',
  radiant_aegis_x: 'holy',
  solar_sanctuary: 'holy',
  sunfang_warden: 'holy',
  // Shadow
  dreadlord_malakor: 'shadow',
  soul_drain: 'shadow',
  murder_blade: 'shadow',
  dark_resurrection: 'shadow',
  moonlit_crypt: 'shadow',
  blood_ritual: 'shadow',
  abyssal_tideweaver: 'shadow',
  bloodflame_reaver: 'shadow',
  // Nature
  pack_leader: 'nature',
  giant_growth: 'nature',
  worldspine_behemoth: 'nature',
  toxic_spore_burst: 'nature',
  primal_totem: 'nature',
  wild_heart_infusion: 'nature',
  wildfire_behemoth: 'nature',
  // Gold
  the_coin: 'gold',
  war_banner: 'gold',
  war_hornblower: 'gold',
  battle_smith: 'gold',
  tavern_captain: 'gold',
  iron_colossus: 'gold',
  aegis_archmage: 'gold',
  // Divine & Temporal (v3)
  celestial_sanctuary_field: 'divine',
  seraph_lumina: 'divine',
  aegis_paladin_marshal: 'divine',
  chronos_observatory_field: 'temporal',
  aeon_chronomancer: 'temporal',
  timeless_dragon: 'temporal',
  chronos_rex: 'temporal',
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
