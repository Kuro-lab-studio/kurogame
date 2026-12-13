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
  for (let offset = 0; offset < PROFILE_MAX_ROWS; offset += PROFILE_PAGE_SIZE) {
    const query = new URLSearchParams({
      select: PROFILE_COLUMNS.join(","),
      order: "id.asc",
      limit: String(PROFILE_PAGE_SIZE),
      offset: String(offset)
    });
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
    profiles.push(...rows);
    if (rows.length < PROFILE_PAGE_SIZE) return profiles;
  }
  throw new Error("プロフィール件数が同期上限を超えています。安全のため同期を中止しました。");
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
  return written;
}

/**
 * A dedicated, read-only Supabase -> kurogame D1 projection.
 * This deliberately does not consume or acknowledge the shared deletion-based
 * outbox, so it can run alongside the legacy cross-service sync worker.
 */
export async function syncKuroGameProfiles(env) {
  const profiles = await fetchCanonicalProfiles();
  const targets = [
    ["APP", env?.KURO_APP_DB],
    ["BACKEND", env?.KURO_BACKEND_DB],
    ["ADMIN", env?.KURO_ADMIN_DB],
    ["GAME_DATA", env?.KURO_GAME_DATA_DB],
    ["GAME_ONLINE", env?.KURO_GAME_ONLINE_DB],
    ["STORE", env?.KURO_STORE_DB]
  ];
  const results = {};
  for (const [name, db] of targets) {
    if (!db) throw new Error("必須D1 bindingがありません: " + name);
    results[name] = await upsertProfiles(db, profiles);
  }
  return {
    ok: true,
    source: "supabase.public.profiles",
    profile_count: profiles.length,
    mirrors: results,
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
