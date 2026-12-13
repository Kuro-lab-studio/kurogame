import test from "node:test";
import assert from "node:assert/strict";
import { buildStudioProjectListPayload, writeKuroGameCodeToD1 } from "../kuro-studio-d1.js";
import fs from "node:fs";

const GAME_ID = "11111111-1111-4111-8111-111111111111";

test("writes code to the dedicated D1 and records a content version", async () => {
  const calls = [];
  const database = {
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async first() {
              calls.push({ kind: "upsert", sql, params });
              return { version: 2 };
            },
            async run() {
              calls.push({ kind: "version", sql, params });
              return { success: true };
            }
          };
        }
      };
    }
  };
  const row = {
    id: GAME_ID,
    html_content: "<main>Game</main>",
    shared_js_content: "globalThis.game = true;",
    extra_js_content: "",
    updated_at: "2026-11-30T00:00:00.000Z"
  };
  const result = await writeKuroGameCodeToD1(database, row, "test");

  assert.equal(result.gameId, GAME_ID);
  assert.equal(result.version, 2);
  assert.match(result.contentHash, /^[0-9a-f]{64}$/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].kind, "upsert");
  assert.match(calls[0].sql, /RETURNING version/);
  assert.equal(calls[0].params[0], GAME_ID);
  assert.equal(calls[0].params[1], row.html_content);
  assert.equal(calls[1].kind, "version");
  assert.equal(calls[1].params[1], 2);
  assert.equal(calls[1].params[4], "test");
});

test("rejects an invalid or empty game source before writing", async () => {
  const database = { prepare() { throw new Error("should not be called"); } };
  await assert.rejects(
    () => writeKuroGameCodeToD1(database, { id: GAME_ID, html_content: "   " }),
    /Invalid game source record/
  );
});

test("project list returns deleted IDs separately so stale browser caches cannot restore them", () => {
  const payload = buildStudioProjectListPayload([
    { id: "active-one", name: "Active", project_type: "blank", created_at: "2026-11-29T00:00:00Z", updated_at: "2026-11-30T00:00:00Z", deleted_at: null },
    { id: "deleted-one", name: "Deleted", project_type: "blank", created_at: "2026-11-28T00:00:00Z", updated_at: "2026-11-30T01:00:00Z", deleted_at: "2026-11-30T01:00:00Z" }
  ]);

  assert.deepEqual(payload.data.map(item => item.id), ["active-one"]);
  assert.deepEqual(payload.deletedIds, ["deleted-one"]);
  assert.equal(payload.source, "cloudflare-d1");
});

test("Studio deletion and load paths block tombstone resurrection", () => {
  const studio = fs.readFileSync(new URL("../kuro-studio-d1.js", import.meta.url), "utf8");
  const projects = fs.readFileSync(new URL("../game-studio/projects.html", import.meta.url), "utf8");
  const core = fs.readFileSync(new URL("../game-studio/code-core-v4.js", import.meta.url), "utf8");

  assert.match(studio, /if \(row\?\.deleted_at\) return json\(\{ error: "project_deleted" \}, 410\)/);
  assert.match(studio, /if \(existing\?\.deleted_at\) return json\(\{ error: "project_deleted" \}, 410\)/);
  assert.match(studio, /SET encrypted_payload='',deleted_at=\?,updated_at=\?/);
  assert.match(projects, /const deletedIds=new Set\(Array\.isArray\(first\.deletedIds\)\?first\.deletedIds:\[\]\)/);
  assert.match(core, /remoteError\?\.status===404&&remoteError\?\.code==="project_not_found"/);
  assert.match(core, /remoteError\?\.status===410\|\|remoteError\?\.code==="project_deleted"/);
});

test("published game manager reads its catalogue from the D1-backed Studio API", () => {
  const projects = fs.readFileSync(new URL("../game-studio/projects.html", import.meta.url), "utf8");
  assert.match(projects, /studioD1\("list",session,\{\}\)/);
  assert.doesNotMatch(projects, /projectDb\.from\("game_studio_games"\)\.select\("id,slug,title,description,category,icon,updated_at"\)/);
});
