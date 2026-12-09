# GLOJO draw-spell implementation notes

These reusable engine effects and the hand-choice interface do not register new
cards. Register release-ready cards separately, after their illustrations and
all gameplay tests are ready. No deployment is implied.

| Color | Effects | Behavior |
| --- | --- | --- |
| Yellow | `DRAW_CARDS {count:2}` | Existing two-card draw. |
| Green | `DRAW_THEN_CHOOSE_HAND_CARD {count:3,destination:'BOTTOM'}` | Draw first; then choose any current card in your hand. It moves to the very bottom, not the graveyard. |
| Blue | `DRAW_THEN_CHOOSE_HAND_CARD {count:3,destination:'DISCARD'}` | Draw first; then choose any current card in your hand. A collectible card goes to the public graveyard with the ordinary color resource. Non-collectible generated cards dissipate, consistent with the existing non-collectible graveyard rules. |
| Red | `DRAW_CARDS_WITH_RED_EXPIRY {count:3,turns:3}` | Randomly mark one of the drawn cards that successfully entered hand. Only its owner sees the remaining global turns. If still unplayed in hand or deck at the deadline, exile it and gain exactly one red graveyard resource. |
| White | `DRAW_CARDS {count:2}` then `HEAL_HERO {amount:2}` | Existing draw and healing with the normal healing cap. |
| Black | `DRAW_CARDS {count:3}` then `SELF_DAMAGE {amount:2}` | Ordinary damage to the casting hero; armor may absorb it. |
| Gray | `SCHEDULE_DRAW_CARDS {count:4,turns:3}` | Draw on the third global turn transition, even if the other side is active then. Standard full-hand and fatigue rules apply. |

### Choice lifecycle and timing

Play the Green/Blue Sorcery once; its cast and draws resolve before a mandatory
choice opens. The hand picker uses native dialog focus handling. Only
`RESOLVE_DRAW_HAND_CHOICE` from the owning seat, clock ticks, and concession are
legal while the choice is pending. The server remaps the acting seat and rejects
non-hand instance IDs. Reconnect restores the pending choice from match state.
The timer does not reset just because a choice opens. Timeout chooses the first
remaining card deterministically and advances the timed-out turn; the bot chooses
using mana availability and duplicate count. A player with an empty hand after
resolution is not forced to choose a nonexistent card.

The following cross-effect rules are implementation decisions to avoid duplicates:
returning the Red-marked physical card to the bottom does not disarm its global
deadline; discarding it yields normal discard consequences and disarms the
Red deadline; playing it also permanently disarms it, even if it bounces back.
Apart from the expiry bonus, an expiring card has no normal discard or death
trigger. Overdraw cards that never entered hand cannot be marked.

The GREEN choice event does not announce a card name or actual instance ID;
only its destination and processing seat are public. Opponent hand/deck card
identities are redacted in the authoritative snapshots. Green's hidden-zone
move also rotates the opponent-facing hand/deck tracking aliases, so a
previously seen card cannot be associated with the bottom slot by ID. Subsequent
hidden draws use those aliases; the owner's actual instance IDs are unchanged.
