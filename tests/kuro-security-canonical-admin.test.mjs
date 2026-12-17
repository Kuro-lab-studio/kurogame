import test from "node:test";
import assert from "node:assert/strict";
import {
  handleKuroD1AdminCheck,
  handleKuroD1SecurityGate
} from "../kuro-security-d1.js";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORIGIN = "https://kurogame.cc.cd";

function tokenFor() {
  const encode = value => btoa(JSON.stringify(value))
    .replace(/=/g, "")
    .replace(/\\+/g, "-")
    .replace(/\\//g, "_");
  const now = Math.floor(Date.now() / 1000);
  return encode({ alg: "HS256", typ: "JWT" }) + "." + encode({
    sub: USER_ID,
    session_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    iat: now,
    auth_time: now,
    is_anonymous: false
  }) + ".test-signature";
}

function makeRequest(path, method = "GET") {
  return new Request("https://api.kurogame.cc.cd" + path, {
    method,
    headers: {
      Authorization: "Bearer " + tokenFor(),
      Origin: ORIGIN,
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0 Chrome/159.0.0.0",
      "Sec-CH-UA-Platform": '"Windows"',
      "Accept-Language": "ja-JP",
      "CF-Connecting-IP": "203.0.113.10",
      ...(method === "POST" ? { "Content-Type": "application/json" } : {})
    },
    ...(method === "POST" ? { body: JSON.stringify({ action: "check", tool: "admin" }) } : {})
  });
}

function fakeAdminDb() {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async all() {
              calls.push({ sql, values, method: "all" });
              return { results: [] };
            },
            async run() {
              calls.push({ sql, values, method: "run" });
              return { success: true, meta: { changes: 1 } };
            }
          };
        }
      };
    }
  };
}

async function withSupabase(role, status, run) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: USER_ID, is_anonymous: false }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.endsWith("/functions/v1/admin-console")) {
      return new Response(JSON.stringify(status >= 400
        ? { error: "このアカウントには管理者権限がありません。" }
        : { isAdmin: true, userId: USER_ID, role, source: "supabase" }), {
        status,
        headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("Unexpected fetch: " + url);
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("admin-check accepts a freshly granted Supabase role without requiring an ADMIN D1 mirror", async () => {
  await withSupabase("support", 200, async calls => {
    const response = await handleKuroD1AdminCheck(
      makeRequest("/api/kuro-d1/admin-check"),
      {}
    );
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.isAdmin, true);
    assert.equal(result.role, "support");
    assert.equal(result.source, "supabase");
    assert.equal(calls.length, 2);
    assert.equal(calls[1].url, "https://cprvpphlfpmiegjiutjn.supabase.co/functions/v1/admin-console");
    assert.equal(JSON.parse(calls[1].init.body).action, "check_admin_access");
  });
});

test("admin-check rejects a stale D1-only grant when Supabase has no admin role", async () => {
  await withSupabase("", 403, async () => {
    const staleD1 = fakeAdminDb();
    staleD1.prepare = sql => {
      staleD1.calls.push({ sql, method: "first" });
      return { bind: () => ({ first: async () => ({ user_id: USER_ID, role: "owner" }) }) };
    };
    const response = await handleKuroD1AdminCheck(
      makeRequest("/api/kuro-d1/admin-check"),
      { KURO_ADMIN_DB: staleD1 }
    );
    const result = await response.json();
    assert.equal(response.status, 403);
    assert.equal(result.isAdmin, false);
    assert.equal(result.source, "supabase");
    assert.equal(staleD1.calls.length, 0);
  });
});

test("Security Gate allows support role immediately from Supabase even when D1 has no role row", async () => {
  await withSupabase("support", 200, async calls => {
    const db = fakeAdminDb();
    const response = await handleKuroD1SecurityGate(
      makeRequest("/api/kuro-d1/security-gate", "POST"),
      { KURO_ADMIN_DB: db, IP_BAN_EDGE_KEY: "test-secret-key-for-canonical-admin-role-check" }
    );
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.allowed, true);
    assert.equal(result.decision, "allow");
    assert.ok(calls.some(call => call.url.endsWith("/functions/v1/admin-console")));
    assert.equal(db.calls.some(call => /FROM admin_users/i.test(call.sql)), false);
    assert.ok(db.calls.some(call => /INSERT INTO kuro_security_events/i.test(call.sql)));
  });
});

test("Security Gate rejects D1-only stale permissions when Supabase has revoked the role", async () => {
  await withSupabase("", 403, async () => {
    const db = fakeAdminDb();
    const response = await handleKuroD1SecurityGate(
      makeRequest("/api/kuro-d1/security-gate", "POST"),
      { KURO_ADMIN_DB: db, IP_BAN_EDGE_KEY: "test-secret-key-for-canonical-admin-role-check" }
    );
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.allowed, false);
    assert.equal(result.decision, "deny");
    assert.equal(db.calls.some(call => /FROM admin_users/i.test(call.sql)), false);
  });
});
