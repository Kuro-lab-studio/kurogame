# KURO AI Brain — rebuilt and server-connected (preview branch)

## Recovery

The former `kuro-ai-source.tar.gz` in the old pre-integration branch is corrupt, and the original archive was not supplied. This is a clean-room rebuild based on the current KURO GAMES rule handlers, not a byte-for-byte recovery.

## Brain modules

- `index.mjs`: snapshot adapters and rule-based heuristic decision engine for UNON, Seven, and Daifugo.
- `d1-runner.mjs`: server-callback-driven turn loop for Seven and Daifugo. It never trusts a player ID supplied by the browser; the calling Worker provides the already-authorized server-side AI identity.
- Stable system player ID: `00000000-0000-4000-8000-0000000000a1` (`KURO AI`).
- Difficulty levels: easy / normal / hard / expert.

This is a rule-based heuristic engine, not a trained ML model or an LLM.

## Preview connection added

### Seven and Daifugo (Cloudflare D1)

- Seven and Daifugo show a host-only AI panel inside the published game player. The panel reads the visible six-character room code and asks the parent player shell to check room status.
- The player shell authenticates the request and calls `/api/kuro-d1/online-room` with `ai_status` or `ai_join`. The Worker validates the user's Supabase session, current host membership, waiting phase, available seats, and server feature gate.
- The room-code lookup is scoped to the current game ID. The D1 join helper still rechecks room status and exact membership before adding the AI.
- The Worker creates/uses the stable AI profile, adds the AI as a D1 room member, and records the AI difficulty in room metadata. Seven Ready/Start and Daifugo Ready entries are written through the existing D1 room tables.
- On start/state/action requests, the Worker reads the AI's own private state through the existing game action handler, calls the brain, and submits the move through the same authoritative game action handler. No browser code submits an AI `userId` or bypasses the game validator.
- Sevens public leaderboard output filters the stable AI player ID so the bot is not listed among human players.

### UNON (Durable Object)

- The SDK shows an AI panel only to the authenticated room host while the one-human lobby is active. The signed-in host can also call `room.addAiOpponent({ difficulty })` directly.
- The DO creates the AI's P-256 public-key entry using its own server-side key pair. The AI runner reads only the AI participant's hand from the DO's authoritative private game state.
- Brain decisions are applied within the existing `UNON_RULES` reducer. The DO stores the authoritative update and continues using recipient-specific encrypted hand envelopes for connected human players.
- The AI does not receive a browser socket or an account access token.

### AI LAB simulation and strategy-version experiments

- AI LAB supports UNON using the same exported `UNON_RULES` create/apply/split functions as the production Durable Object, but runs headless and entirely server-side in a dedicated LAB state table.
- UNON LAB stores the deck and all agent hands only in `kuro_ai_lab_match_states`; it does not create a production Durable Object room, room member, matchmaking queue entry, ranking record, KC award, or XP award.
- Official and local UNON rules can be selected independently for experiments.
- The versioned strategy profiles are `baseline-v1`, `tempo-v2`, and `control-v2`. They alter candidate scoring while preserving each game's authoritative action validator.
- Every LAB agent records its strategy version, difficulty, and name in the match result. The leaderboard aggregates by agent name and strategy version to make head-to-head comparisons visible.
- Seat order rotates between consecutive matches. The UNON deck/deal seed is keyed by game, match index, and rule mode so experiments using the same match index can compare versions against a repeatable starting deal.
- Production AI continues to use the baseline strategy unless a trusted server-side caller explicitly supplies another version; the Lab UI does not mutate production AI settings.

### Automatic human-first matchmaking

- UNON, Daifugo, and Seven wait up to 30 seconds for human opponents before creating an AI room.
- If a human reservation wins at the timeout boundary, the client reconnects to that human room instead of replacing it with AI.
- The AI is added through the existing host-authorized D1 or Durable Object join path. AI moves remain server-side and use the same authoritative game reducers.
- If `KURO_AI_ENABLED` is OFF, the temporary empty room is closed and human matchmaking is re-queued. The feature does not silently enable the production AI gate.
- Seven's game runtime refreshes the room roster after the AI join so the bot's Ready/Start vote is visible to the normal lobby flow.

## KURO Admin integration

- The KURO Admin Operations navigation includes a dedicated KURO AI Brain page.
- It reads the D1 Worker gate, the separate UNON Durable Objects Worker gate, and current D1 rooms containing the stable AI participant ID.
- The Admin status endpoint re-checks the caller against the Cloudflare D1 admin role and is read-only. It does not alter Worker environment variables, production switches, match results, or Aiven. The page documents the 30-second human-first automatic AI fallback and its environment gate.
- Aiven persistence and completed-match statistics are explicitly shown as not connected until a server-side PostgreSQL integration is implemented.

## Feature gate — OFF by default

Both paths require the server environment flag `KURO_AI_ENABLED=true`. This flag is not set in the production Worker configs. If it is absent, D1 `ai_join` returns `ai_disabled`, UNON refuses `unon-ai-join`, and the AI turn loops do not execute.

Aiven's `kuro-ai-main.is_enabled` and `engine_enabled` settings remain false. No production AI account, production room member, matchmaking queue entry, game session, or AI match result has been created.

## Not implemented yet

- Aiven PostgreSQL session/result/statistics persistence. Aiven remains the future registry/analytics store; no Worker Postgres connector/secret is configured by this change.
- Cross-account end-to-end human-vs-AI tests against a live room, including result/ranking verification.
- AI win/loss leaderboard policy and rating/reward policy. The Sevens human leaderboard excludes the bot; other ranking/result pipelines have not been changed.

## Security and production boundary

- The existing Supabase Auth identity provider is unchanged.
- The AI stable player ID is only used by server code after a signed-in host passes the current room/host checks.
- Existing server-side game reducers remain authoritative.
- UNON's private state remains inside its Durable Object; no all-player hands are sent to the browser.
- No production player room, matchmaking queue, AI match result, or Aiven setting has been changed by the feature implementation. The published Seven source update is kept separate from live queue/game state.

## Validation

- `node --check` for the brain, D1 runner, main Worker, online-room Worker, game SDK, launcher, and relevant game reducers.
- AI rules/runner plus UNON DO tests: 55 passed, 0 failed on the prior engine-only head; the lobby integration test suite additionally checks UNON host gating, D1 room-code authorization, and the disabled-feature guard.
- Existing online Worker validation: 5 passed, 0 failed.
- Existing D1 authentication validation: 13 passed, 0 failed.

Run locally:

```sh
node --test tests/kuro-ai-rebuilt.test.mjs tests/online-room-worker.test.mjs tests/kuro-ai-ui-integration.test.mjs
```

