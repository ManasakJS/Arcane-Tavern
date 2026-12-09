# GLOJO release notes

This release adds 190 collectible cards: 67 original concepts, 105 control cards (15 in each color) and 18 creature-clear spells (3 per color except Red). It also includes nine generated support cards/tokens and vanilla echoes (not available in Deck Builder). Maximum identical copies in a 30-card deck remain Common 4 / Rare 3 / Epic 2 / Legendary 1. Existing decks are not mutated.

Sources in `src/glojo/source-cards.json` and `clear-cards.json`; playable definitions are in `src/data/glojo-cards.json`. Color, rarity, cost and art coverage are checked, and every expansion card runs through the same authoritative reducer as PvP.

## Defaults where the design draft did not specify mechanics

- Printed costs use one matching colored pip plus the remaining generic cost, when no split was supplied. Unspecified spells are Sorcery except effects that explicitly depend on combat declarations.
- Knight Squire uses the primary transcribed −1 ATK / −0 HP wear. “ไม่เหนื่อย” prevents Tap, not Sleep. A Tap activation cost cannot be paid by a Tap-immune creature.
- Phased creatures retry their return at the next matching owner-turn boundary if their entire board is full. Time Hold retains the target’s personal day/night bonus and skips transition Sleep until its next turn; it does not alter the global cycle.
- Guardian automatically redirects at most 2 incoming hero attack damage once per combat per Guardian. Green global +3 ATK affects both rows until end of turn.
- Boar Meat is a generated 1-mana Green Sorcery. Each Hydra 6/6 produces two 3/3s; each 3/3 produces one 1/1. Only the original Hydra has Pierce and on-hit wounds.
- Beast reinforcement marks the friendly creatures in play at its ETB and uses one shared two-summon limit per turn per casting creature. Echo copies only printed identity and stats, and needs a free slot at the next time transition.
- Coordinated Clash takes one enemy and 1–3 ready allies. They hit simultaneously, the enemy responds to each, and the spell does not spend normal attack declarations. Creature revival from the graveyard has been removed. Cycle of Nature summons two Beast tokens and heals the caster; Graveyard Prohibition blocks the marked creature’s resource gain while leaving the card in the graveyard.
- Board-only cards and generated support tokens are not added to decks automatically.
