import { handleKuroD1AdminCheck } from "../kuro-security-d1.js";
import { getKuroAiGameSettings, readKuroAiRuntimeSettings } from "./runtime-config.mjs";

const SEVENS_GAME_ID = "4ccccb72-d5db-4098-a7d4-1c28a0755e7b";
const DAIFUGO_GAME_ID = "2eb37847-1b7e-43e4-ad98-901d5b830ac4";
const SUPPORTED_QUEUE_GAMES = new Set([SEVENS_GAME_ID, DAIFUGO_GAME_ID]);
const DIFFICULTIES = new Set(["easy", "normal", "hard", "expert"]);
const ALLOWED_ORIGINS = new Set(["https://kurolab.cc.cd", "https://admin.kurolab.cc.cd"]);
const MAX_RELEASE_COUNT = 1000;
const RELEASE_PROFILE_TYPES = new Set(["test", "permanent"]);
const RELEASE_PROFILE_DEFAULTS = Object.freeze({
  test: Object.freeze({ profileType: "test", gameId: SEVENS_GAME_ID, count: 10, difficulty: "normal", allowAiOnly: false }),
  permanent: Object.freeze({ profileType: "permanent", gameId: SEVENS_GAME_ID, count: 10, difficulty: "normal", allowAiOnly: false, poolEnabled: false })
});

function normalizeReleaseProfile(profileType, input = {}) {
  const type = RELEASE_PROFILE_TYPES.has(profileType) ? profileType : "test";
  const fallback = RELEASE_PROFILE_DEFAULTS[type];
  const gameId = SUPPORTED_QUEUE_GAMES.has(String(input.gameId || "")) ? String(input.gameId) : fallback.gameId;
  const countValue = Math.floor(Number(input.count ?? fallback.count));
  const count = Number.isSafeInteger(countValue) ? Math.max(1, Math.min(MAX_RELEASE_COUNT, countValue)) : fallback.count;
  const difficulty = DIFFICULTIES.has(input.difficulty) ? input.difficulty : fallback.difficulty;
  return { profileType: type, gameId, count, difficulty, allowAiOnly: input.allowAiOnly === true, poolEnabled: type === "permanent" && input.poolEnabled === true };
}

async function readPermanentPools(database) {
  const result = await database.prepare(
    "SELECT s.game_id,s.pool_enabled,s.target_count,s.difficulty,s.allow_ai_only,s.updated_at,s.updated_by," +
    "COALESCE(SUM(CASE WHEN b.status='waiting' THEN 1 ELSE 0 END),0) AS waiting_count," +
    "COALESCE(SUM(CASE WHEN b.status='matched' THEN 1 ELSE 0 END),0) AS matched_count," +
    "COALESCE(SUM(CASE WHEN b.status='playing' THEN 1 ELSE 0 END),0) AS playing_count " +
    "FROM kuro_ai_permanent_pool_settings s " +
    "LEFT JOIN kuro_ai_release_jobs j ON j.game_id=s.game_id AND j.test_mode=0 " +
    "AND j.created_by='permanent-pool' AND j.status IN ('active','paused') " +
    "LEFT JOIN kuro_ai_release_bots b ON b.job_id=j.id AND b.game_id=s.game_id " +
    "GROUP BY s.game_id ORDER BY s.game_id"
  ).all();
  return (Array.isArray(result?.results) ? result.results : []).map(row => {
    const waiting = Number(row.waiting_count || 0);
    const matched = Number(row.matched_count || 0);
    const playing = Number(row.playing_count || 0);
    return {
      gameId: String(row.game_id),
      poolEnabled: Number(row.pool_enabled) === 1,
      targetCount: Number(row.target_count || 0),
      difficulty: String(row.difficulty || "normal"),
      allowAiOnly: Number(row.allow_ai_only) === 1,
      counts: { waiting, matched, playing, total: waiting + matched + playing },
      updatedAt: row.updated_at || null,
      updatedBy: row.updated_by || null
    };
  });
}

async function readReleaseProfiles(database) {
  const defaults = Object.values(RELEASE_PROFILE_DEFAULTS).map(profile => ({ ...profile }));
  const [testResult, poolResult] = await Promise.all([
    database.prepare(
      "SELECT profile_type,game_id,release_count,difficulty,allow_ai_only,updated_at,updated_by FROM kuro_ai_release_profiles WHERE profile_type='test' LIMIT 1"
    ).first(),
    database.prepare(
      "SELECT game_id,pool_enabled,target_count,difficulty,allow_ai_only,updated_at,updated_by " +
      "FROM kuro_ai_permanent_pool_settings ORDER BY updated_at DESC,game_id ASC LIMIT 1"
    ).first()
  ]);
  const test = testResult ? {
    ...normalizeReleaseProfile("test", {
      gameId: testResult.game_id,
      count: testResult.release_count,
      difficulty: testResult.difficulty,
      allowAiOnly: Number(testResult.allow_ai_only) === 1
    }),
    updatedAt: testResult.updated_at || null,
    updatedBy: testResult.updated_by || null
  } : defaults.find(profile => profile.profileType === "test");
  const permanent = poolResult ? {
    ...normalizeReleaseProfile("permanent", {
      gameId: poolResult.game_id,
      count: poolResult.target_count,
      difficulty: poolResult.difficulty,
      allowAiOnly: Number(poolResult.allow_ai_only) === 1,
      poolEnabled: Number(poolResult.pool_enabled) === 1
    }),
    updatedAt: poolResult.updated_at || null,
    updatedBy: poolResult.updated_by || null
  } : defaults.find(profile => profile.profileType === "permanent");
  return [test, permanent];
}

function reply(data, status = 200, origin = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(data), { status, headers });
}

function syntheticAiId() {
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(-12);
  return "00000000-0000-4000-8000-" + suffix;
}

async function requireAdmin(request, env, checkAdmin) {
  const headers = new Headers(request.headers);
  headers.delete("Origin");
  const response = await checkAdmin(new Request(request.url, { method: "GET", headers }), env);
  const auth = await response.json().catch(() => ({}));
  if (!response.ok || auth?.isAdmin !== true) {
    return { response: reply({ error: auth?.error || "管理者権限が必要です。" }, response.status || 403) };
  }
  return { auth };
}

async function readJobs(database) {
  const rows = await database.prepare(
    "SELECT j.id,j.game_id,j.requested_count,j.difficulty,j.test_mode,COALESCE(MAX(o.allow_ai_only),0) AS allow_ai_only,j.status,j.created_at,j.updated_at,j.stopped_at," +
    "SUM(CASE WHEN b.status='waiting' THEN 1 ELSE 0 END) AS waiting_count," +
    "SUM(CASE WHEN b.status='matched' THEN 1 ELSE 0 END) AS matched_count," +
    "SUM(CASE WHEN b.status='playing' THEN 1 ELSE 0 END) AS playing_count," +
    "SUM(CASE WHEN b.status='completed' THEN 1 ELSE 0 END) AS completed_count," +
    "SUM(CASE WHEN b.status='stopped' THEN 1 ELSE 0 END) AS stopped_count," +
    "SUM(CASE WHEN b.status='failed' THEN 1 ELSE 0 END) AS failed_count " +
    "FROM kuro_ai_release_jobs j LEFT JOIN kuro_ai_release_bots b ON b.job_id=j.id " +
    "LEFT JOIN kuro_ai_release_job_options o ON o.job_id=j.id " +
    "GROUP BY j.id ORDER BY j.created_at DESC LIMIT 30"
  ).all();
  return (Array.isArray(rows?.results) ? rows.results : []).map(row => ({
    id: String(row.id),
    gameId: String(row.game_id),
    requestedCount: Number(row.requested_count || 0),
    difficulty: String(row.difficulty || "normal"),
    testMode: Number(row.test_mode) === 1,
    profileType: Number(row.test_mode) === 1 ? "test" : "permanent",
    allowAiOnly: Number(row.allow_ai_only) === 1,
    status: String(row.status || "unknown"),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    stoppedAt: row.stopped_at || null,
    counts: {
      waiting: Number(row.waiting_count || 0),
      matched: Number(row.matched_count || 0),
      playing: Number(row.playing_count || 0),
      completed: Number(row.completed_count || 0),
      stopped: Number(row.stopped_count || 0),
      failed: Number(row.failed_count || 0)
    }
  }));
}

async function readMatches(database) {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const roomRows = await database.prepare(
    "SELECT DISTINCT r.id,r.game_id,r.status,r.player_count,r.max_players,r.created_at,r.game_data,r.game_data_updated_at " +
    "FROM game_online_rooms r JOIN kuro_ai_release_bots b ON b.game_id=r.game_id AND b.room_id=r.id " +
    "WHERE b.status IN ('matched','playing','completed','failed') AND r.created_at>=? " +
    "ORDER BY r.created_at DESC LIMIT 60"
  ).bind(cutoff).all();
  const rooms = Array.isArray(roomRows?.results) ? roomRows.results : [];
  const matches = [];
  for (const room of rooms) {
    const membersResult = await database.prepare(
      "SELECT m.user_id,p.username,p.display_name FROM game_online_room_members m " +
      "LEFT JOIN profiles p ON p.id=m.user_id WHERE m.room_id=? ORDER BY m.joined_at,m.user_id"
    ).bind(String(room.id)).all();
    const members = (Array.isArray(membersResult?.results) ? membersResult.results : []).map(member => ({
      id: String(member.user_id),
      name: String(member.display_name || member.username || "プレイヤー").slice(0, 48),
      isAi: String(member.user_id).startsWith("00000000-0000-4000-8000-"),
    }));
    const isSevens = String(room.game_id) === SEVENS_GAME_ID;
    const sessionTable = isSevens ? "game_sevens_private_sessions" : "game_daifugo_private_sessions";
    const sessionResult = await database.prepare(
      "SELECT session_state,version,updated_at FROM " + sessionTable + " WHERE room_id=? AND game_id=? LIMIT 1"
    ).bind(String(room.id), String(room.game_id)).first();
    let state = null;
    if (sessionResult?.session_state) {
      try {
        const parsed = typeof sessionResult.session_state === "string"
          ? JSON.parse(sessionResult.session_state) : sessionResult.session_state;
        // Only the public game state is returned. Private hands and other secrets remain server-side.
        state = parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed.public && typeof parsed.public === "object" ? parsed.public : null)
          : null;
      } catch (_) { state = null; }
    }
    const gameData = (() => {
      try {
        const parsed = typeof room.game_data === "string" ? JSON.parse(room.game_data) : room.game_data;
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (_) { return {}; }
    })();
    const start = Date.parse(room.created_at || "");
    matches.push({
      roomId: String(room.id),
      gameId: String(room.game_id),
      gameName: room.game_id === SEVENS_GAME_ID ? "七ならべ" : room.game_id === DAIFUGO_GAME_ID ? "大富豪" : "その他",
      roomStatus: String(room.status || "unknown"),
      phase: String(state?.phase || gameData.phase || room.status || "waiting"),
      playerCount: Math.max(0, Number(room.player_count || members.length)),
      maxPlayers: Math.max(0, Number(room.max_players || 4)),
      aiCount: members.filter(member => member.isAi).length,
      createdAt: room.created_at || null,
      updatedAt: sessionResult?.updated_at || room.game_data_updated_at || null,
      elapsedSeconds: Number.isFinite(start) ? Math.max(0, Math.floor((Date.now() - start) / 1000)) : null,
      members,
      version: Number(sessionResult?.version || 0),
      publicState: state,
    });
  }
  return matches;
}


async function clearCompletedMatches(database) {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const candidates = await database.prepare(
    "SELECT DISTINCT r.id,r.game_id,r.status,r.expires_at,b.status AS bot_status " +
    "FROM game_online_rooms r JOIN kuro_ai_release_bots b ON b.game_id=r.game_id AND b.room_id=r.id " +
    "WHERE r.game_id IN (?,?) AND r.created_at>=? AND b.status IN ('matched','playing','completed','failed') " +
    "ORDER BY r.created_at ASC LIMIT 500"
  ).bind(SEVENS_GAME_ID, DAIFUGO_GAME_ID, cutoff).all();
  const rows = Array.isArray(candidates?.results) ? candidates.results : [];
  const terminal = new Set(["closed", "finished", "cancelled", "expired"]);
  const remove = [];
  for (const row of rows) {
    let isFinished = terminal.has(String(row.status || "").toLowerCase()) ||
      row.bot_status === "completed" ||
      (row.expires_at && Date.parse(row.expires_at) <= Date.now());
    if (!isFinished) {
      const sessionTable = String(row.game_id) === SEVENS_GAME_ID
        ? "game_sevens_private_sessions" : "game_daifugo_private_sessions";
      const session = await database.prepare(
        "SELECT session_state FROM " + sessionTable + " WHERE room_id=? AND game_id=? LIMIT 1"
      ).bind(String(row.id), String(row.game_id)).first();
      try {
        const parsed = JSON.parse(session?.session_state || "{}");
        const phase = String(parsed?.public?.phase || parsed?.phase || "").toLowerCase();
        isFinished = ["finished", "complete", "completed", "ended", "results", "game_over"].includes(phase);
      } catch (_) {}
    }
    if (isFinished) remove.push({ id: String(row.id), gameId: String(row.game_id) });
  }
  for (let offset = 0; offset < remove.length; offset += 25) {
    const chunk = remove.slice(offset, offset + 25);
    const statements = [];
    for (const room of chunk) {
      statements.push(
        database.prepare("DELETE FROM game_sevens_private_sessions WHERE room_id=? AND game_id=?").bind(room.id, room.gameId),
        database.prepare("DELETE FROM game_daifugo_private_sessions WHERE room_id=? AND game_id=?").bind(room.id, room.gameId),
        database.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=?").bind(room.id),
        database.prepare("DELETE FROM game_daifugo_room_ready WHERE room_id=?").bind(room.id),
        database.prepare("DELETE FROM kuro_ai_active_rooms WHERE game_id=? AND room_id=?").bind(room.gameId, room.id),
        database.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND room_id=?").bind(room.gameId, room.id),
        database.prepare("DELETE FROM game_online_room_members WHERE room_id=?").bind(room.id),
        database.prepare("DELETE FROM game_online_rooms WHERE id=? AND game_id=?").bind(room.id, room.gameId)
      );
    }
    await database.batch(statements);
  }
  return remove.length;
}

export async function handleKuroAiAdminRelease(request, env, deps = {}) {
  const origin = request.headers.get("Origin");
  const respond = (data, status = 200) => reply(data, status, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return respond({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Vary": "Origin"
    } });
  }
  if (!["GET", "POST"].includes(request.method)) return respond({ error: "Method not allowed" }, 405);

  const authResult = await requireAdmin(request, env, deps.checkAdmin || handleKuroD1AdminCheck);
  if (authResult.response) return authResult.response;
  const database = env?.KURO_GAME_ONLINE_DB;
  if (!database) return respond({ error: "オンライン対戦D1に接続できません。" }, 503);

  if (request.method === "GET") {
    try {
      if (new URL(request.url).searchParams.get("view") === "matches") {
        return respond({ ok: true, matches: await readMatches(database), checkedAt: new Date().toISOString() });
      }
      const [jobs, profiles, pools] = await Promise.all([
        readJobs(database), readReleaseProfiles(database), readPermanentPools(database)
      ]);
      return respond({ ok: true, jobs, profiles, pools, checkedAt: new Date().toISOString() });
    } catch (error) {
      return respond({ error: "AI放出状況を読み込めません。", detail: String(error?.message || error).slice(0, 160) }, 503);
    }
  }

  let body;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 12000) return respond({ error: "request_too_large" }, 413);
    body = JSON.parse(raw || "null");
  } catch (_) {
    return respond({ error: "invalid_json" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return respond({ error: "invalid_request" }, 400);

  const action = String(body.action || "create");
  const actor = String(authResult.auth.userId || authResult.auth.user?.id || "admin").slice(0, 128);
  const now = new Date().toISOString();

  if (action === "save_profile") {
    const profileType = String(body.profileType || "");
    if (!RELEASE_PROFILE_TYPES.has(profileType)) {
      return respond({ error: "profileTypeはtestまたはpermanentを指定してください。" }, 400);
    }
    const gameId = String(body.gameId || "");
    if (!SUPPORTED_QUEUE_GAMES.has(gameId)) {
      return respond({ error: "七ならべまたは大富豪を選択してください。" }, 400);
    }
    const count = Math.floor(Number(body.count));
    if (!Number.isSafeInteger(count) || count < 1 || count > MAX_RELEASE_COUNT) {
      return respond({ error: profileType === "permanent" ? "プール目標総数は1〜1000体で指定してください。" : "テストAI投入数は1〜1000体で指定してください。" }, 400);
    }
    const profile = normalizeReleaseProfile(profileType, body);
    try {
      if (profile.profileType === "permanent") {
        // A permanent AI is a per-game managed pool, not a release profile or one-off job.
        await database.prepare(
          "INSERT INTO kuro_ai_permanent_pool_settings(game_id,pool_enabled,target_count,difficulty,allow_ai_only,updated_at,updated_by) " +
          "VALUES(?,?,?,?,?,?,?) ON CONFLICT(game_id) DO UPDATE SET " +
          "pool_enabled=excluded.pool_enabled,target_count=excluded.target_count,difficulty=excluded.difficulty," +
          "allow_ai_only=excluded.allow_ai_only,updated_at=excluded.updated_at,updated_by=excluded.updated_by"
        ).bind(profile.gameId, profile.poolEnabled ? 1 : 0, profile.count, profile.difficulty, profile.allowAiOnly ? 1 : 0, now, actor).run();
      } else {
        await database.prepare(
          "INSERT INTO kuro_ai_release_profiles(profile_type,game_id,release_count,difficulty,allow_ai_only,updated_at,updated_by) " +
          "VALUES(?,?,?,?,?,?,?) ON CONFLICT(profile_type) DO UPDATE SET " +
          "game_id=excluded.game_id,release_count=excluded.release_count,difficulty=excluded.difficulty," +
          "allow_ai_only=excluded.allow_ai_only,updated_at=excluded.updated_at,updated_by=excluded.updated_by"
        ).bind(
          profile.profileType, profile.gameId, profile.count, profile.difficulty,
          profile.allowAiOnly ? 1 : 0, now, actor
        ).run();
      }
      return respond({ ok: true, profile: { ...profile, updatedAt: now, updatedBy: actor } });
    } catch (error) {
      return respond({ error: "AI放出設定を保存できませんでした。", detail: String(error?.message || error).slice(0, 140) }, 503);
    }
  }

  if (action === "clear_completed_matches") {
    try {
      const deleted = await clearCompletedMatches(database);
      return respond({ ok: true, deleted, jobs: await readJobs(database) });
    } catch (error) {
      return respond({ error: "終了済みAI試合を削除できませんでした。", detail: String(error?.message || error).slice(0, 160) }, 503);
    }
  }

  if (action === "stop" || action === "pause" || action === "resume") {
    const jobId = String(body.jobId || "");
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) return respond({ error: "invalid_job_id" }, 400);
    const job = await database.prepare("SELECT id,status,test_mode,created_by FROM kuro_ai_release_jobs WHERE id=? LIMIT 1").bind(jobId).first();
    if (!job) return respond({ error: "release_job_not_found" }, 404);
    if (Number(job.test_mode) !== 1) return respond({ error: "常備AIはプール設定から一括管理してください。個別ジョブ操作はできません。" }, 409);
    if (action === "resume" && Number(job.test_mode) === 1) {
      try {
        const runtime = await readKuroAiRuntimeSettings(database, env);
        if (runtime.testReleaseEnabled !== true) {
          return respond({ error: "テストAIボットは停止中です。AI運用設定でテストAIの再開を許可してください。", code: "test_release_disabled" }, 409);
        }
      } catch (error) {
        return respond({ error: "テストAIの稼働設定を確認できません。", detail: String(error?.message || error).slice(0, 120) }, 503);
      }
    }
    const nextStatus = action === "stop" ? "stopped" : action === "pause" ? "paused" : "active";
    try {
      if (action === "stop") {
        await database.batch([
          database.prepare("UPDATE kuro_ai_release_jobs SET status=?,updated_at=?,stopped_at=? WHERE id=?")
            .bind(nextStatus, now, now, jobId),
          database.prepare(
            "DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND status='waiting' " +
            "AND user_id IN (SELECT user_id FROM kuro_ai_release_bots WHERE job_id=? AND status='waiting')"
          ).bind(String(job.game_id), jobId),
          database.prepare(
            "UPDATE kuro_ai_release_bots SET status='stopped',updated_at=? WHERE job_id=? AND status='waiting'"
          ).bind(now, jobId)
        ]);
      } else {
        await database.prepare(
          "UPDATE kuro_ai_release_jobs SET status=?,updated_at=? WHERE id=?"
        ).bind(nextStatus, now, jobId).run();
      }
      return respond({ ok: true, jobId, status: nextStatus, jobs: await readJobs(database) });
    } catch (error) {
      return respond({ error: "AI放出ジョブを更新できませんでした。", detail: String(error?.message || error).slice(0, 160) }, 503);
    }
  }

  if (action !== "create") return respond({ error: "unsupported_action" }, 400);
  if (String(body.profileType || "") === "permanent" || body.testMode === false) {
    return respond({ error: "常備AIは手動放出できません。常備AIプール設定を使用してください。" }, 409);
  }
  const gameId = String(body.gameId || "");
  if (!SUPPORTED_QUEUE_GAMES.has(gameId)) {
    return respond({ error: "このゲームのAIマッチング放出はまだ対応していません。七ならべ・大富豪を選択してください。" }, 400);
  }
  const requestedCount = Math.floor(Number(body.count));
  if (!Number.isSafeInteger(requestedCount) || requestedCount < 1 || requestedCount > MAX_RELEASE_COUNT) {
    return respond({ error: "放出数は1〜1000体で指定してください。" }, 400);
  }
  const difficulty = DIFFICULTIES.has(body.difficulty) ? body.difficulty : "normal";
  const requestedProfileType = String(body.profileType || "");
  // Legacy callers keep their prior test-mode default. New Admin forms send an explicit profile type.
  const profileType = RELEASE_PROFILE_TYPES.has(requestedProfileType)
    ? requestedProfileType
    : (body.testMode === false ? "permanent" : "test");
  const testMode = profileType === "test";
  const allowAiOnly = body.allowAiOnly === true;
  let settings;
  try { settings = await readKuroAiRuntimeSettings(database, env); }
  catch (error) { return respond({ error: "AI運用設定を読み込めません。", detail: String(error?.message || error).slice(0, 120) }, 503); }
  const gameSettings = getKuroAiGameSettings(settings, gameId);
  if (gameSettings.enabled !== true) return respond({ error: "AI全体または対象ゲームの稼働がOFFです。" }, 409);
  if (testMode && settings.testReleaseEnabled !== true) {
    return respond({
      error: "テストAIボットの放出は停止中です。AI運用設定でテストAIの稼働を明示的にONにしてください。",
      code: "test_release_disabled"
    }, 409);
  }
  const seats = [SEVENS_GAME_ID, DAIFUGO_GAME_ID].includes(gameId) ? 4 : 1;
  if (gameSettings.maxAiPerRoom < 1) return respond({ error: "このゲームの1試合AI上限が0です。" }, 409);
  if (allowAiOnly && gameSettings.maxAiPerRoom < 2) return respond({ error: "AI同士の試合には、1試合のAI上限を2体以上に設定してください。" }, 409);

  const jobId = crypto.randomUUID();
  const statements = [
    database.prepare(
      "INSERT INTO kuro_ai_release_jobs(id,game_id,requested_count,difficulty,test_mode,status,created_by,created_at,updated_at) " +
      "VALUES(?,?,?,?,?,'active',?,?,?)"
    ).bind(jobId, gameId, requestedCount, difficulty, testMode ? 1 : 0, actor, now, now),
    database.prepare(
      "INSERT INTO kuro_ai_release_job_options(job_id,allow_ai_only) VALUES(?,?)"
    ).bind(jobId, allowAiOnly ? 1 : 0)
  ];
  const bots = [];
  for (let index = 0; index < requestedCount; index++) {
    const userId = syntheticAiId();
    const label = "KURO AI " + userId.slice(-4).toUpperCase();
    const username = "kuro_ai_" + userId.slice(-12);
    bots.push({ userId, label, username });
  }

  try {
    await database.batch(statements);
    for (let offset = 0; offset < bots.length; offset += 25) {
      const chunk = bots.slice(offset, offset + 25);
      const batch = [];
      for (const bot of chunk) {
        batch.push(database.prepare(
          "INSERT INTO profiles(id,username,display_name,bio,avatar_url,created_at,updated_at,official_follow_initialized,kuro_id) " +
          "VALUES(?,?,?, ?,NULL,?,?,1,?)"
        ).bind(bot.userId, bot.username, bot.label, testMode ? "KURO GAMESの試運転用システムAI" : "KURO GAMESのシステムAI",
          now, now, "KAI-" + bot.userId.slice(-6).toUpperCase()));
        batch.push(database.prepare(
          "INSERT INTO kuro_ai_release_bots(user_id,job_id,game_id,status,difficulty,test_mode,created_at,updated_at) " +
          "VALUES(?,?,?,'waiting',?,?,?,?)"
        ).bind(bot.userId, jobId, gameId, difficulty, testMode ? 1 : 0, now, now));
        batch.push(database.prepare(
          "INSERT INTO kuro_d1_matchmaking_queue(game_id,user_id,status,room_id,created_at,last_seen_at,matched_at,match_rule,acknowledged_at) " +
          "VALUES(?,?,'waiting',NULL,?,?,NULL,'official',NULL)"
        ).bind(gameId, bot.userId, now, now));
      }
      await database.batch(batch);
    }
    return respond({
      ok: true,
      jobId,
      gameId,
      count: requestedCount,
      difficulty,
      testMode,
      profileType,
      allowAiOnly,
      maxAiPerRoom: Math.min(seats, gameSettings.maxAiPerRoom),
      jobs: await readJobs(database)
    });
  } catch (error) {
    await database.batch([
      database.prepare("UPDATE kuro_ai_release_jobs SET status='failed',updated_at=? WHERE id=?").bind(now, jobId),
      database.prepare(
        "DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND status='waiting' " +
        "AND user_id IN (SELECT user_id FROM kuro_ai_release_bots WHERE job_id=? AND status='waiting')"
      ).bind(gameId, jobId),
      database.prepare("UPDATE kuro_ai_release_bots SET status='failed',updated_at=? WHERE job_id=?").bind(now, jobId)
    ]).catch(() => {});
    return respond({ error: "AIをマッチング待機キューへ放出できませんでした。", detail: String(error?.message || error).slice(0, 180) }, 503);
  }
}
