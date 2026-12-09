# Dark RPG audio

The assets in `public/audio/arcane-ui` and `public/audio/arcane-attacks` are edited mixes of two external CC0 packs. The source samples were trimmed, pitch-shifted, filtered, mixed, faded and converted to mono MP3. No assets from a commercial game are used.

- **RD:** rubberduck, [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- **AD:** artisticdude, [RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| In-game cue | RD source (.ogg) | AD source (.wav) |
| --- | --- | --- |
| UI hover | wood_02 | |
| UI click | lock_02, item_wood_02 | |
| Draw | book_02 | inventory/cloth |
| Play creature | item_stone_01, book_01 | |
| Heal | spell_02, item_gem_01 | |
| Mana | item_gem_01, item_gem_04 | |
| Turn | wood_03 | inventory/metal-ringing |
| Invalid | lock_03, wood_03 | |
| Victory | item_gem_01, spell_02 | inventory/metal-ringing |
| Defeat | item_stone_01 | inventory/metal-ringing, NPC/shade/shade2 |
| Yellow strike | blade_02, metal_02 | |
| White strike | spell_02 | inventory/metal-ringing |
| Blue strike | item_gem_04 | inventory/bubble2, inventory/bottle |
| Black strike | creature_roar_02 | NPC/shade/shade4 |
| Red strike | spell_fire_02, spell_fire_07 | |
| Green strike | wood_04, wood_03 | battle/swing2 |
| Gray strike | lock_02, metal_03 | |
| Colorless strike | stones_01, item_stone_01 | |
| Multicolor strike | spell_01, spell_02, item_gem_04 | |

Playback uses existing game-event timing, volume sliders, and mute settings. All SFX (both MP3 samples and layered Dark-Fantasy procedural cues) route through the `MasterAudioBus` (`src/audio/audioBus.ts`) with warm hall reverb, soft dynamic limiting, micro-pitch variation, and automatic BGM ducking on dramatic cues.

## Adaptive Dark-Fantasy BGM

`src/audio/bgm.ts` drives adaptive background music across 5 moods:
- `lobby` — Tavern Hearth (D Dorian, ~78 BPM)
- `battle_day` — Noble Arcane Duel (~108 BPM)
- `battle_night` — Shadow Sanctum (D Phrygian, ~94 BPM)
- `battle_tension` — Endgame Climax (when either Hero is `<= 10 HP` or afflicted with `Burn`, ~124 BPM)
- `silence` — Game Over fade-out

If custom tracks are later added at `public/audio/bgm/<mood>.mp3` (with an `audio/*` MIME type), `AdaptiveBgmEngine` automatically decodes and crossfades to them instead of the procedural composer. Combat rules and the PvP protocol are unchanged.
