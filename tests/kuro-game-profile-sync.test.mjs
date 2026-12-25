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

function fakeDb(name, { failBatch = false, initialProfileIds = [] } = {}) {
  const calls = [];
  const columns = new Set([
    "id", "username", "display_name", "bio", "avatar_url", "created_at",
    "updated_at", "official_follow_initialized", "kuro_id"
  ]);
  const profileRows = new Map(initialProfileIds.map(id => [String(id), { id: String(id) }]));
  const tombstones = new Map();
  function apply(statement) {
    const sql = statement.sql;
    const values = statement.values || [];
    if (/^INSERT INTO profiles/i.test(sql)) {
      profileRows.set(String(values[0]), { id: String(values[0]) });
    } else if (/^DELETE FROM profiles WHERE id=\? AND EXISTS/i.test(sql)) {
      const id = String(values[0]);
      if (Number(tombstones.get(id)?.missing_count || 0) >= 2) profileRows.delete(id);
    } else if (/^DELETE FROM profiles WHERE id=\?/i.test(sql)) {
      profileRows.delete(String(values[0]));
    } else if (/^INSERT INTO kuro_profile_sync_tombstones/i.test(sql)) {
      const id = String(values[0]);
      const previous = tombstones.get(id);
      tombstones.set(id, previous
        ? { ...previous, missing_count: Math.min(2, previous.missing_count + 1), last_missing_at: String(values[2]) }
        : { id, missing_count: 1, first_missing_at: String(values[1]), last_missing_at: String(values[2]), deleted_at: null });
    } else if (/^UPDATE kuro_profile_sync_tombstones SET deleted_at/i.test(sql)) {
      const id = String(values[1]);
      const previous = tombstones.get(id);
      if (previous && previous.missing_count >= 2) {
        tombstones.set(id, { ...previous, deleted_at: previous.deleted_at || String(values[0]) });
      }
    } else if (/^DELETE FROM kuro_profile_sync_tombstones WHERE id=\?/i.test(sql)) {
      tombstones.delete(String(values[0]));
    }
  }
  return {
    name,
    calls,
    profileRows,
    tombstones,
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() { return null; },
        async all() {
          if (sql === "PRAGMA table_info(profiles)") return { results: [...columns].map(name => ({ name })) };
          if (sql === "SELECT id FROM profiles") return { results: [...profileRows.keys()].map(id => ({ id })) };
          if (sql === "SELECT id, missing_count, deleted_at FROM kuro_profile_sync_tombstones") {
            return { results: [...tombstones.values()].map(row => ({ ...row })) };
          }
          return { results: [] };
        },
        async run() {
          const add = sql.match(/^ALTER TABLE profiles ADD COLUMN ([a-z_]+)/i);
          if (add) columns.add(add[1]);
          apply(statement);
          return { success: true };
        }
      };
      return statement;
    },
    async batch(statements) {
      if (failBatch) throw new Error(name + " write failure");
      calls.push(...statements.map(x => ({ sql: x.sql, values: x.values })));
      for (const statement of statements) apply(statement);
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

test("profile sync reads the entire profile list with stable keyset pages", async () => {
  const { env, dbs } = envWithDbs();
  const requestedUrls = [];
  await withFetch(async url => {
    requestedUrls.push(url);
    const cursor = new URL(url).searchParams.get("id");
    const rows = cursor === null
      ? Array.from({ length: 1000 }, (_, i) => ({ ...PROFILE_A, id: String(i).padStart(4, "0") }))
      : [PROFILE_B];
    return new Response(JSON.stringify(rows), { status: 200 });
  }, async () => {
    const result = await syncKuroGameProfiles(env);
    assert.equal(requestedUrls.length, 2);
    assert.equal(new URL(requestedUrls[0]).searchParams.has("offset"), false);
    assert.equal(new URL(requestedUrls[1]).searchParams.get("id"), "gt.0999");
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

test("deleted profiles are removed from every D1 only after two complete missing snapshots", async () => {
  const staleId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { env, dbs } = envWithDbs();
  for (const db of Object.values(dbs)) db.profileRows.set(staleId, { id: staleId });

  await withFetch(async () => new Response("[]", { status: 200 }), async () => {
    const first = await syncKuroGameProfiles(env);
    for (const [name, db] of Object.entries(dbs)) {
      assert.equal(db.profileRows.has(staleId), true, name + " must retain a profile after one missing snapshot");
      assert.equal(first.cleanup[name.replace("KURO_", "").replace("_DB", "")].deleted, 0);
      assert.equal(db.tombstones.get(staleId).missing_count, 1);
    }

    const second = await syncKuroGameProfiles(env);
    for (const [name, db] of Object.entries(dbs)) {
      assert.equal(db.profileRows.has(staleId), false, name + " must remove a profile after two missing snapshots");
      assert.equal(second.cleanup[name.replace("KURO_", "").replace("_DB", "")].deleted, 1);
      assert.equal(db.tombstones.get(staleId).missing_count, 2);
      assert.ok(db.tombstones.get(staleId).deleted_at);
    }
  });
});

test("a failed later Supabase page never starts mirror writes or profile cleanup", async () => {
  const staleId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { env, dbs } = envWithDbs();
  for (const db of Object.values(dbs)) db.profileRows.set(staleId, { id: staleId });

  await withFetch(async url => {
    const cursor = new URL(url).searchParams.get("id");
    if (cursor === null) {
      return new Response(JSON.stringify(
        Array.from({ length: 1000 }, (_, i) => ({ ...PROFILE_A, id: String(i).padStart(4, "0") }))
      ), { status: 200 });
    }
    return new Response("temporary failure", { status: 503 });
  }, async () => {
    await assert.rejects(syncKuroGameProfiles(env), /Supabaseプロフィール一覧を取得できません/);
    for (const db of Object.values(dbs)) {
      assert.equal(db.profileRows.has(staleId), true);
      assert.equal(db.calls.length, 0);
      assert.equal(db.tombstones.size, 0);
    }
  });
});

test("a profile that reappears in the canonical snapshot clears its deletion candidate", async () => {
  const staleId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const restored = { ...PROFILE_A, id: staleId, username: "restored_user" };
  const { env, dbs } = envWithDbs();
  for (const db of Object.values(dbs)) db.profileRows.set(staleId, { id: staleId });

  await withFetch(async () => new Response("[]", { status: 200 }), async () => {
    await syncKuroGameProfiles(env);
  });
  await withFetch(async () => new Response(JSON.stringify([restored]), { status: 200 }), async () => {
    await syncKuroGameProfiles(env);
  });

  for (const [name, db] of Object.entries(dbs)) {
    assert.equal(db.profileRows.has(staleId), true, name + " must keep a restored canonical profile");
    assert.equal(db.tombstones.has(staleId), false, name + " must clear the deletion candidate");
  }
});

test("deleted profiles are removed from every D1 only after two complete missing snapshots", async () => {
  const staleId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { env, dbs } = envWithDbs();
  for (const db of Object.values(dbs)) db.profileRows.set(staleId, { id: staleId });

  await withFetch(async () => new Response("[]", { status: 200 }), async () => {
    const first = await syncKuroGameProfiles(env);
    for (const [name, db] of Object.entries(dbs)) {
      assert.equal(db.profileRows.has(staleId), true, name + " must retain a profile after one missing snapshot");
      assert.equal(first.cleanup[name.replace("KURO_", "").replace("_DB", "")].deleted, 0);
      assert.equal(db.tombstones.get(staleId).missing_count, 1);
    }

    const second = await syncKuroGameProfiles(env);
    for (const [name, db] of Object.entries(dbs)) {
      assert.equal(db.profileRows.has(staleId), false, name + " must remove a profile after two missing snapshots");
      assert.equal(second.cleanup[name.replace("KURO_", "").replace("_DB", "")].deleted, 1);
      assert.equal(db.tombstones.get(staleId).missing_count, 2);
      assert.ok(db.tombstones.get(staleId).deleted_at);
    }
  });
});

test("a failed later Supabase page never starts mirror writes or profile cleanup", async () => {
  const staleId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const { env, dbs } = envWithDbs();
  for (const db of Object.values(dbs)) db.profileRows.set(staleId, { id: staleId });

  await withFetch(async url => {
    const cursor = new URL(url).searchParams.get("id");
    if (cursor === null) {
      return new Response(JSON.stringify(
        Array.from({ length: 1000 }, (_, i) => ({ ...PROFILE_A, id: String(i).padStart(4, "0") }))
      ), { status: 200 });
    }
    return new Response("temporary failure", { status: 503 });
  }, async () => {
    await assert.rejects(syncKuroGameProfiles(env), /Supabaseプロフィール一覧を取得できません/);
    for (const db of Object.values(dbs)) {
      assert.equal(db.profileRows.has(staleId), true);
      assert.equal(db.calls.length, 0);
      assert.equal(db.tombstones.size, 0);
    }
  });
});

test("a profile that reappears in the canonical snapshot clears its deletion candidate", async () => {
  const staleId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const restored = { ...PROFILE_A, id: staleId, username: "restored_user" };
  const { env, dbs } = envWithDbs();
  for (const db of Object.values(dbs)) db.profileRows.set(staleId, { id: staleId });

  await withFetch(async () => new Response("[]", { status: 200 }), async () => {
    await syncKuroGameProfiles(env);
  });
  await withFetch(async () => new Response(JSON.stringify([restored]), { status: 200 }), async () => {
    await syncKuroGameProfiles(env);
  });

  for (const [name, db] of Object.entries(dbs)) {
    assert.equal(db.profileRows.has(staleId), true, name + " must keep a restored canonical profile");
    assert.equal(db.tombstones.has(staleId), false, name + " must clear the deletion candidate");
  }
});
