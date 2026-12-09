# Gray owner-turn phasing

Candidate card mapping (the catalogue is not changed here):

| Card | Type | targetRequirement | effect |
| --- | --- | --- | --- |
| GLO-CTL-GRY-01 | SORCERY | ENEMY_MINION | PHASE_TARGET_UNTIL_OWNER_TURN |
| GLO-CTL-GRY-08 | INSTANT | FRIENDLY_MINION | PHASE_TARGET_UNTIL_OWNER_TURN |

The target leaves the board and combat, without dying, converting to a
resource, entering hand or activating ETB. A removed blocker still counts as
having already blocked; normal combat rules including trample still apply.
The same instance, including any token, comes back at the start of its owner's
next turn. Damage, permanent buffs and armor remain; ordinary short-duration
end-of-turn bonuses still expire. The return applies normal readiness and
start-of-turn status processing.

**Provisional full-board rule** (the -01 draft calls for testing this edge):
prefer the original slot; otherwise the nearest vacant slot (then the lower
number). If none is vacant, retain the exact piece outside play and retry
every owner's start. The hand is never a fallback, so a board plus hand both
at capacity cannot destroy the piece. Returning entries are resolved in
the order they phased out. This is deliberately separate from existing
PHASE_OUT_RETURN, whose established return-to-hand behavior is unchanged.

GLO-CTL-GRY-13 instead uses ENEMY_MINION with
`creatureTargetFilter: { minAttack: 4 }` and
`{ type: 'PHASE_TARGET_UNTIL_OWNER_TURN', returnAt: 'END' }`.
It stays out during the owner's entire next turn and returns after their
end-of-turn processing, before the new active player's start. The provisional
full-board retry is at later owner **ends** for this effect (not starts); no
loss, cost, ETB or hand fallback.
