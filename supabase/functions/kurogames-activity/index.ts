import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("Supabase server environment is not configured.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function reply(status: number, data: Record<string, unknown>) {
  return new Response(JSON.stringify(data), { status, headers: CORS_HEADERS });
}

async function trackLastActivity(req: Request) {
  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1] ?? "";
  if (!token || token.length > 8192 || token.split(".").length !== 3) {
    throw new HttpError(401, "ログイン状態を確認できません。再ログインしてください。");
  }
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user || data.user.is_anonymous) {
    throw new HttpError(401, "KUROアカウントでログインしてください。");
  }
  const now = new Date().toISOString();
  const { data: suspension, error: suspensionError } = await admin.from("account_suspensions")
    .select("id").eq("user_id", data.user.id).is("revoked_at", null)
    .lte("starts_at", now).gt("ends_at", now).limit(1).maybeSingle();
  if (suspensionError) throw new HttpError(503, "アカウントの利用状態を確認できません。");
  if (suspension) throw new HttpError(403, "このアカウントは一時停止中のため、ゲームへの参加はできません。");

  const activityAt = new Date().toISOString();
  const { error: writeError } = await admin.from("user_last_activity").upsert({
    user_id: data.user.id,
    last_activity_at: activityAt,
    last_page_key: "games",
    activity_source: "games",
    updated_at: activityAt,
  }, { onConflict: "user_id" });
  if (writeError) throw new HttpError(500, "ユーザーの最終活動時刻を保存できませんでした。");
  return reply(200, { ok: true, source: "supabase-account-activity" });
}

async function proxyD1Activity(req: Request, body: Record<string, unknown>) {
  let upstream: Response;
  try {
    upstream = await fetch("https://api.kurogame.cc.cd/api/kuro-d1/game-activity", {
      method: "POST",
      headers: {
        "Authorization": req.headers.get("Authorization") || "",
        "Origin": "https://kurolab.cc.cd",
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    });
  } catch (_) {
    throw new HttpError(503, "Cloudflare D1のゲーム活動サービスに接続できません。");
  }
  const payload = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const message = typeof payload?.error === "string"
      ? payload.error
      : payload?.error?.message || "Cloudflare D1でゲーム活動を処理できませんでした。";
    throw new HttpError(upstream.status >= 500 ? 503 : upstream.status, message);
  }
  return reply(200, payload);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return reply(405, { error: "POSTで呼び出してください。" });

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid body");
    body = parsed as Record<string, unknown>;
  } catch {
    return reply(400, { error: "JSON形式のリクエストを送信してください。" });
  }

  try {
    const action = typeof body.action === "string" ? body.action.trim() : "";
    if (action === "track-last-activity") return await trackLastActivity(req);
    if (action === "heartbeat" || action === "summary") return await proxyD1Activity(req, body);
    return reply(400, { error: "未対応のactionです。" });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof Error ? error.message : "予期しないエラーが発生しました。";
    if (status >= 500) console.error("[kurogames-activity]", error);
    return reply(status, { error: message });
  }
});
