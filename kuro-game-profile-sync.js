const SUPABASE_URL = "https://cprvpphlfpmiegjiutjn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_BYPUfB0lrh26jV8_6ZQnpQ_wfAKOVyn";
const PROFILE_PAGE_SIZE = 1000;
const PROFILE_MAX_ROWS = 20000;
const PROFILE_COLUMNS = [
  "id", "username", "display_name", "bio", "avatar_url",
  "created_at", "updated_at", "official_follow_initialized",
  "kuro_id", "website", "social_links"
];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

async function fetchCanonicalProfiles() {
  const profiles = [];
  let lastId = null;
  while (true) {
    const query = new URLSearchParams({
      select: PROFILE_COLUMNS.join(","),
      order: "id.asc",
      limit: String(PROFILE_PAGE_SIZE)
    });
    // Keyset pagination avoids offset shifts when rows are deleted during a scan.
    if (lastId !== null) query.set("id", "gt." + lastId);

    let response;
    try {
      response = await fetch(SUPABASE_URL + "/rest/v1/profiles?" + query.toString(), {
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Accept: "application/json"
        },
        signal: AbortSignal.timeout(15000)
      });
    } catch (_) {
      throw new Error("Supabaseプロフィール一覧に接続できません。");
    }
    if (!response.ok) {
      throw new Error("Supabaseプロフィール一覧を取得できません (HTTP " + response.status + ")。");
    }
    let rows;
    try { rows = await response.json(); } catch (_) { rows = null; }
    if (!Array.isArray(rows)) throw new Error("Supabaseプロフィール応答が正しくありません。");

    const pageIds = rows.map(profile => String(profile?.id || ""));
    if (pageIds.some(id => !id) ||
        new Set(pageIds).size !== pageIds.length ||
        pageIds.some((id, index) => index > 0 && id <= pageIds[index - 1]) ||
        (lastId !== null && pageIds.some(id => id <= lastId))) {
      throw new Error("Supabaseプロフィール一覧のID順序が正しくありません。安全のため同期を中止しました。");
    }
    if (profiles.length + rows.length > PROFILE_MAX_ROWS) {
      throw new Error("プロフィール件数が同期上限を超えています。安全のため同期を中止しました。");
    }

    profiles.push(...rows);
    if (rows.length < PROFILE_PAGE_SIZE) return profiles;
    lastId = pageIds[pageIds.length - 1];
  }
}

async function ensureProfileSchema(db) {
  if (!db) throw new Error("プロフィールミラーD1 bindingがありません。");
  const result = await db.prepare("PRAGMA table_info(profiles)").all();
  const columns = new Set((result?.results || []).map(column => String(column.name || "")));
  if (!columns.has("id")) throw new Error("profilesテーブルが存在しません。");
  const additions = [
    ["website", "ALTER TABLE profiles ADD COLUMN website TEXT NOT NULL DEFAULT ''"],
    ["social_links", "ALTER TABLE profiles ADD COLUMN social_links TEXT NOT NULL DEFAULT '{}'"]
  ];
  for (const [name, sql] of additions) {
    if (columns.has(name)) continue;
    try { await db.prepare(sql).run(); }
    catch (error) {
      const refreshed = await db.prepare("PRAGMA table_info(profiles)").all();
      const now = new Set((refreshed?.results || []).map(column => String(column.name || "")));
      if (!now.has(name)) throw error;
    }
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS kuro_profile_sync_tombstones (
    id TEXT PRIMARY KEY,
    missing_count INTEGER NOT NULL DEFAULT 1,
    first_missing_at TEXT NOT NULL,
    last_missing_at TEXT NOT NULL,
    deleted_at TEXT
  )`).run();
}

function profileValues(profile) {
  return [
    String(profile.id),
    String(profile.username || ""),
    String(profile.display_name || profile.username || ""),
    String(profile.bio || ""),
    profile.avatar_url == null ? null : String(profile.avatar_url),
    String(profile.created_at || new Date().toISOString()),
    String(profile.updated_at || profile.created_at || new Date().toISOString()),
    profile.official_follow_initialized ? 1 : 0,
    String(profile.kuro_id || ""),
    String(profile.website || ""),
    JSON.stringify(profile.social_links && typeof profile.social_links === "object" ? profile.social_links : {})
  ];
}

async function upsertProfiles(db, profiles) {
  await ensureProfileSchema(db);
  const canonicalIds = new Set(profiles.map(profile => String(profile.id)));
  // Username uniqueness is case-insensitive in the existing D1 mirrors.
  // Remove only a conflicting projection whose ID is absent from the current
  // canonical Supabase snapshot; never transfer an active account's username.
  for (const profile of profiles) {
    const conflict = await db.prepare(
      "SELECT id FROM profiles WHERE lower(username)=lower(?) AND id<>? LIMIT 1"
    ).bind(String(profile.username || ""), String(profile.id)).first();
    if (!conflict) continue;
    if (canonicalIds.has(String(conflict.id))) {
      throw new Error("SupabaseプロフィールとD1プロフィールのユーザーネームが競合しています。");
    }
    await db.prepare("DELETE FROM profiles WHERE id=?").bind(String(conflict.id)).run();
  }
  const sql = `INSERT INTO profiles (
    id,username,display_name,bio,avatar_url,created_at,updated_at,
    official_follow_initialized,kuro_id,website,social_links
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET
    username=excluded.username,
    display_name=excluded.display_name,
    bio=excluded.bio,
    avatar_url=excluded.avatar_url,
    updated_at=excluded.updated_at,
    official_follow_initialized=excluded.official_follow_initialized,
    kuro_id=excluded.kuro_id,
    website=excluded.website,
    social_links=excluded.social_links
  WHERE excluded.updated_at >= profiles.updated_at`;
  let written = 0;
  for (let offset = 0; offset < profiles.length; offset += 100) {
    const batch = profiles.slice(offset, offset + 100)
      .map(profile => db.prepare(sql).bind(...profileValues(profile)));
    if (batch.length) {
      await db.batch(batch);
      written += batch.length;
    }
  }
  const deleted = await cleanupMissingProfiles(db, canonicalIds);
  return { written, deleted };
}

async function cleanupMissingProfiles(db, canonicalIds) {
  const profileResult = await db.prepare("SELECT id FROM profiles").all();
  const tombstoneResult = await db.prepare(
    "SELECT id, missing_count, deleted_at FROM kuro_profile_sync_tombstones"
  ).all();
  const profileRows = Array.isArray(profileResult?.results) ? profileResult.results : null;
  const tombstoneRows = Array.isArray(tombstoneResult?.results) ? tombstoneResult.results : null;
  if (!profileRows || !tombstoneRows) {
    throw new Error("D1プロフィール削除候補を確認できません。");
  }

  const existingIds = profileRows.map(row => String(row?.id || ""));
  if (existingIds.some(id => !id)) throw new Error("D1プロフィール一覧に不正なIDがあります。");
  const tombstones = new Map(tombstoneRows.map(row => [
    String(row?.id || ""),
    {
      missingCount: Number(row?.missing_count || 0),
      deletedAt: row?.deleted_at || null
    }
  ]));
  const existingIdSet = new Set(existingIds);
  const missingIds = existingIds.filter(id => !canonicalIds.has(id));
  const restoredOrExpiredIds = tombstoneRows
    .filter(row => {
      const id = String(row?.id || "");
      const deletedAt = row?.deleted_at ? Date.parse(row.deleted_at) : NaN;
      const expired = Number.isFinite(deletedAt) &&
        deletedAt < Date.now() - (30 * 24 * 60 * 60 * 1000);
      // Keep an old tombstone while a stale projection still exists so it can be removed again.
      return canonicalIds.has(id) || (expired && !existingIdSet.has(id));
    })
    .map(row => String(row.id));

  for (let offset = 0; offset < restoredOrExpiredIds.length; offset += 100) {
    const batch = restoredOrExpiredIds.slice(offset, offset + 100)
      .map(id => db.prepare("DELETE FROM kuro_profile_sync_tombstones WHERE id=?").bind(id));
    if (batch.length) await db.batch(batch);
  }

  const now = new Date().toISOString();
  let deleted = 0;
  for (let offset = 0; offset < missingIds.length; offset += 250) {
    const ids = missingIds.slice(offset, offset + 250);
    const batch = [];
    for (const id of ids) {
      batch.push(db.prepare(`INSERT INTO kuro_profile_sync_tombstones (
        id, missing_count, first_missing_at, last_missing_at, deleted_at
      ) VALUES (?, 1, ?, ?, NULL)
      ON CONFLICT(id) DO UPDATE SET
        missing_count=MIN(2, kuro_profile_sync_tombstones.missing_count + 1),
        last_missing_at=excluded.last_missing_at`).bind(id, now, now));
      batch.push(db.prepare(`DELETE FROM profiles
        WHERE id=?
          AND EXISTS (
            SELECT 1 FROM kuro_profile_sync_tombstones
            WHERE id=? AND missing_count >= 2
          )`).bind(id, id));
      batch.push(db.prepare(`UPDATE kuro_profile_sync_tombstones
        SET deleted_at=COALESCE(deleted_at, ?)
        WHERE id=? AND missing_count >= 2`).bind(now, id));
      if ((tombstones.get(id)?.missingCount || 0) >= 1) deleted++;
    }
    // D1 batch keeps each candidate's confirmation and deletion atomic.
    if (batch.length) await db.batch(batch);
  }
  return deleted;
}

/**
 * A dedicated, read-only Supabase -> kurogame D1 projection.
 * This deliberately does not consume or acknowledge the shared deletion-based
 * outbox, so it can run alongside the legacy cross-service sync worker.
 */
export async function syncKuroGameProfiles(env) {
  const profiles = await fetchCanonicalProfiles();
  // A zero-row response can also indicate a permissions or source outage issue.
  // Do not interpret it as an instruction to remove every existing projection.
  if (profiles.length === 0) {
    throw new Error("Supabaseプロフィール一覧が空です。誤削除防止のため同期を中止しました。");
  }
  const targets = [
    ["APP", env?.KURO_APP_DB],
    ["BACKEND", env?.KURO_BACKEND_DB],
    ["ADMIN", env?.KURO_ADMIN_DB],
    ["GAME_DATA", env?.KURO_GAME_DATA_DB],
    ["GAME_ONLINE", env?.KURO_GAME_ONLINE_DB],
    ["STORE", env?.KURO_STORE_DB]
  ];
  const results = {};
  const cleanup = {};
  for (const [name, db] of targets) {
    if (!db) throw new Error("必須D1 bindingがありません: " + name);
    const result = await upsertProfiles(db, profiles);
    results[name] = result.written;
    cleanup[name] = { deleted: result.deleted };
  }
  return {
    ok: true,
    source: "supabase.public.profiles",
    profile_count: profiles.length,
    mirrors: results,
    cleanup,
    synced_at: new Date().toISOString()
  };
}

export default {
  async scheduled(_controller, env, _ctx) {
    try {
      const result = await syncKuroGameProfiles(env);
      console.log("[KURO game profile sync] completed", JSON.stringify(result));
    } catch (error) {
      console.error("[KURO game profile sync] failed", error?.message || error);
      throw error;
    }
  },
  async fetch() {
    return json({ error: "Not found" }, 404);
  }
};
