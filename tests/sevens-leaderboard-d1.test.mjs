import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readKuroD1SevensLeaderboard } from "../kuro-sevens-leaderboard-d1.js";

const GAME_ID = "4ccccb72-d5db-4098-a7d4-1c28a0755e7b";

function fakeDb(rows) {
  let captured = null;
  return {
    get captured() { return captured; },
    prepare(sql) {
      return {
        bind(...values) {
          captured = { sql, values };
          return {
            async all() { return { results: rows }; }
          };
        }
      };
    }
  };
}

test("Seven online leaderboard keeps the legacy wins filter and stable order", async () => {
  const db = fakeDb([
    {
      user_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      score: 5,
      created_at: "2026-11-29T05:59:16.182456+00:00",
      kuro_id: "K000001",
      username: "表示名A",
      avatar_url: null
    },
    {
      user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      score: 1,
      created_at: "2026-11-26T05:12:22.743668+00:00",
      kuro_id: null,
      username: "表示名B",
      avatar_url: "https://example.invalid/avatar.png"
    }
  ]);

  const result = await readKuroD1SevensLeaderboard(db, GAME_ID, 100);
  assert.equal(result.source, "cloudflare-d1");
  assert.equal(result.mode, "online");
  assert.equal(result.metric, "wins");
  assert.deepEqual(result.scores.map(row => [row.rank, row.userId, row.score]), [
    [1, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", 5],
    [2, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", 1]
  ]);
  assert.equal(result.scores[0].user.display_name, "表示名A");
  assert.equal(result.scores[1].user.display_name, "表示名B");
  assert.match(db.captured.sql, /s\.mode = 'online'/);
  assert.match(db.captured.sql, /s\.metric = 'wins'/);
  assert.match(db.captured.sql, /s\.wins > 0/);
  assert.match(db.captured.sql, /ORDER BY s\.wins DESC, s\.updated_at ASC/);
  assert.deepEqual(db.captured.values, [GAME_ID, 100]);
});

test("Seven online leaderboard bounds the requested limit to 1-100", async () => {
  const db = fakeDb([]);
  const result = await readKuroD1SevensLeaderboard(db, GAME_ID, 1000);
  assert.deepEqual(result.scores, []);
  assert.equal(db.captured.values[1], 100);
});

test("invalid game IDs and missing D1 bindings are rejected", async () => {
  await assert.rejects(
    () => readKuroD1SevensLeaderboard(fakeDb([]), "not-a-uuid"),
    /Invalid Seven game ID/
  );
  await assert.rejects(
    () => readKuroD1SevensLeaderboard(null, GAME_ID),
    /GAME DATA D1 is unavailable/
  );
});

test("Worker and Edge Function route the Seven leaderboard through D1 first", () => {
  const worker = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  const edge = fs.readFileSync(new URL("../supabase/functions/kurogames-online/index.ts", import.meta.url), "utf8");
  assert.match(worker, /readKuroD1SevensLeaderboard\(database, gameId, limit\)/);
  const start = edge.indexOf('if (action === "sevens_leaderboard")');
  const end = edge.indexOf('if (action === "daifugo_ready_set"', start);
  assert.ok(start >= 0 && end > start);
  const route = edge.slice(start, end);
  assert.match(route, /\/api\/kuro-d1\/leaderboard/);
  assert.match(route, /source: "cloudflare-d1"/);
  assert.doesNotMatch(route, /admin\.from\("kuro_game_user_stats"\)/);
});
