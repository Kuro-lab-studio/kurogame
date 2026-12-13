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

CREATE INDEX IF NOT EXISTS idx_game_studio_projects_owner_updated
  ON game_studio_projects(owner_id, updated_at DESC);
