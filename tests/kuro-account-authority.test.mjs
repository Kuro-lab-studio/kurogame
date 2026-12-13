import test from "node:test";
import assert from "node:assert/strict";
import { readOwnAccountSuspension, readSupabaseProfile } from "../kuro-account-authority.js";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function tokenFor(userId = USER_ID) {
  const encode = value => btoa(JSON.stringify(value)).replace(/=/g, "").replaceAll("+", "-").replaceAll("/", "_");
  return encode({ alg: "HS256", typ: "JWT" }) + "." +
    encode({ sub: userId, session_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }) + ".test-signature";
}

async function withFetch(mock, run) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({ url: String(input), init });
    return mock(String(input), init);
  };
  try { await run(calls); } finally { globalThis.fetch = original; }
}

test("own suspension lookup queries Supabase with the caller token and RLS-scoped user ID", async () => {
  await withFetch(async (url, init) => {
    assert.match(url, /^https:\/\/cprvpphlfpmiegjiutjn\.supabase\.co\/rest\/v1\/account_suspensions\?/);
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("user_id"), "eq." + USER_ID);
    assert.equal(parsed.searchParams.get("revoked_at"), "is.null");
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer " + tokenFor());
    return new Response(JSON.stringify([{ id: "active" }]), { status: 200 });
  }, async calls => {
    const row = await readOwnAccountSuspension(tokenFor(), USER_ID);
    assert.equal(row.id, "active");
    assert.equal(calls.length, 1);
  });
});

test("suspension lookup fails closed when the canonical source is unavailable", async () => {
  await withFetch(async () => new Response("{}", { status: 500 }), async () => {
    await assert.rejects(readOwnAccountSuspension(tokenFor(), USER_ID),
      error => error.status === 503 && error.code === "SUSPENSION_CHECK_UNAVAILABLE");
  });
});

test("suspension lookup rejects an authenticated subject mismatch before fetching", async () => {
  await withFetch(async () => { throw new Error("fetch should not run"); }, async calls => {
    await assert.rejects(readOwnAccountSuspension(tokenFor(OTHER_ID), USER_ID),
      error => error.status === 401 && error.code === "AUTH_INVALID");
    assert.equal(calls.length, 0);
  });
});

test("profile lookup reads canonical public.profiles", async () => {
  await withFetch(async url => {
    assert.match(url, /\/rest\/v1\/profiles\?/);
    assert.equal(new URL(url).searchParams.get("id"), "eq." + USER_ID);
    return new Response(JSON.stringify([{ id: USER_ID, username: "kuro_user" }]), { status: 200 });
  }, async () => {
    const profile = await readSupabaseProfile(tokenFor(), USER_ID);
    assert.equal(profile.username, "kuro_user");
  });
});
