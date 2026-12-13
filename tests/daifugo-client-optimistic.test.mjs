import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../game-source/published/kuro-game-mwq79r56--2eb37847-1b7e-43e4-ad98-901d5b830ac4/extra.js", import.meta.url), "utf8");

test("Daifugo online human cards render optimistically before server AI response", () => {
  assert.match(source, /applyDaifugoOptimisticPlay\(cards\)/);
  assert.match(source, /function applyDaifugoOptimisticPlay\(cards\)/);
  assert.match(source, /state\.lastPlay=\{player:0,cards:cards\.slice\(\),combo\}/);
  assert.match(source, /state\.current=1/);
  assert.match(source, /if\(!daifugoOnlineGameActive\|\|daifugoOnlineGamePollBusy\|\|daifugoOnlineActionBusy/);
});

test("Daifugo online polling does not race a human action", () => {
  assert.match(source, /daifugoOnlineGamePollBusy\|\|daifugoOnlineActionBusy/);
});
