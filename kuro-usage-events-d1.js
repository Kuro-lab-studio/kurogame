const SUPABASE_URL = "https://cprvpphlfpmiegjiutjn.supabase.co";
const SUPABASE_KEY = "sb_publishable_BYPUfB0lrh26jV8_6ZQnpQ_wfAKOVyn";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_ORIGINS = new Set(["https://kurolab.cc.cd", "https://admin.kurolab.cc.cd", "https://kurogame.cc.cd", "https://www.kurogame.cc.cd"]);
const EVENT_NAMES = new Set([
  "page_view", "session_start", "activity_ping", "widget_view",
  "widget_added", "widget_removed", "api_success", "api_error", "client_error"
]);
const ACTIVITY_EVENTS = new Set(["page_view", "session_start", "activity_ping"]);

class KuroUsageEventError extends Error {
  constructor(status, message, code = "KURO_USAGE_EVENT_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function json(body, status = 200, origin = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "authorization, content-type";
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function validUuid(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

function cleanPageKey(value) {
  const text = typeof value === "string" ? value.trim() : "";
  const cleaned = text.replace(/[^a-zA-Z0-9_/-]/g, "").replace(/^\/+|\/+$/g, "").slice(0, 64);
  return cleaned || "home";
}

function cleanOptionalKey(value, max = 64) {
  const text = typeof value === "string" ? value.trim() : "";
  return /^[a-zA-Z0-9_-]{1,64}$/.test(text) ? text.slice(0, max) : null;
}

async function optionalVerifiedUser(request) {
  const token = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
  if (!token || token.length > 8192 || token.split(".").length !== 3) return null;

  let response;
  try {
    response = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { "apikey": SUPABASE_KEY, "Authorization": "Bearer " + token, "Accept": "application/json" },
      signal: AbortSignal.timeout(8000)
    });
  } catch (_) {
    throw new KuroUsageEventError(503, "ログイン状態を確認できませんでした。", "AUTH_CHECK_UNAVAILABLE");
  }
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new KuroUsageEventError(503, "ログイン状態を確認できませんでした。", "AUTH_CHECK_FAILED");
  const user = await response.json().catch(() => null);
  if (!user || user.is_anonymous === true || !validUuid(String(user.id || ""))) return null;
  return user;
}

function normalizeEvent(input, userId, visitorFallback, sessionFallback, createdAt) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new KuroUsageEventError(400, "イベント形式が正しくありません。", "INVALID_EVENT");
  }
  const eventName = typeof input.event_name === "string" ? input.event_name.trim() : "";
  if (!EVENT_NAMES.has(eventName)) {
    throw new KuroUsageEventError(400, "未対応の利用イベントです。", "INVALID_EVENT_NAME");
  }
  const visitorId = validUuid(input.visitor_id) ? input.visitor_id : visitorFallback;
  const sessionId = validUuid(input.session_id) ? input.session_id : sessionFallback;
  const widgetKey = cleanOptionalKey(input.widget_key);
  const serviceKey = cleanOptionalKey(input.service_key, 40);
  const statusCode = Number.isInteger(input.status_code) && input.status_code >= 100 && input.status_code <= 599
    ? input.status_code : null;
  const errorCode = typeof input.error_code === "string"
    ? input.error_code.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || null
    : null;

  return {
    id: crypto.randomUUID(),
    user_id: userId,
    visitor_id: visitorId,
    session_id: sessionId,
    event_name: eventName,
    page_key: cleanPageKey(input.page_key),
    widget_key: widgetKey,
    service_key: serviceKey,
    status_code: statusCode,
    error_code: errorCode,
    created_at: createdAt
  };
}

export async function handleKuroD1UsageEvents(request, env) {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: json({}, 204, origin).headers });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origin not allowed" }, 403, origin);

  const db = env?.KURO_ADMIN_DB;
  if (!db) return json({ error: "Cloudflare D1に接続できません。" }, 503, origin);
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > 65536) {
    return json({ error: "Request too large" }, 413, origin);
  }

  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 65536) return json({ error: "Request too large" }, 413, origin);
    const body = raw ? JSON.parse(raw) : {};
    if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.events)) {
      return json({ error: "イベント一覧が正しくありません。" }, 400, origin);
    }
    if (body.events.length < 1 || body.events.length > 30) {
      return json({ error: "一度に送信できるイベントは1〜30件です。" }, 400, origin);
    }

    const visitorFallback = validUuid(body.visitorId) ? body.visitorId : null;
    const sessionFallback = validUuid(body.sessionId) ? body.sessionId : null;
    const user = await optionalVerifiedUser(request);
    const verifiedUserId = user?.id || null;
    const now = new Date().toISOString();
    const events = body.events.map(event => normalizeEvent(event, verifiedUserId, visitorFallback, sessionFallback, now));

    const statements = events.map(event => db.prepare(`
      INSERT INTO usage_events (
        id,user_id,visitor_id,session_id,event_name,page_key,widget_key,
        service_key,status_code,error_code,created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).bind(
      event.id,event.user_id,event.visitor_id,event.session_id,event.event_name,
      event.page_key,event.widget_key,event.service_key,event.status_code,event.error_code,event.created_at
    ));

    if (verifiedUserId) {
      const latestActivity = [...events].reverse().find(event => ACTIVITY_EVENTS.has(event.event_name));
      if (latestActivity) {
        const activitySource = latestActivity.page_key === "sns" ? "sns" : "portal";
        statements.push(db.prepare(`
          INSERT INTO user_last_activity (
            user_id,last_activity_at,last_page_key,activity_source,updated_at
          ) VALUES (?,?,?,?,?)
          ON CONFLICT(user_id) DO UPDATE SET
            last_activity_at = excluded.last_activity_at,
            last_page_key = excluded.last_page_key,
            activity_source = excluded.activity_source,
            updated_at = excluded.updated_at
          WHERE excluded.last_activity_at >= user_last_activity.last_activity_at
        `).bind(verifiedUserId,now,latestActivity.page_key,activitySource,now));
      }
    }

    await db.batch(statements);
    return json({
      ok: true,
      accepted: events.length,
      identity: verifiedUserId ? "authenticated" : "guest",
      source: "cloudflare-d1"
    }, 200, origin);
  } catch (error) {
    if (error instanceof KuroUsageEventError) return json({ error: error.message, code: error.code }, error.status, origin);
    console.error("[KURO D1 usage events] ingest failed", error?.message || error);
    return json({ error: "利用記録を保存できませんでした。" }, 503, origin);
  }
}
