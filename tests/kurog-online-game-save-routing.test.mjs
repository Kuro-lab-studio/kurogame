import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const sdkSource = fs.readFileSync(new URL("../game-studio/kurog-online.js", import.meta.url), "utf8");
const start = sdkSource.indexOf("const D1_GAME_SAVE_ACTIONS = new Map([");
const end = sdkSource.indexOf("async function invoke(action, params)", start);
assert.ok(start >= 0 && end > start, "SDK D1 game save routing helper must exist");

const sandbox = { fetch: async () => { throw new Error("Unexpected default fetch"); } };
vm.createContext(sandbox);
vm.runInContext(
  sdkSource.slice(start, end) + "\nthis.__routing = { D1_GAME_SAVE_ACTIONS, tryInvokeD1GameSaveAction };",
  sandbox
);
const { D1_GAME_SAVE_ACTIONS, tryInvokeD1GameSaveAction } = sandbox.__routing;

const GAME_ID = "11111111-1111-4111-8111-111111111111";
const ACCESS_TOKEN = "header.payload.signature";

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return JSON.stringify(data); }
  };
}

test("cloud save actions map to the authenticated D1 game-save API", () => {
  assert.equal(D1_GAME_SAVE_ACTIONS.get("save_get"), "get");
  assert.equal(D1_GAME_SAVE_ACTIONS.get("save_set"), "set");
  assert.equal(D1_GAME_SAVE_ACTIONS.get("save_delete"), "delete");
  assert.equal(D1_GAME_SAVE_ACTIONS.get("save_list"), "list");
  assert.equal(D1_GAME_SAVE_ACTIONS.has("ranking_get"), false);
});

test("cloud save request uses D1 and preserves the owner-independent payload", async () => {
  let called = null;
  const result = await tryInvokeD1GameSaveAction(
    "save_set",
    { key: "progress", value: { stage: 3 } },
    GAME_ID,
    ACCESS_TOKEN,
    async (url, options) => {
      called = { url, options };
      return response({ ok: true, updatedAt: "2026-11-29T00:00:00.000Z", source: "cloudflare-d1" });
    }
  );
  assert.equal(result.handled, true);
  assert.equal(result.data.source, "cloudflare-d1");
  assert.equal(called.url, "/api/kuro-d1/game-save");
  assert.equal(called.options.method, "POST");
  assert.equal(called.options.credentials, "same-origin");
  assert.equal(called.options.cache, "no-store");
  assert.equal(called.options.headers.Authorization, "Bearer " + ACCESS_TOKEN);
  assert.deepEqual(JSON.parse(called.options.body), {
    action: "set",
    gameId: GAME_ID,
    key: "progress",
    value: { stage: 3 }
  });
});

test("cloud save D1 rejection does not silently fall back to Supabase", async () => {
  await assert.rejects(
    () => tryInvokeD1GameSaveAction(
      "save_set", { key: "progress", value: 10 }, GAME_ID, ACCESS_TOKEN,
      async () => response({ error: "cloud_save_disabled" }, 403)
    ),
    /クラウドセーブがOFF/
  );
});

test("non-save actions are not sent to the D1 game-save API", async () => {
  let calls = 0;
  const result = await tryInvokeD1GameSaveAction(
    "ranking_get", {}, GAME_ID, ACCESS_TOKEN,
    async () => { calls++; return response({}); }
  );
  assert.equal(result.handled, false);
  assert.equal(calls, 0);
});


test("published game responses refresh the shared online SDK cache reference", async () => {
  const worker = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  assert.match(worker, /function applyKuroOnlineSdkVersion\(html\)/);
  assert.match(worker, /html_content: applyKuroOnlineSdkVersion\(code\.html_content\)/);
  assert.match(worker, /kurog-online\.js\?v=\d{8}(?:-[a-z0-9-]+)?/);
});

test("Studio writes are routed to the D1 API and scoped to the authenticated owner", async () => {
  const worker = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  const studio = fs.readFileSync(new URL("../kuro-studio-d1.js", import.meta.url), "utf8");
  assert.match(worker, /url\.pathname === "\/api\/kuro-d1\/studio"/);
  assert.match(studio, /SELECT \* FROM game_studio_games WHERE id=\? AND owner_id=\? LIMIT 1/);
  assert.match(studio, /SELECT id,slug,title,description,category,icon,status,updated_at FROM game_studio_games WHERE owner_id=\?/);
  assert.match(studio, /source: "cloudflare-d1"/);
});
