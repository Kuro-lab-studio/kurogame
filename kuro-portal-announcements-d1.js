const SUPABASE_URL = "https://cprvpphlfpmiegjiutjn.supabase.co";
const SUPABASE_KEY = "sb_publishable_BYPUfB0lrh26jV8_6ZQnpQ_wfAKOVyn";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function failure(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

async function authenticatedUser(request) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
  if (!token || token.length > 8192) {
    failure(401, "ログイン状態を確認できません。再ログインしてください。");
  }

  let response;
  try {
    response = await fetch(SUPABASE_URL + "/auth/v1/user", {
      method: "GET",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": "Bearer " + token,
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(8000)
    });
  } catch (_) {
    failure(503, "認証サービスに接続できません。");
  }
  if (!response.ok) failure(401, "ログイン状態を確認できません。再ログインしてください。");

  const user = await response.json().catch(() => null);
  if (!user || !UUID_RE.test(String(user.id || "")) || user.is_anonymous === true) {
    failure(401, "KUROアカウントでログインしてください。");
  }
  return user;
}

export async function handleKuroD1PortalAnnouncements(request, env) {
  if (request.method !== "GET") return json({ error: "GETで呼び出してください。" }, 405);

  try {
    await authenticatedUser(request);
    const db = env?.KURO_BACKEND_DB;
    if (!db || typeof db.prepare !== "function") {
      failure(503, "Cloudflare D1に接続できません。");
    }

    const result = await db.prepare(
      "SELECT id,title,body,href,created_at FROM portal_announcements " +
      "WHERE published=1 ORDER BY created_at DESC LIMIT 100"
    ).all();
    return json({
      announcements: Array.isArray(result?.results) ? result.results : [],
      source: "cloudflare-d1"
    });
  } catch (error) {
    const status = Number(error?.status) || 503;
    if (status >= 500) {
      console.error("[KURO D1 portal announcements]", String(error?.message || error).slice(0, 180));
    }
    return json({ error: error?.message || "お知らせを取得できませんでした。" }, status);
  }
}
