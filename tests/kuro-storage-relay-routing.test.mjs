import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("KuroGame Storage Relay supports trusted cross-origin browser requests", () => {
  const worker = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes('"https://kurolab.cc.cd"'));
  assert.ok(worker.includes('"https://admin.kurolab.cc.cd"'));
  assert.ok(worker.includes("const KURO_STORAGE_RELAY_ALLOWED_ORIGINS = new Set(["));
  assert.ok(worker.includes('if (request.method === "OPTIONS")'));
  assert.ok(worker.includes('"Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS"'));
  assert.ok(worker.includes('"Access-Control-Allow-Origin", origin'));
  assert.ok(worker.includes("withKuroStorageRelayCors(json(await proxy(payload"));
});

test("KuroGame room cosmetics lookup uses the dedicated KuroGame API host", () => {
  const worker = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes("https://api.kurogame.cc.cd/api/kuro-economy/public-cosmetics?userIds="));
  assert.equal(worker.includes("https://kurolab.cc.cd/api/kuro-economy/public-cosmetics?userIds="), false);
});
