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
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
function reply(status: number, data: Record<string, unknown>) {
  return new Response(JSON.stringify(data), { status, headers: CORS_HEADERS });
}

async function isSuspended(userId: string) {
  const now = new Date().toISOString();
  const { data, error } = await admin.from("account_suspensions")
    .select("id").eq("user_id", userId).is("revoked_at", null)
    .lte("starts_at", now).gt("ends_at", now).limit(1).maybeSingle();
  if (error) throw new HttpError(503, "アカウントの利用状態を確認できません。時間をおいて再度お試しください。");
  return !!data;
}
async function resolveUser(req: Request, required: boolean) {
  const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1] ?? "";
  if (!token || token.length > 8192 || token.split(".").length !== 3) {
    if (required) throw new HttpError(401, "アイテムの取得にはKUROアカウントでのログインが必要です。");
    return null;
  }
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user || data.user.is_anonymous) {
    if (required) throw new HttpError(401, "ログイン状態を確認できません。KUROアカウントで再ログインしてください。");
    return null;
  }
  if (await isSuspended(data.user.id)) {
    throw new HttpError(403, "このアカウントは一時停止中です。ストア機能は利用できません。");
  }
  return data.user;
}

async function callD1PublicStoreCatalog() {
  let upstream: Response;
  try {
    upstream = await fetch("https://kuro-lab.kurogamesmaker.workers.dev/api/kuro-economy/store", {
      method: "GET",
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(10000)
    });
  } catch (_) {
    throw new HttpError(503, "Cloudflareのストアカタログに接続できません。");
  }
  const result = await upstream.json().catch(() => ({}));
  if (!upstream.ok) throw new HttpError(upstream.status >= 500 ? 503 : upstream.status, result?.error || "ストア商品を取得できませんでした。");
  return Array.isArray(result?.items) ? result.items : [];
}

async function callD1Store(req: Request, payload: Record<string, unknown>, studio = false) {
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) throw new HttpError(401, "ログイン状態を確認できません。");
  const headers: Record<string, string> = {
    "Authorization": authorization,
    "Content-Type": "application/json",
    "Accept": "application/json",
    ...(req.headers.get("User-Agent") ? { "User-Agent": req.headers.get("User-Agent")! } : {}),
    ...(req.headers.get("Sec-CH-UA-Platform") ? { "Sec-CH-UA-Platform": req.headers.get("Sec-CH-UA-Platform")! } : {}),
    ...(req.headers.get("Accept-Language") ? { "Accept-Language": req.headers.get("Accept-Language")! } : {}),
    ...(req.headers.get("X-Real-IP") ? { "X-Real-IP": req.headers.get("X-Real-IP")! } : {}),
    ...(req.headers.get("CF-Connecting-IP") ? { "CF-Connecting-IP": req.headers.get("CF-Connecting-IP")! } : {})
  };
  if (studio) headers["X-KURO-Store-Tool"] = "shop-studio";
  let upstream: Response;
  try {
    upstream = await fetch("https://kuro-lab.kurogamesmaker.workers.dev/api/kuro-economy/store", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000)
    });
  } catch (_) {
    throw new HttpError(503, "Cloudflareのストア処理に接続できません。少し時間をおいて再度お試しください。");
  }
  const result = await upstream.json().catch(() => ({}));
  if (!upstream.ok) throw new HttpError(upstream.status >= 500 ? 503 : upstream.status, result?.error || "Cloudflareのストア処理に失敗しました。");
  return result;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return reply(405, { error: "POSTで呼び出してください。" });

  try {
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "";
    const d1StudioActions = new Set([
      "studio_dashboard", "studio_list_drafts", "studio_save_draft", "studio_delete_draft",
      "studio_save_item", "studio_delete_item", "studio_restore_item", "studio_set_status",
      "studio_set_member"
    ]);
    if (d1StudioActions.has(action)) {
      const user = await resolveUser(req, true);
      if (action === "studio_set_member") {
        // D1 is the sole permission source of truth; no Supabase shadow table remains.
        const d1Result = await callD1Store(req, body, true);
        return reply(200, d1Result);
      }
      const result = await callD1Store(req, body, true);
      return reply(200, result);
    }

    if (action === "catalog") {
      const user = await resolveUser(req, false);
      const items = await callD1PublicStoreCatalog();
      let inventory: unknown[] = [];
      let equipped: unknown[] = [];
      let profile: Record<string, unknown> | null = null;
      let coinBalance: number | null = null;
      if (user) {
        const economy = await callD1Store(req, { action: "catalog" });
        inventory = economy.inventory ?? [];
        equipped = economy.equipped ?? [];
        profile = economy.profile ?? null;
        coinBalance = Number(economy.coinBalance ?? 0);
      }
      return reply(200, { items, inventory, equipped, profile, isLoggedIn: !!user, coinBalance, source: "cloudflare-d1" });
    }

    if (action === "claim_free") {
      const user = await resolveUser(req, true);
      const itemId = typeof body.itemId === "string" ? body.itemId : "";
      if (!UUID_RE.test(itemId)) throw new HttpError(400, "商品IDが正しくありません。");
      const result = await callD1Store(req, { action: "claim_free", itemId });
      return reply(200, result);
    }


    if (action === "purchase") {
      const user = await resolveUser(req, true);
      const itemId = typeof body.itemId === "string" ? body.itemId : "";
      const requestId = typeof body.requestId === "string" ? body.requestId : "";
      if (!UUID_RE.test(itemId) || !UUID_RE.test(requestId)) throw new HttpError(400, "購入リクエストが正しくありません。");
      const result = await callD1Store(req, { action: "purchase", itemId, requestId });
      return reply(200, result);
    }
    if (action === "discard_item") {
      const user = await resolveUser(req, true);
      const inventoryId = typeof body.inventoryId === "string" ? body.inventoryId : "";
      if (!UUID_RE.test(inventoryId)) throw new HttpError(400, "所持アイテムIDが正しくありません。");
      const result = await callD1Store(req, { action: "discard_item", inventoryId });
      return reply(200, result);
    }

    if (action === "equip") {
      const user = await resolveUser(req, true);
      const slot = typeof body.slot === "string" ? body.slot : "";
      const itemId = body.itemId === null || body.itemId === undefined ? null : String(body.itemId);
      if (!["avatar", "frame", "background", "theme", "nameplate", "banner"].includes(slot)) throw new HttpError(400, "装備スロットが正しくありません。");
      if (itemId !== null && !UUID_RE.test(itemId)) throw new HttpError(400, "アイテムIDが正しくありません。");
      const result = await callD1Store(req, { action: "equip", slot, itemId });
      return reply(200, result);
    }


    throw new HttpError(400, "操作が正しくありません。");
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    console.error("[kurogames-store]", error);
    return reply(status, { error: error instanceof Error ? error.message : "ストア処理に失敗しました。" });
  }
});
