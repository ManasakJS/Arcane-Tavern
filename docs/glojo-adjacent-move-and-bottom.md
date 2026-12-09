# GLOJO target and adjacent-slot choice

| Card | Target | Rules |
| --- | --- | --- |
| GLO-CTL-GRY-04 | Friendly minion | `{ type: 'MOVE_CREATURE_ADJACENT', armor: 1 }` |
| GLO-CLR-WHT-01 | Enemy minion | `creatureTargetFilter: { maxCurrentHp: 2, requiredAnyStatuses: ['burn', 'poison', 'laceration'] }`, `{ type: 'PUT_CREATURE_UNDER_DECK' }` |

The Gray Sorcery first highlights allied creatures with at least one eligible
neighbor, then highlights their empty adjacent slots on the same row. It uses the
existing slot picker and carries the chosen slot on the same PLAY_CARD action;
selection and cancellation do not spend mana. The authoritative reducer
revalidates both choices before doing anything. The original creature stays in
play and moves with its damage, tap, statuses, summoning sickness, buffs and
ability usage unchanged; no new creature, entry trigger, or death occurs.
The bot supplies a legal slot, and PvP remaps ownership but preserves slot
indices.

The White Sorcery removes the selected target without death, Final Trigger,
graveyard or target-side resource gain. A collectible is placed under its
owner's deck, retaining card/instance identity but no board-only state. A token
dissipates. The board action itself is public; the hidden deck and future
opponent draw identities use the existing hidden-zone rekeying. Ordinary mana
payment and spell graveyard processing still happen for the caster.

Three more Sorceries share the same movement effect with `armor: 0`:
YEL-03 targets a friendly creature; BLU-09 targets an enemy creature; GRY-07
targets an enemy creature with `creatureTargetFilter: { noArmor: true }`.
Hostile moves offer slots on the enemy row and only that row. All moves keep
the target on its original side.
