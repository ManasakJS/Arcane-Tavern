# Both owners choose which creatures to keep

| Card | Target | Rules |
| --- | --- | --- |
| GLO-CTL-BLK-02 | NONE | `{type:'BOTH_CHOOSE_SURVIVORS',limit:2,outcome:'DESTROY'}` |
| GLO-CLR-YEL-03 | NONE | `{type:'BOTH_CHOOSE_SURVIVORS',limit:3,outcome:'BOUNCE',opponentMustMaximize:true}` |

The Sorcery is paid once. Caster selects first, opponent second; the caster's
selected instance IDs are never included in projected state or broadcast as
an event. Neither board changes until both are locked. Black accepts up to
two from each owner and sends all unkept cards to the engine's normal
simultaneous death resolver, so all initial deaths occur before death
triggers. Yellow allows the caster up to three and requires the opponent
to keep as many as they can (up to three), per the draft note. All unkept
cards use normal bounce, including ordinary hand-full behavior and no death
trigger. Normal card/slot identity is public only once results are applied.

The match rejects bypass actions while the mandatory dialog is active; the
modal cannot close with Escape. Game clocks transfer to the deciding owner;
each handoff gets the normal turn guideline without resetting either match
clock, and expiration chooses the highest legal count in deterministic
board order. Real-time Burn stops during the pending decision so it cannot
alter the candidates between the two submissions. Concede or exhausted
match clock ends the match normally. Normal PvP projection, reconnection
and read-only waiting UI work throughout this process.

GLO-CLR-GRY-03 uses `{type:'BOTH_CHOOSE_SURVIVORS',limit:2,outcome:'PHASE',
casterMustMaximize:true,opponentMustMaximize:true}`, also with no card
target. Both sides must choose the maximum; unkept creatures phase out
together, returning at their individual owners' next start. Existing
phasing slot rules (including the no-loss full-board retry) apply; no ETB.
