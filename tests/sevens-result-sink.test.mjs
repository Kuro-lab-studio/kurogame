import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isPersistableSevensResultUserId,
  SEVENS_AI_PLAYER_ID
} from "../supabase/functions/kurogames-online/sevens-result-sink.mjs";

test("KURO AI is excluded from Supabase Auth-linked Seven result rows", () => {
  assert.equal(isPersistableSevensResultUserId(SEVENS_AI_PLAYER_ID), false);
});

test("real KURO accounts remain eligible for verified Seven result persistence", () => {
  assert.equal(
    isPersistableSevensResultUserId("6a8db580-72d0-4f6b-a310-0a889a7b63d2"),
    true
  );
});

test("empty or missing identifiers are not persisted", () => {
  assert.equal(isPersistableSevensResultUserId(""), false);
  assert.equal(isPersistableSevensResultUserId(null), false);
  assert.equal(isPersistableSevensResultUserId(undefined), false);
});
