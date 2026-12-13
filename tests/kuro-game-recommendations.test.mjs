import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const recommendations = fs.readFileSync(
  new URL("../games/recommendations.js", import.meta.url),
  "utf8"
);
const playPage = fs.readFileSync(
  new URL("../games/play/index.html", import.meta.url),
  "utf8"
);

test("game recommendations use the Cloudflare D1 published catalogue", () => {
  assert.match(recommendations, /fetch\(["']\/api\/kuro-d1\/published-games\?limit=60["']/);
  assert.match(recommendations, /cache:\s*["']no-store["']/);
  assert.match(recommendations, /payload\?\.source!==["']cloudflare-d1["']/);
  assert.doesNotMatch(recommendations, /\.from\(["']game_studio_games["']\)/);
  assert.doesNotMatch(recommendations, /signInAnonymously/);
});

test("play page loads the cache-busted D1 recommendation script", () => {
  assert.match(playPage, /recommendations\.js\?v=20261130-cloudflare-d1-catalog1/);
});
