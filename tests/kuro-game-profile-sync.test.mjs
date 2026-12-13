import test from "node:test";
import assert from "node:assert/strict";
import { syncKuroGameProfiles } from "../kuro-game-profile-sync.js";

const PROFILE_A = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  username: "kuro_a",
  display_name: "Kuro A",
  bio: "profile A",
  avatar_url: "https://cdn.example/a.png",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-12-13T00:00:00Z",
  official_follow_initialized: true,
  kuro_id: "KURO-AAAAAA",
  website: "https://example.com",
  social_links: { x_url: "https://x.com/kuro_a" }
};
const PROFILE_B = {
  ...PROFILE_A,
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  username: "kuro_b",
  display_name: "Kuro B",
  official_follow_initialized: false,
  kuro_id: "KURO-BBBBBB",
  avatar_url: null,
  website: "",
  social_links: {}
};

function fakeDb(name, { failBatch = false } = {}) {
  const calls = [];
  const columns = new Set([
    "id", "username", "display_name", "bio", "avatar_url", "created_at",
    "updated_at", "official_follow_initialized", "kuro_id"
  ]);
  return {
    name,
    calls,
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() { return null; },
        async all() {
          if (sql === "PRAGMA table_info(profiles)") return { results: [...columns].map(name => ({ name })) };
          return { results: [] };
        },
        async run() {
          const add = sql.match(/^ALTER TABLE profiles ADD COLUMN ([a-z_]+)/i);
          if (add) columns.add(add[1]);
          return { success: true };
        }
      };
      return statement;
    },
    async batch(statements) {
      if (failBatch) throw new Error(name + " write failure");
      calls.push(...statements.map(x => ({ sql: x.sql, values: x.values })));
      return statements.map(() => ({ success: true }));
    }
  };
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

function envWithDbs(overrides = {}) {
  const names = ["KURO_APP_DB", "KURO_BACKEND_DB", "KURO_ADMIN_DB", "KURO_GAME_DATA_DB", "KURO_GAME_ONLINE_DB", "KURO_STORE_DB"];
  const dbs = Object.fromEntries(names.map(name => [name, fakeDb(name)]));
  return { env: { ...dbs, ...overrides }, dbs };
}

test("profile sync reads public Supabase profiles and upserts every kurogame D1 projection", async () => {
  const { env, dbs } = envWithDbs();
  await withFetch(async (url, init) => {
    assert.match(url, /^https:\/\/cprvpphlfpmiegjiutjn\.supabase\.co\/rest\/v1\/profiles\?/);
    assert.equal(new URL(url).searchParams.get("select"), "id,username,display_name,bio,avatar_url,created_at,updated_at,official_follow_initialized,kuro_id,website,social_links");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), "sb_publishable_BYPUfB0lrh26jV8_6ZQnpQ_wfAKOVyn");
    assert.equal(headers.get("Authorization"), null);
    return new Response(JSON.stringify([PROFILE_A, PROFILE_B]), { status: 200 });
  }, async calls => {
    const result = await syncKuroGameProfiles(env);
    assert.equal(calls.length, 1);
    assert.equal(result.ok, true);
    assert.equal(result.source, "supabase.public.profiles");
    assert.equal(result.profile_count, 2);
    for (const name of Object.keys(dbs)) {
      assert.equal(result.mirrors[name.replace("KURO_", "").replace("_DB", "")], 2);
      assert.equal(dbs[name].calls.length, 2);
      assert.match(dbs[name].calls[0].sql, /ON CONFLICT\(id\) DO UPDATE/);
      assert.equal(dbs[name].calls[0].values[0], PROFILE_A.id);
      assert.equal(dbs[name].calls[0].values[7], 1);
      assert.equal(dbs[name].calls[1].values[7], 0);
      assert.equal(dbs[name].calls[0].values[10], JSON.stringify(PROFILE_A.social_links));
    }
  });
});

test("profile sync reads the entire profile list in bounded pages", async () => {
  const { env, dbs } = envWithDbs();
  let page = 0;
  await withFetch(async url => {
    const offset = Number(new URL(url).searchParams.get("offset"));
    page++;
    const rows = offset === 0 ? Array.from({ length: 1000 }, (_, i) => ({ ...PROFILE_A, id: String(i).padStart(4, "0") })) : [PROFILE_B];
    return new Response(JSON.stringify(rows), { status: 200 });
  }, async () => {
    const result = await syncKuroGameProfiles(env);
    assert.equal(page, 2);
    assert.equal(result.profile_count, 1001);
    assert.equal(dbs.KURO_APP_DB.calls.length, 1001);
  });
});

test("profile sync fails closed without writing any mirror when Supabase cannot be read", async () => {
  const { env, dbs } = envWithDbs();
  await withFetch(async () => new Response("unavailable", { status: 503 }), async () => {
    await assert.rejects(syncKuroGameProfiles(env), /Supabaseプロフィール一覧を取得できません/);
    for (const db of Object.values(dbs)) assert.equal(db.calls.length, 0);
  });
});

test("profile sync requires every configured D1 projection", async () => {
  const { env } = envWithDbs({ KURO_GAME_ONLINE_DB: undefined });
  await withFetch(async () => new Response("[]", { status: 200 }), async () => {
    await assert.rejects(syncKuroGameProfiles(env), /必須D1 bindingがありません: GAME_ONLINE/);
  });
});
