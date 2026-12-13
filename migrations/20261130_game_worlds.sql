-- User-created 3D worlds and isolated per-world terrain snapshots.
CREATE TABLE IF NOT EXISTS game_worlds (
  id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  owner_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL DEFAULT '',
  seed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_game_worlds_game_created
  ON game_worlds(game_id, created_at DESC);

CREATE TABLE IF NOT EXISTS game_world_saved_blocks (
  game_id TEXT NOT NULL,
  world_id TEXT NOT NULL,
  block_key INTEGER NOT NULL,
  block_value INTEGER NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (game_id, world_id, block_key)
);

CREATE INDEX IF NOT EXISTS idx_game_world_saved_blocks_world_key
  ON game_world_saved_blocks(game_id, world_id, block_key);
