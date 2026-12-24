import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const economy = fs.readFileSync(new URL("../kuro-economy-d1.js", import.meta.url), "utf8");

test("KURO COIN admin summary reads totals and history from authoritative D1", () => {
  const start = economy.indexOf('if (action === "get_coin_economy")');
  const end = economy.indexOf('if (action === "update_coin_reward")', start);
  assert.ok(start >= 0 && end > start, "coin economy read handler should exist");
  const handler = economy.slice(start, end);

  assert.match(handler, /FROM kuro_coin_balances/);
  assert.match(handler, /FROM kuro_coin_ledger/);
  assert.match(handler, /FROM kuro_coin_game_rewards/);
  assert.match(handler, /FROM game_studio_games/);
  assert.match(handler, /FROM profiles WHERE id IN/);
  assert.doesNotMatch(handler, /callKuroSupabasePointsWorker|worker_global_summary/,
    "a legacy Supabase summary must not block D1-authoritative admin reads");
  assert.match(handler, /total_balance/);
  assert.match(handler, /total_issued/);
  assert.match(handler, /total_spent/);
  assert.match(handler, /transaction_count/);
  assert.match(handler, /transactions: ledger\.map/);
});
