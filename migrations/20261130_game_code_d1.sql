-- Dedicated storage for KURO GAMES game source and encrypted Studio project backups.
-- GAME DATA D1 keeps the catalogue and player data only.
CREATE TABLE IF NOT EXISTS game_code (
  game_id TEXT PRIMARY KEY,
  html_content TEXT NOT NULL,
  shared_js_content TEXT NOT NULL DEFAULT '',
  extra_js_content TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  content_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS game_code_updated_at_idx
  ON game_code(updated_at DESC);

-- Version records are compact hashes and deployment metadata. Full source snapshots
-- remain in GitHub under game-source/published for restore and source history.
CREATE TABLE IF NOT EXISTS game_code_versions (
  game_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  source TEXT NOT NULL,
  PRIMARY KEY (game_id, version)
);
CREATE INDEX IF NOT EXISTS game_code_versions_game_recorded_idx
  ON game_code_versions(game_id, recorded_at DESC);

-- Draft Studio projects are source material too; keep encrypted payloads isolated here.
CREATE TABLE IF NOT EXISTS game_studio_projects (
  id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  project_type TEXT NOT NULL DEFAULT 'blank',
  encrypted_payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  PRIMARY KEY (owner_id, id)
);
CREATE INDEX IF NOT EXISTS game_studio_projects_owner_updated_idx
  ON game_studio_projects(owner_id, deleted_at, updated_at DESC);
