# KURO GAMES Game Code D1

## Database roles

- `kuro-game-code` / `KURO_GAME_CODE_DB`: current published HTML/JS source, compact version/hash history, and encrypted Studio draft-project backups.
- `kuro-game-data` / `KURO_GAME_DATA_DB`: game catalogue metadata, rankings, cloud saves, verification sessions, and player statistics.
- `kuro-game-online` / `KURO_GAME_ONLINE_DB`: rooms, matchmaking, presence, private game state, and online communication.
- `kuro-store-data`: the Store's game catalogue mirror contains metadata only; source columns are deliberately empty.

## Source lifecycle

1. Game Studio authenticates the owner and writes source to `KURO_GAME_CODE_DB.game_code`.
2. A SHA-256 fingerprint is stored with a monotonically increasing version. `game_code_versions` keeps the version, hash, timestamp, and write source.
3. Game catalogue metadata is written to GAME DATA D1 without HTML/JS payloads.
4. The published-game Worker endpoint prefers the GitHub snapshot and falls back to the dedicated code D1, then the legacy GAME DATA columns during rollback.
5. The scheduled GitHub sync reads catalogue metadata from GAME DATA and source code / encrypted draft projects from GAME CODE.

GitHub source snapshots under `game-source/published` remain the full restore history. The D1 version table intentionally stores only hashes and audit metadata rather than duplicating every full source version.

## Migration status

The initial migration copied and exactly compared all 12 published game source records and all 4 encrypted Studio project records. The GitHub backup workflow then completed successfully: 12 published source snapshots and 3 active encrypted Studio project backups were synchronized (one already-deleted draft was pruned).

After verification, the duplicate HTML/JavaScript payloads were blanked in GAME DATA D1 and its 4 legacy Studio project rows were removed. GAME DATA retains catalogue/ranking/save data; the new GAME CODE D1 retains all current source and encrypted project records. The Worker now reads GitHub first and GAME CODE D1 second, with no dependency on legacy source columns.
