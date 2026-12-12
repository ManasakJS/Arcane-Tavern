# Offline Hard bot tournament

Run `npm run bot:tournament -- --report trial-01.json` (the report must not
already exist). `--quick` verifies the harness on a subset but cannot recommend
a profile. `--seed 20261212` reproduces the default bracket and shuffled openings.
The report is local and contains no player information, replay data, or move
identifiers. No network, auto-deployment, or live-game settings are changed.

## How profiles are compared

- The reference is Hard on this checkout with no learned weights. Each candidate
  changes only the optional, bounded tactical scores for damage, board, reserving
  mana, and safety. They do not receive hidden cards or extra resources.
- The default deck partition is deterministic and keeps the two sets disjoint.
  With the current 59 presets, 39 are used for ranking four candidates and 20 for
  the held-out final. The final uses different fixed seeds.
- One pair keeps the decks, seed, and initial first seat fixed while swapping
  which policy controls each seat. Both policies therefore get the same odds of
  starting first or otherwise benefiting from a matchup.
- Rank profiles on the initial bracket, prioritizing no stalls and meeting the
  decision budget, then by match score. Run only the selected finalist against
  the unchanged reference on held-out matches. Do not pick another profile
  using the same final results.
- A recommendation needs a winning training bracket, no rejected/stalled games,
  at least 16 paired finals, score of at least 55%, at least four favorable paired
  results, a one-sided paired sign-test p-value of at most 0.10 (exploratory),
  and p95 decision time no more than the greater of 120% of reference or reference
  plus 5 ms. When evidence is insufficient, the output recommendation is null.
- Timing is from offline Node simulation on the same machine, not phone
  temperature or frame rate. Before promoting a recommended profile, run a
  separate gate against the deployed production bot and verify performance on
  representative phones. A tournament cannot write a live learned profile.

The separate replay learner ranks decisions by agreement with reviewed choices;
this harness instead checks whether a small policy adjustment actually wins.
