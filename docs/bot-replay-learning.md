# Offline replay preference training

The bot can use small, reviewed tuning weights; it does **not** learn from players while matches run. No profile ships or gets installed by this workflow. The live default has zero replay adjustment.

## Curate a dataset

1. Use only offline fixtures or explicitly consented replays stored privately. Do not collect live matches, publish raw replays, or include account IDs, labels, timestamps, chat, seeds, player names, or hidden opponent information.
2. Inspect supported decisions with the local `inspectReplayTurnOptions(state, difficulty)` hook or the offline curator adapter. Keep the perspective of the player whose move is being rated. Inspect only legal candidates with the relevant completed choices/targets. A curator compares the actual reviewed human move with each candidate action locally and sets `preferredIndex` to its array index. Skip the row if a preferred action is not represented, there are fewer than two candidates, or a forced lethal/safety override makes the decision ineligible. Keep each match together exactly once; do not duplicate a fixture, alternate branches from the same match, or labels across the split.
3. Persist only the numeric `features` object for each candidate, **not** its action object, state snapshot, card IDs, or instance IDs. Keep the existing candidate order for tie-breaking. Use a fixed order of matches before any evaluation and do not reorder based on results.

Minimal data shape:

```json
{
  "version": 1,
  "matches": [
    {
      "decisions": [
        {
          "candidates": [
            { "damage": 0.2, "board": 0.4, "manaReserve": 0, "safety": -0.3, "baselineScore": 5 },
            { "damage": 0, "board": 0, "manaReserve": 0.5, "safety": 0.4, "baselineScore": 4 }
          ],
          "preferredIndex": 1
        }
      ]
    }
  ]
}
```

The full dataset needs at least four matches (prefer substantially more). The strict importer rejects unknown fields at every level, rejects input features outside `[-1, 1]`, and never echoes dataset records in the result.

## Train and evaluate

```sh
node scripts/bot-replay-learning.mjs scripts/fixtures/bot-replay-synthetic.json
node scripts/bot-replay-learning.mjs /private/decisions.json /private/new-profile.json
```

The optional last argument writes a new profile only and does not overwrite files. The console result contains the profile and aggregate metrics only. The demo fixture is synthetic, intentionally directional, and is not evidence about human decisions or bot win rate.

Every fourth match is held out (never used to choose weights). A fixed bounded grid picks weights by average training match accuracy, favoring smaller weights on ties and retaining zero when the training result does not improve. Both training and holdout report ordinary planner versus adjusted top-choice agreement, counts and mean accuracy per match. Candidate score is `baselineScore + 4 * clamp(dot(weights, features), -1, 1)`. This reranks eligible decisions only; it cannot introduce an illegal move or replace an overridden instant win. The profile schema is `{ "version": 1, "weights": { "damage": 0, "board": 0, "manaReserve": 0, "safety": 0 } }`.

Treat held-out preference agreement as a limited signal, not proof of stronger play. Review support across deck archetypes and difficulty, then check match simulations, runtime budgets and regressions before explicitly opting into a vetted profile. Do not autoload output files or run training as part of deployment.

## Curate an offline snapshot file

Run `npm run bot:replay:curate -- local-selected-replays.json numeric-decisions.json` on a trusted local machine. The consented input schema is `{version:1,consented:true,matches:[{decisions:[{state,observed,difficulty}]}]}`. `state` is a local engine snapshot normalized so that the reviewed player's seat is `ai`; `observed` is the legal action that player chose. This must be produced locally from explicitly approved material. The game does not record or export live match state. Never publish the raw input. The adapter skips a position if the shortlist excludes the observed move or a forced tactical decision overrides any learned preference.

Run `npm run bot:replay:train -- numeric-decisions.json reviewed-profile.json` to produce a candidate offline. A local simulation can explicitly pass the reviewed profile as the third argument to `computeNextAiAction`; regular play does not pass one.

## Optional automatic local training

In the game's test build, **Settings → Let the bot learn from my matches** is off by default. Opting in samples at most six main-phase decisions per local match against a bot (not PvP or Card Practice). Only a completed win by damage is eligible. Snapshots are redacted in memory and discarded; after the game, the browser processes one decision per scheduled slice. Only matched candidate scores and preferred indexes are saved on the device. It never stores replay actions, account identifiers, hidden opposing cards, or either draw order. Turning off clears it, including queued samples. Nothing is sent to a server.

Keep the most recent 20 usable wins. A locally fitted profile is only used in later bot matches after at least 12 usable wins, at least three held-out matches and six held-out decisions, and a measured improvement of at least two held-out decisions and eight percentage points on match-mean agreement. It cannot change legal moves or immediate wins. This is a check against learning noise, not proof of better win rate. Human replays used for release-wide learning are still curated offline; one player's device-local weights are never deployed for everyone.
