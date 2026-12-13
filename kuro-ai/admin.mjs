import { handleKuroD1AdminCheck } from "../kuro-security-d1.js";
import { readKuroAiRuntimeSettings, normalizeKuroAiSettings, getKuroAiGameSettings, KURO_AI_GAMES } from "./runtime-config.mjs";

const AI_PLAYER_ID = "00000000-0000-4000-8000-0000000000a1";
const ONLINE_ROOM_HEALTH_URL = "https://kuro-online-room.kurogamesmaker.workers.dev/health";
const GAME_LIST = [
  { gameId: "faa155cb-2143-4361-9a96-dc759d334e46", name: "UNON", runtime: "Durable Objects", gate: "unon" },
  { gameId: "4ccccb72-d5db-4098-a7d4-1c28a0755e7b", name: "七ならべ", runtime: "Cloudflare D1", gate: "d1" },
  { gameId: "2eb37847-1b7e-43e4-ad98-901d5b830ac4", name: "大富豪", runtime: "Cloudflare D1", gate: "d1" }
];

const ALLOWED_ORIGINS = new Set(["https://kurolab.cc.cd", "https://admin.kurolab.cc.cd"]);

function json(data, status = 200, origin = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Vary": "Origin"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(data), { status, headers });
}


export async function handleKuroAiMatchmakingConfig(request, env) {
  const origin = request.headers.get("Origin");
  // The public game launcher runs inside a sandboxed about:srcdoc iframe,
  // whose browser Origin is the opaque literal "null". This endpoint exposes
  // only non-secret matchmaking preferences, so explicitly allow that origin
  // without credentials; keep every other cross-origin caller blocked.
  const opaqueOrigin = origin === "null";
  const reply = (data, status = 200) => {
    const response = json(data, status, opaqueOrigin ? null : origin);
    if (!opaqueOrigin) return response;
    const headers = new Headers(response.headers);
    headers.set("Access-Control-Allow-Origin", "null");
    headers.set("Vary", "Origin");
    return new Response(response.body, { status: response.status, headers });
  };
  if (origin && !opaqueOrigin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") {
    if (origin && !opaqueOrigin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
    return new Response(null, { status: 204, headers: {
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "accept, content-type",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "600",
      "Vary": "Origin"
    } });
  }
  if (request.method !== "GET") return reply({ error: "Method not allowed" }, 405);
  const gameId = new URL(request.url).searchParams.get("gameId") || "";
  if (!KURO_AI_GAMES.some(game => game.gameId === gameId)) return reply({ error: "unsupported_game" }, 404);
  const database = env?.KURO_GAME_ONLINE_DB;
  if (!database) return reply({ error: "オンライン対戦D1に接続できません。" }, 503);
  try {
    const runtime = await readKuroAiRuntimeSettings(database, env);
    const game = getKuroAiGameSettings(runtime, gameId);
    let waitingPlayers = 0;
    try {
      const row = await database.prepare(
        "SELECT COUNT(*) AS waiting_count FROM kuro_d1_matchmaking_queue q " +
        "WHERE q.game_id=? AND q.status='waiting' AND q.last_seen_at>=? " +
        "AND NOT EXISTS(SELECT 1 FROM kuro_ai_release_bots b WHERE b.game_id=q.game_id AND b.user_id=q.user_id)"
      ).bind(gameId, new Date(Date.now() - 20000).toISOString()).first();
      waitingPlayers = Math.max(0, Number(row?.waiting_count || 0));
    } catch (_) {
      // Queue statistics are optional; a database without the matchmaking table uses the fixed setting.
    }
    let waitSeconds = game.humanWaitSeconds;
    if (game.adaptiveMatchmaking && game.hasCustomHumanWait !== true) {
      const minimum = game.adaptiveMinWaitSeconds;
      const maximum = game.adaptiveMaxWaitSeconds;
      if (waitingPlayers <= 1) waitSeconds = minimum;
      else if (waitingPlayers >= 4) waitSeconds = maximum;
      else waitSeconds = Math.max(minimum, Math.min(maximum, Math.round((minimum + maximum) / 2)));
    }
    return reply({
      ok: true,
      gameId,
      enabled: game.enabled === true,
      humanWaitSeconds: Math.max(0, Math.min(180, Number(waitSeconds) || 0)),
      adaptiveMatchmaking: game.adaptiveMatchmaking === true,
      waitingPlayers,
      difficulty: game.difficulty,
      maxAiPerRoom: game.maxAiPerRoom
    });
  } catch (error) {
    return reply({ error: "AIマッチング設定を読み込めません。", detail: String(error?.message || error).slice(0, 140) }, 503);
  }
}

export async function handleKuroAiAdminStatus(request, env, deps = {}) {
  const origin = request.headers.get("Origin");
  const reply = (data, status = 200) => json(data, status, origin);
  if (request.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
    return new Response(null, { status: 204, headers: {
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Vary": "Origin"
    } });
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
  if (request.method !== "GET") return reply({ error: "Method not allowed" }, 405);

  const checkAdmin = deps.checkAdmin || handleKuroD1AdminCheck;
  let checkResponse;
  try {
    const headers = new Headers(request.headers);
    headers.delete("Origin");
    checkResponse = await checkAdmin(new Request(request.url, { method: "GET", headers }), env);
  } catch (error) {
    return reply({ error: "管理者権限を確認できませんでした。", detail: String(error?.message || error).slice(0, 160) }, 503);
  }
  const auth = await checkResponse.json().catch(() => ({}));
  if (!checkResponse.ok || auth?.isAdmin !== true) {
    return reply({ error: auth?.error || "管理者権限が必要です。" }, checkResponse.status || 403);
  }

  const onlineDb = env?.KURO_GAME_ONLINE_DB;
  if (!onlineDb) return reply({ error: "オンライン対戦D1に接続できません。" }, 503);

  let runtimeSettings;
  try {
    runtimeSettings = await readKuroAiRuntimeSettings(onlineDb, env);
  } catch (error) {
    return reply({ error: "AI運用設定を読み込めません。", detail: String(error?.message || error).slice(0, 160) }, 503);
  }

  let activeRows = [];
  let roomStatsAvailable = true;
  try {
    const result = await onlineDb.prepare(
      "SELECT game_id AS game_id, status AS status, COUNT(DISTINCT room_id) AS room_count " +
      "FROM kuro_ai_active_rooms GROUP BY game_id,status"
    ).all();
    activeRows = Array.isArray(result?.results) ? result.results : [];
  } catch (_) {
    roomStatsAvailable = false;
  }

  const fetchImpl = deps.fetch || fetch;
  let unonHealth = { reachable: false, enabled: null };
  try {
    const response = await fetchImpl(ONLINE_ROOM_HEALTH_URL, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5000)
    });
    if (response.ok) {
      const health = await response.json().catch(() => ({}));
      unonHealth = { reachable: true, enabled: health?.aiEnabled === true };
    }
  } catch (_) {
    // A missing health response is presented as unknown, never as disabled.
  }

  let metricRows = [];
  let metricsAvailable = true;
  try {
    const result = await onlineDb.prepare(
      "SELECT game_id,total_runs,successful_runs,error_runs,total_actions,consecutive_errors,last_status," +
      "last_error_code,last_error_at,last_success_at,last_duration_ms,total_duration_ms,circuit_open_until,last_run_at " +
      "FROM kuro_ai_runtime_metrics ORDER BY game_id"
    ).all();
    metricRows = Array.isArray(result?.results) ? result.results : [];
  } catch (_) {
    metricsAvailable = false;
  }
  const runtimeMetrics = GAME_LIST.map(game => {
    const row = metricRows.find(item => String(item.game_id) === game.gameId) || {};
    const totalRuns = Math.max(0, Number(row.total_runs || 0));
    const consecutiveErrors = Math.max(0, Number(row.consecutive_errors || 0));
    const circuitUntil = Date.parse(row.circuit_open_until || "");
    return {
      gameId: game.gameId, name: game.name, totalRuns,
      successfulRuns: Math.max(0, Number(row.successful_runs || 0)),
      errorRuns: Math.max(0, Number(row.error_runs || 0)),
      totalActions: Math.max(0, Number(row.total_actions || 0)),
      consecutiveErrors, lastStatus: String(row.last_status || "未実行"),
      lastErrorCode: String(row.last_error_code || ""),
      lastErrorAt: row.last_error_at || null,
      lastSuccessAt: row.last_success_at || null,
      lastDurationMs: Math.max(0, Number(row.last_duration_ms || 0)),
      averageDurationMs: totalRuns ? Math.round(Number(row.total_duration_ms || 0) / totalRuns) : 0,
      circuitOpen: consecutiveErrors >= 3 && Number.isFinite(circuitUntil) && circuitUntil > Date.now(),
      circuitOpenUntil: row.circuit_open_until || null, lastRunAt: row.last_run_at || null
    };
  });

  const countFor = (gameId, status) => {
    const row = activeRows.find(item => item.game_id === gameId && item.status === status);
    return Math.max(0, Number(row?.room_count || 0));
  };
  const games = GAME_LIST.map(game => {
    const configured = runtimeSettings.games.find(item => item.gameId === game.gameId);
    const enabled = runtimeSettings.enabled === true && runtimeSettings.emergencyStop !== true && configured?.enabled === true &&
      (game.gate !== "unon" || unonHealth.enabled === true);
    const waiting = countFor(game.gameId, "waiting");
    const playing = countFor(game.gameId, "playing");
    return {
      gameId: game.gameId,
      name: game.name,
      runtime: game.runtime,
      enabled,
      roomStatsAvailable,
      activeRooms: { waiting, playing, total: waiting + playing }
    };
  });
  const activeRooms = activeRows.map(row => {
    const game = GAME_LIST.find(item => item.gameId === row.game_id);
    return {
      gameId: String(row.game_id || ""),
      gameName: game?.name || "その他",
      status: String(row.status || ""),
      statusLabel: row.status === "waiting" ? "待機中" : row.status === "playing" ? "対戦中" : String(row.status || ""),
      roomCount: Math.max(0, Number(row.room_count || 0))
    };
  });

  return reply({
    ok: true,
    checkedAt: new Date().toISOString(),
    gates: {
      d1: { reachable: true, enabled: runtimeSettings.enabled === true && runtimeSettings.emergencyStop !== true },
      unon: unonHealth
    },
    games,
    activeRooms,
    activeRoomStats: { available: roomStatsAvailable },
    runtimeMetrics: { available: metricsAvailable, circuitErrorLimit: 3, circuitCooldownSeconds: 60, games: runtimeMetrics },
    aiven: { persistenceConnected: false, note: "Aiven PostgreSQLのセッション・戦績保存は未接続です。" },
    results: { persisted: false, completedMatches: null },
    settings: runtimeSettings,
    controls: { emergencyStop: runtimeSettings.emergencyStop === true, autoThrottleEnabled: runtimeSettings.autoThrottleEnabled !== false, canChangeWorkerEnvironment: true, note: "KURO Adminの設定は共有D1に保存され、両方のWorkerから参照されます。" }
  });
}


export async function handleKuroAiAdminSettings(request, env, deps = {}) {
  const origin = request.headers.get("Origin");
  const reply = (data, status = 200) => json(data, status, origin);
  if (request.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
    return new Response(null, { status: 204, headers: {
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
      "Vary": "Origin"
    } });
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
  if (!["GET", "PUT"].includes(request.method)) return reply({ error: "Method not allowed" }, 405);

  const checkAdmin = deps.checkAdmin || handleKuroD1AdminCheck;
  let checkResponse;
  try {
    const headers = new Headers(request.headers);
    headers.delete("Origin");
    checkResponse = await checkAdmin(new Request(request.url, { method: "GET", headers }), env);
  } catch (error) {
    return reply({ error: "管理者権限を確認できませんでした。", detail: String(error?.message || error).slice(0, 160) }, 503);
  }
  const auth = await checkResponse.json().catch(() => ({}));
  if (!checkResponse.ok || auth?.isAdmin !== true) {
    return reply({ error: auth?.error || "管理者権限が必要です。" }, checkResponse.status || 403);
  }

  const database = env?.KURO_GAME_ONLINE_DB;
  if (!database) return reply({ error: "オンライン対戦D1に接続できません。" }, 503);
  if (request.method === "GET") {
    try {
      const settings = await readKuroAiRuntimeSettings(database, env);
      const row = await database.prepare(
        "SELECT updated_at,updated_by FROM kuro_ai_runtime_settings WHERE config_id='global' LIMIT 1"
      ).first();
      if (new URL(request.url).searchParams.get("view") === "audit") {
        const auditRows = await database.prepare(
          "SELECT id,settings_json,changed_by,created_at FROM kuro_ai_settings_audit ORDER BY created_at DESC LIMIT 30"
        ).all();
        const audit = (Array.isArray(auditRows?.results) ? auditRows.results : []).map(item => {
          let saved = {};
          try { saved = JSON.parse(item.settings_json || "{}"); } catch (_) {}
          return {
            id: String(item.id || ""),
            changedBy: String(item.changed_by || "admin").slice(0, 128),
            createdAt: item.created_at || null,
            enabled: saved.enabled === true,
            emergencyStop: saved.emergencyStop === true,
            testReleaseEnabled: saved.testReleaseEnabled === true,
            labAutoRunEnabled: saved.labAutoRunEnabled === true,
            humanWaitSeconds: Number(saved.humanWaitSeconds ?? 30),
            adaptiveMatchmaking: saved.adaptiveMatchmaking === true
          };
        });
        return reply({ ok: true, audit });
      }
      return reply({ ok: true, settings, updatedAt: row?.updated_at || null, updatedBy: row?.updated_by || null });
    } catch (error) {
      return reply({ error: "AI運用設定を読み込めません。", detail: String(error?.message || error).slice(0, 160) }, 503);
    }
  }

  let raw = "";
  try {
    raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 16000) return reply({ error: "request_too_large" }, 413);
  } catch (_) {
    return reply({ error: "invalid_body" }, 400);
  }
  let body;
  try { body = JSON.parse(raw || "null"); } catch (_) { return reply({ error: "invalid_json" }, 400); }
  const currentSettings = await readKuroAiRuntimeSettings(database, env);
  const settings = normalizeKuroAiSettings(body?.settings, currentSettings);
  const now = new Date().toISOString();
  const actor = String(auth.userId || auth.user?.id || "admin").slice(0, 128);
  const auditId = crypto.randomUUID();
  try {
    const statements = [
      database.prepare(
        "INSERT INTO kuro_ai_runtime_settings(config_id,settings_json,updated_at,updated_by) VALUES('global',?,?,?) " +
        "ON CONFLICT(config_id) DO UPDATE SET settings_json=excluded.settings_json,updated_at=excluded.updated_at,updated_by=excluded.updated_by"
      ).bind(JSON.stringify(settings), now, actor),
      database.prepare(
        "INSERT INTO kuro_ai_settings_audit(id,settings_json,changed_by,created_at) VALUES(?,?,?,?)"
      ).bind(auditId, JSON.stringify(settings), actor, now),
      database.prepare(
        "DELETE FROM kuro_ai_settings_audit WHERE id NOT IN " +
        "(SELECT id FROM kuro_ai_settings_audit ORDER BY created_at DESC LIMIT 100)"
      ),
    ];
    // Turning the gate off pauses all active test-release jobs.
    // Re-enabling it never auto-resumes them; an administrator must resume each job.
    if (settings.testReleaseEnabled !== true) {
      statements.push(database.prepare(
        "UPDATE kuro_ai_release_jobs SET status='paused',updated_at=? WHERE test_mode=1 AND status='active'"
      ).bind(now));
    }
    // Pause current runs both when turning the scheduler off and when first
    // enabling it from the default-off state. Previously paused runs never resume implicitly.
    if (settings.labAutoRunEnabled !== true || currentSettings.labAutoRunEnabled !== true) {
      statements.push(
        database.prepare("UPDATE kuro_ai_lab_experiments SET status='paused',updated_at=? WHERE status='running'").bind(now),
        database.prepare(
          "UPDATE kuro_ai_lab_matches SET status='paused',lease_owner=NULL,lease_until=NULL,updated_at=? " +
          "WHERE status IN ('queued','running') AND experiment_id IN " +
          "(SELECT id FROM kuro_ai_lab_experiments WHERE status='paused')"
        ).bind(now)
      );
    }
    await database.batch(statements);
  } catch (error) {
    return reply({ error: "AI運用設定を保存できませんでした。", detail: String(error?.message || error).slice(0, 160) }, 503);
  }
  return reply({ ok: true, settings, updatedAt: now, updatedBy: actor });
}


export async function handleKuroAiAdminMonitor(request, env, deps = {}) {
  const origin = request.headers.get("Origin");
  const reply = (data, status = 200) => json(data, status, origin);
  if (request.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
    return new Response(null, { status: 204, headers: {
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Vary": "Origin"
    } });
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin not allowed" }, 403);
  if (request.method !== "GET") return reply({ error: "Method not allowed" }, 405);

  const checkAdmin = deps.checkAdmin || handleKuroD1AdminCheck;
  let checkResponse;
  try {
    const headers = new Headers(request.headers);
    headers.delete("Origin");
    checkResponse = await checkAdmin(new Request(request.url, { method: "GET", headers }), env);
  } catch (error) {
    return reply({ error: "管理者権限を確認できませんでした。", detail: String(error?.message || error).slice(0, 160) }, 503);
  }
  const auth = await checkResponse.json().catch(() => ({}));
  if (!checkResponse.ok || auth?.isAdmin !== true) {
    return reply({ error: auth?.error || "管理者権限が必要です。" }, checkResponse.status || 403);
  }

  const database = env?.KURO_GAME_ONLINE_DB;
  if (!database) return reply({ error: "オンライン対戦D1に接続できません。" }, 503);

  const ranges = {
    "15m": { durationMs: 15 * 60_000, bucketMs: 60_000 },
    "1h": { durationMs: 60 * 60_000, bucketMs: 60_000 },
    "6h": { durationMs: 6 * 60 * 60_000, bucketMs: 5 * 60_000 },
    "24h": { durationMs: 24 * 60 * 60_000, bucketMs: 15 * 60_000 },
    "7d": { durationMs: 7 * 24 * 60 * 60_000, bucketMs: 60 * 60_000 }
  };
  const url = new URL(request.url);
  const range = ranges[url.searchParams.get("range")] ? url.searchParams.get("range") : "1h";
  const config = ranges[range];
  const now = Date.now();
  const startAt = Math.floor((now - config.durationMs) / config.bucketMs) * config.bucketMs;
  const startIso = new Date(startAt).toISOString();

  let rollups = [];
  let seriesAvailable = true;
  try {
    const result = await database.prepare(
      "SELECT bucket_start,game_id,run_count,success_count,error_count,total_duration_ms,max_duration_ms,total_actions " +
      "FROM kuro_ai_runtime_minute_rollups WHERE bucket_start>=? ORDER BY bucket_start ASC LIMIT 25000"
    ).bind(startIso).all();
    rollups = Array.isArray(result?.results) ? result.results : [];
  } catch (_) {
    seriesAvailable = false;
  }

  const binCount = Math.max(1, Math.ceil((now - startAt) / config.bucketMs));
  const buckets = Array.from({ length: binCount }, (_, index) => ({
    at: new Date(startAt + index * config.bucketMs).toISOString(),
    runs: 0, successes: 0, errors: 0, totalDurationMs: 0, maxDurationMs: 0, actions: 0
  }));
  const gameTotals = new Map();
  for (const row of rollups) {
    const time = Date.parse(row.bucket_start || "");
    if (!Number.isFinite(time)) continue;
    const index = Math.floor((time - startAt) / config.bucketMs);
    if (index < 0 || index >= buckets.length) continue;
    const runs = Math.max(0, Number(row.run_count || 0));
    const success = Math.max(0, Number(row.success_count || 0));
    const errors = Math.max(0, Number(row.error_count || 0));
    const duration = Math.max(0, Number(row.total_duration_ms || 0));
    const actions = Math.max(0, Number(row.total_actions || 0));
    const bucket = buckets[index];
    bucket.runs += runs;
    bucket.successes += success;
    bucket.errors += errors;
    bucket.totalDurationMs += duration;
    bucket.maxDurationMs = Math.max(bucket.maxDurationMs, Number(row.max_duration_ms || 0));
    bucket.actions += actions;
    const gameId = String(row.game_id || "");
    const total = gameTotals.get(gameId) || { totalRuns: 0, successfulRuns: 0, errorRuns: 0, totalDurationMs: 0, lastAt: null };
    total.totalRuns += runs;
    total.successfulRuns += success;
    total.errorRuns += errors;
    total.totalDurationMs += duration;
    if (!total.lastAt || String(row.bucket_start) > total.lastAt) total.lastAt = String(row.bucket_start);
    gameTotals.set(gameId, total);
  }
  const series = buckets.map(bucket => ({
    at: bucket.at,
    runs: bucket.runs,
    successes: bucket.successes,
    errors: bucket.errors,
    successRate: bucket.runs ? Math.round(bucket.successes / bucket.runs * 1000) / 10 : null,
    averageDurationMs: bucket.runs ? Math.round(bucket.totalDurationMs / bucket.runs) : 0,
    maxDurationMs: bucket.maxDurationMs,
    actions: bucket.actions
  }));
  const totalRuns = buckets.reduce((sum, item) => sum + item.runs, 0);
  const successfulRuns = buckets.reduce((sum, item) => sum + item.successes, 0);
  const errorRuns = buckets.reduce((sum, item) => sum + item.errors, 0);
  const totalDurationMs = buckets.reduce((sum, item) => sum + item.totalDurationMs, 0);
  const games = GAME_LIST.map(game => {
    const item = gameTotals.get(game.gameId) || {};
    const runs = Number(item.totalRuns || 0);
    return {
      gameId: game.gameId, name: game.name, totalRuns: runs,
      successfulRuns: Number(item.successfulRuns || 0),
      errorRuns: Number(item.errorRuns || 0),
      averageDurationMs: runs ? Math.round(Number(item.totalDurationMs || 0) / runs) : 0,
      lastAt: item.lastAt || null
    };
  });

  let events = [];
  let eventsAvailable = true;
  try {
    const result = await database.prepare(
      "SELECT event_id,game_id,event_type,status,duration_ms,action_count,error_code,created_at " +
      "FROM kuro_ai_runtime_events WHERE created_at>=? ORDER BY created_at DESC LIMIT 100"
    ).bind(new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString()).all();
    const rows = Array.isArray(result?.results) ? result.results : [];
    events = rows.map(row => {
      const game = GAME_LIST.find(item => item.gameId === row.game_id);
      return {
        id: String(row.event_id || ""),
        gameId: String(row.game_id || ""),
        gameName: game?.name || "その他",
        type: String(row.event_type || "ai_run"),
        status: row.status === "error" ? "error" : "ok",
        durationMs: Math.max(0, Number(row.duration_ms || 0)),
        actionCount: Math.max(0, Number(row.action_count || 0)),
        errorCode: String(row.error_code || ""),
        createdAt: row.created_at || null
      };
    });
  } catch (_) {
    eventsAvailable = false;
  }

  let activeRooms = { available: true, waiting: 0, playing: 0, total: 0 };
  try {
    const result = await database.prepare(
      "SELECT status,COUNT(DISTINCT room_id) AS room_count FROM kuro_ai_active_rooms GROUP BY status"
    ).all();
    for (const row of (Array.isArray(result?.results) ? result.results : [])) {
      if (row.status === "waiting") activeRooms.waiting = Math.max(0, Number(row.room_count || 0));
      if (row.status === "playing") activeRooms.playing = Math.max(0, Number(row.room_count || 0));
    }
    activeRooms.total = activeRooms.waiting + activeRooms.playing;
  } catch (_) {
    activeRooms = { available: false, waiting: null, playing: null, total: null };
  }

  return reply({
    ok: true, checkedAt: new Date(now).toISOString(), range,
    available: seriesAvailable,
    eventsAvailable,
    summary: {
      totalRuns, successfulRuns, errorRuns,
      successRate: totalRuns ? Math.round(successfulRuns / totalRuns * 1000) / 10 : null,
      averageDurationMs: totalRuns ? Math.round(totalDurationMs / totalRuns) : null,
      activeRooms
    },
    series, games, events
  });
}
