const ALLOWED_GAME_IDS = new Set([
  "faa155cb-2143-4361-9a96-dc759d334e46",
  "4ccccb72-d5db-4098-a7d4-1c28a0755e7b",
  "2eb37847-1b7e-43e4-ad98-901d5b830ac4",
]);
const ERROR_LIMIT = 3;
const CIRCUIT_COOLDOWN_MS = 60_000;

function safeErrorCode(value) {
  const text = String(value || "AI_RUNTIME_ERROR")
    .replace(/[^a-z0-9:_-]/gi, "_")
    .slice(0, 64);
  return text || "AI_RUNTIME_ERROR";
}

/** Store aggregate telemetry only; room IDs, user IDs, and private game state are excluded. */
export async function recordKuroAiRuntimeMetric(database, gameId, input = {}) {
  const key = String(gameId || "");
  if (!database || !ALLOWED_GAME_IDS.has(key)) return false;
  const status = String(input.status || "ok");
  if (status === "skipped" || status === "circuit_open") return false;

  const failed = status === "error";
  const durationMs = Math.max(0, Math.min(300_000, Math.floor(Number(input.durationMs) || 0)));
  const actionCount = Math.max(0, Math.min(100, Math.floor(Number(input.actionCount) || 0)));
  const nowMs = Number.isFinite(Number(input.now)) ? Number(input.now) : Date.now();
  const now = new Date(nowMs).toISOString();
  const errorCode = failed ? safeErrorCode(input.errorCode) : null;
  const circuitUntil = failed ? new Date(nowMs + CIRCUIT_COOLDOWN_MS).toISOString() : null;

  try {
    const statements = [
      database.prepare(
        "INSERT INTO kuro_ai_runtime_metrics(" +
        "game_id,total_runs,successful_runs,error_runs,total_actions,consecutive_errors,last_status," +
        "last_error_code,last_error_at,last_success_at,last_duration_ms,total_duration_ms,circuit_open_until,last_run_at" +
        ") VALUES(?,1,?,?,?,?,?,?,?,?,?,?,?,?) " +
        "ON CONFLICT(game_id) DO UPDATE SET " +
        "total_runs=total_runs+1," +
        "successful_runs=successful_runs+excluded.successful_runs," +
        "error_runs=error_runs+excluded.error_runs," +
        "total_actions=total_actions+excluded.total_actions," +
        "consecutive_errors=CASE WHEN excluded.error_runs=1 THEN consecutive_errors+1 ELSE 0 END," +
        "last_status=excluded.last_status," +
        "last_error_code=CASE WHEN excluded.error_runs=1 THEN excluded.last_error_code ELSE last_error_code END," +
        "last_error_at=CASE WHEN excluded.error_runs=1 THEN excluded.last_error_at ELSE last_error_at END," +
        "last_success_at=CASE WHEN excluded.successful_runs=1 THEN excluded.last_success_at ELSE last_success_at END," +
        "last_duration_ms=excluded.last_duration_ms," +
        "total_duration_ms=total_duration_ms+excluded.last_duration_ms," +
        "circuit_open_until=CASE " +
        "WHEN excluded.error_runs=1 AND consecutive_errors+1>=3 THEN excluded.circuit_open_until " +
        "WHEN excluded.successful_runs=1 THEN NULL ELSE circuit_open_until END," +
        "last_run_at=excluded.last_run_at"
      ).bind(
        key, failed ? 0 : 1, failed ? 1 : 0, actionCount, failed ? 1 : 0,
        failed ? "error" : "ok", errorCode, failed ? now : null, failed ? null : now,
        durationMs, durationMs, circuitUntil, now
      ),
      database.prepare(
        "INSERT INTO kuro_ai_runtime_minute_rollups(" +
        "bucket_start,game_id,run_count,success_count,error_count,total_duration_ms,max_duration_ms,total_actions,updated_at" +
        ") VALUES(?,?,1,?,?,?,?,?,?) " +
        "ON CONFLICT(bucket_start,game_id) DO UPDATE SET " +
        "run_count=run_count+1," +
        "success_count=success_count+excluded.success_count," +
        "error_count=error_count+excluded.error_count," +
        "total_duration_ms=total_duration_ms+excluded.total_duration_ms," +
        "max_duration_ms=MAX(max_duration_ms,excluded.max_duration_ms)," +
        "total_actions=total_actions+excluded.total_actions," +
        "updated_at=excluded.updated_at"
      ).bind(
        new Date(Math.floor(nowMs / 60_000) * 60_000).toISOString(),
        key, failed ? 0 : 1, failed ? 1 : 0, durationMs, durationMs, actionCount, now
      ),
      database.prepare(
        "INSERT INTO kuro_ai_runtime_events(" +
        "event_id,game_id,event_type,status,duration_ms,action_count,error_code,created_at" +
        ") VALUES(?,?,?,?,?,?,?,?)"
      ).bind(
        crypto.randomUUID(), key, failed ? "ai_run_error" : "ai_run_success",
        failed ? "error" : "ok", durationMs, actionCount, errorCode, now
      )
    ];
    if (typeof database.batch === "function") {
      await database.batch(statements);
    } else {
      await Promise.all(statements.map(statement => statement.run()));
    }
    return true;
  } catch (_) {
    // Monitoring failures must never interrupt real game turns.
    return false;
  }
}

/** Return true only while the recorded per-game cooldown is active. */
export async function isKuroAiCircuitOpen(database, gameId, now = Date.now()) {
  const key = String(gameId || "");
  if (!database || !ALLOWED_GAME_IDS.has(key)) return false;
  try {
    const row = await database.prepare(
      "SELECT consecutive_errors,circuit_open_until FROM kuro_ai_runtime_metrics WHERE game_id=? LIMIT 1"
    ).bind(key).first();
    const until = Date.parse(row?.circuit_open_until || "");
    return Number(row?.consecutive_errors || 0) >= ERROR_LIMIT &&
      Number.isFinite(until) && until > Number(now);
  } catch (_) {
    return false;
  }
}

export const KURO_AI_CIRCUIT_ERROR_LIMIT = ERROR_LIMIT;
export const KURO_AI_CIRCUIT_COOLDOWN_MS = CIRCUIT_COOLDOWN_MS;


/** Retain live events for 7 days and chart rollups for 8 days. Safe to call from the minute cron. */
export async function cleanupKuroAiMonitorTelemetry(database, now = Date.now()) {
  if (!database) return { events: 0, rollups: 0 };
  const eventCutoff = new Date(Number(now) - 7 * 24 * 60 * 60 * 1000).toISOString();
  const rollupCutoff = new Date(Number(now) - 8 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const [events, rollups] = await Promise.all([
      database.prepare("DELETE FROM kuro_ai_runtime_events WHERE created_at<?").bind(eventCutoff).run(),
      database.prepare("DELETE FROM kuro_ai_runtime_minute_rollups WHERE bucket_start<?").bind(rollupCutoff).run()
    ]);
    return {
      events: Math.max(0, Number(events?.meta?.changes || 0)),
      rollups: Math.max(0, Number(rollups?.meta?.changes || 0))
    };
  } catch (_) {
    return { events: 0, rollups: 0 };
  }
}
