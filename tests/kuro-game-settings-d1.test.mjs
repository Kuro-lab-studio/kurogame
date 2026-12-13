import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { handleKuroD1GameSettings } from "../kuro-studio-d1.js";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const settingsSource = read("../kuro-studio-d1.js");
const workerSource = read("../worker.js");
const edgeSource = read("../supabase/functions/kurogames-online/index.ts");
const onlineUiSource = read("../game-studio/online.html");
const studioCoreSource = read("../game-studio/code-core-v4.js");
const rankingPageSource = read("../games/ranking/index.html");
const syncSource = read("../kuro-data-sync.js");

const start = settingsSource.indexOf("const KURO_GAME_SETTINGS_DEFAULTS");
const end = settingsSource.indexOf("async function readKuroD1GameSettings", start);
assert.ok(start >= 0 && end > start, "D1 settings pure helpers must exist");
const helperSource = settingsSource.slice(start, end)
  .replaceAll("export function ", "function ")
  .replaceAll("export async function ", "async function ");
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(
  helperSource + "\nthis.__helpers = { normalizeKuroGameSettingsFeatures, sanitizeKuroRankingShowcaseConfig, readKuroD1LeaderboardModes };",
  sandbox
);
const {
  normalizeKuroGameSettingsFeatures,
  sanitizeKuroRankingShowcaseConfig,
  readKuroD1LeaderboardModes
} = sandbox.__helpers;

test("feature defaults are filled without losing existing and custom flags", () => {
  const result = normalizeKuroGameSettingsFeatures('{"cloudSave":true,"customFlag":"kept"}');
  assert.equal(result.ranking, false);
  assert.equal(result.cloudSave, true);
  assert.equal(result.multiplayer, false);
  assert.equal(result.rankingShowcase, false);
  assert.equal(result.customFlag, "kept");
});

test("ranking showcase config is normalized and unsafe mode names are dropped", () => {
  const result = sanitizeKuroRankingShowcaseConfig({
    modes: {
      normal: { enabled: false, label: "通常版", scoreSuffix: "pt", order: 2.9 },
      "bad mode": { enabled: true, label: "invalid" },
      online: { enabled: true, label: "x".repeat(90), scoreSuffix: "p".repeat(20), order: -5 }
    }
  });
  assert.equal(result.modes.normal.enabled, false);
  assert.equal(result.modes.normal.order, 2);
  assert.equal(result.modes.normal.label, "通常版");
  assert.equal(result.modes["bad mode"], undefined);
  assert.equal(result.modes.online.label.length, 64);
  assert.equal(result.modes.online.scoreSuffix.length, 10);
  assert.equal(result.modes.online.order, 0);
});

test("D1 win-count games expose their established server-defined modes", async () => {
  const unusedDb = { prepare() { throw new Error("known game modes must not query score tables"); } };
  const result = await readKuroD1LeaderboardModes(
    unusedDb,
    "2eb37847-1b7e-43e4-ad98-901d5b830ac4",
    { rankingShowcaseConfig: { modes: { "wins-online": { enabled: true } } } }
  );
  assert.deepEqual(Array.from(result.modes), ["wins-bot", "wins-online"]);
  assert.equal(result.modeMetrics["wins-online"], "wins");
  assert.equal(result.source, "cloudflare-d1");
});

test("other ranking modes are discovered from D1 and internal modes are excluded", async () => {
  const calls = [];
  const db = {
    prepare(sql) {
      return {
        bind(gameId) {
          assert.equal(gameId, "11111111-1111-4111-8111-111111111111");
          return {
            async all() {
              calls.push(sql);
              if (sql.includes("kuro_game_user_stats")) {
                return { results: [
                  { mode: "easy", metric: "score", metadata: '{"internalRankingMode":false}' },
                  { mode: "hidden", metric: "wins", metadata: '{"internalRankingMode":true}' }
                ] };
              }
              return { results: [{ mode: "easy" }, { mode: "normal" }] };
            }
          };
        }
      };
    }
  };
  const result = await readKuroD1LeaderboardModes(db, "11111111-1111-4111-8111-111111111111", {});
  assert.deepEqual(Array.from(result.modes), ["easy", "normal"]);
  assert.equal(result.modeMetrics.easy, "score");
  assert.equal(result.modeMetrics.normal, undefined);
  assert.equal(calls.length, 2);
});

test("Studio and ranking settings writes use the authenticated Cloudflare D1 endpoint", () => {
  assert.match(workerSource, /url\.pathname === "\/api\/kuro-d1\/game-settings"/);
  assert.match(settingsSource, /authorizeStudio\(request, env\)/);
  assert.match(settingsSource, /KURO_GAME_ONLINE_DB/);
  assert.match(settingsSource, /ranking_showcase_config_update/);
  assert.match(settingsSource, /settings_update/);
  assert.match(onlineUiSource, /settingsD1\("settings_update"/);
  assert.match(studioCoreSource, /callGameSettingsD1\("ranking_showcase_config_update"/);
  assert.doesNotMatch(onlineUiSource, /functions\.invoke\("kurogames-online"/);
  assert.doesNotMatch(studioCoreSource, /functions\.invoke\("kurogames-online"/);
});

test("public D1 game settings expose ranking modes and showcase config without admin writes", async () => {
  const gameId = "11111111-1111-4111-8111-111111111111";
  const gameDb = {
    prepare(sql) {
      return {
        bind(...values) {
          assert.equal(values[0], gameId);
          return {
            async first() {
              if (sql.includes("FROM game_studio_games")) {
                return { id: gameId, owner_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", title: "Test", slug: "test", status: "published" };
              }
              return null;
            },
            async all() {
              if (sql.includes("FROM kuro_game_user_stats")) {
                return { results: [{ mode: "easy", metric: "score", metadata: "{}" }] };
              }
              if (sql.includes("FROM game_scores")) return { results: [{ mode: "normal" }] };
              return { results: [] };
            }
          };
        }
      };
    }
  };
  const onlineDb = {
    prepare(sql) {
      return {
        bind() {
          return {
            async first() {
              return {
                features: JSON.stringify({
                  ranking: true,
                  rankingShowcaseConfig: { modes: { easy: { label: "初級", enabled: true, order: 0 } } }
                }),
                updated_at: "2026-12-04T00:00:00.000Z"
              };
            }
          };
        }
      };
    }
  };
  const response = await handleKuroD1GameSettings(
    new Request("https://kurolab.cc.cd/api/kuro-d1/game-settings?gameId=" + gameId, { method: "GET" }),
    { KURO_GAME_DATA_DB: gameDb, KURO_GAME_ONLINE_DB: onlineDb }
  );
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.features.ranking, true);
  assert.deepEqual(Array.from(payload.modes), ["easy", "normal"]);
  assert.equal(payload.modeMetrics.easy, "score");
  assert.equal(payload.showcaseConfig.modes.easy.label, "初級");
  assert.deepEqual(Array.from(payload.levels), []);
  assert.deepEqual(Array.from(payload.cpuDifficulties), []);
});

test("legacy gameplay feature checks load settings from Cloudflare D1, not Postgres", () => {
  assert.match(edgeSource, /api\/kuro-d1\/game-settings/);
  assert.doesNotMatch(edgeSource, /admin\.from\(["']game_online_settings["']\)/);
  const authorityStart = syncSource.indexOf("const D1_ALWAYS_AUTHORITATIVE_TABLES = new Set([");
  const authorityEnd = syncSource.indexOf("]);", authorityStart);
  assert.ok(authorityStart >= 0 && authorityEnd > authorityStart);
  assert.match(syncSource.slice(authorityStart, authorityEnd), /"game_online_settings"/);
  assert.match(workerSource, /onlineDb\.prepare\(\s*"SELECT features FROM game_online_settings/);
});

test("public game ranking page loads its catalogue, settings, and scores from Cloudflare D1", () => {
  assert.match(rankingPageSource, /\/api\/kuro-d1\/published-games\?limit=60/);
  assert.match(rankingPageSource, /\/api\/kuro-d1\/game-settings/);
  assert.match(rankingPageSource, /\/api\/kuro-d1\/leaderboard/);
  assert.doesNotMatch(rankingPageSource, /\.from\(["']game_studio_games["']\)/);
  const catalogStart = rankingPageSource.indexOf(" async function loadCatalog(){");
  const catalogEnd = rankingPageSource.indexOf(" async function fetchRanking(game,modeInfo){", catalogStart);
  assert.ok(catalogStart >= 0 && catalogEnd > catalogStart);
  const catalogSource = rankingPageSource.slice(catalogStart, catalogEnd);
  assert.equal(catalogSource.includes('functions.invoke("kurogames-online"'), false);
});
