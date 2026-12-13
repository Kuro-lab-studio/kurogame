import { handleKuroD1AdminCheck } from "../kuro-security-d1.js";
import { runKuroD1SevensGameAction } from "../kuro-sevens-game-d1.js";
import { runKuroD1DaifugoGameAction } from "../kuro-daifugo-game-d1.js";
import { runKuroAiD1TurnLoop } from "./d1-runner.mjs";
import { adaptUnoSnapshot, chooseUnoAction, createSeededRandom, normalizeStrategyVersion } from "./index.mjs";
import { UNON_RULES } from "../online-room-worker.js";

const UNON_GAME_ID = "faa155cb-2143-4361-9a96-dc759d334e46";
const SEVENS_GAME_ID = "4ccccb72-d5db-4098-a7d4-1c28a0755e7b";
const DAIFUGO_GAME_ID = "2eb37847-1b7e-43e4-ad98-901d5b830ac4";
const GAME_NAMES = Object.freeze({ [UNON_GAME_ID]: "UNON", [SEVENS_GAME_ID]: "七ならべ", [DAIFUGO_GAME_ID]: "大富豪" });
const GAME_ACTIONS = Object.freeze({
  [SEVENS_GAME_ID]: { start: "sevens_game_start", state: "sevens_game_state", submit: "sevens_game_action" },
  [DAIFUGO_GAME_ID]: { start: "daifugo_start", state: "daifugo_state", submit: "daifugo_action" }
});
const DIFFICULTIES = new Set(["easy", "normal", "hard", "expert"]);
const ALLOWED_ORIGINS = new Set(["https://kurolab.cc.cd", "https://admin.kurolab.cc.cd"]);
const MAX_GAMES = 500;
const MAX_ACTIONS_PER_SLICE = 24;
const TABLE_MAP = Object.freeze({
  game_online_rooms: "kuro_ai_lab_rooms",
  game_online_room_members: "kuro_ai_lab_room_members",
  profiles: "kuro_ai_lab_profiles",
  game_sevens_private_sessions: "kuro_ai_lab_sevens_sessions",
  game_sevens_room_votes: "kuro_ai_lab_sevens_votes",
  kuro_d1_matchmaking_queue: "kuro_ai_lab_queue",
  game_daifugo_private_sessions: "kuro_ai_lab_daifugo_sessions",
  game_daifugo_room_ready: "kuro_ai_lab_daifugo_ready",
  game_daifugo_action_receipts: "kuro_ai_lab_daifugo_receipts"
});

function safeJson(value, fallback = {}) {
  if (value && typeof value === "object") return value;
  if (typeof value !== "string" || !value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch (_) { return fallback; }
}
function response(data, status = 200, origin = null) {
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
async function requireAdmin(request, env, checkAdmin) {
  const headers = new Headers(request.headers);
  headers.delete("Origin");
  const authResponse = await checkAdmin(new Request(request.url, { method: "GET", headers }), env);
  const auth = await authResponse.json().catch(() => ({}));
  if (!authResponse.ok || auth?.isAdmin !== true) {
    return { response: response({ error: auth?.error || "管理者権限が必要です。" }, authResponse.status || 403) };
  }
  return { auth };
}
function text(value, fallback, max = 80) {
  const result = String(value ?? "").trim().slice(0, max);
  return result || fallback;
}
function randomRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("");
}
function mappedSql(sql) {
  return String(sql).replace(/\b(game_online_rooms|game_online_room_members|profiles|game_sevens_private_sessions|game_sevens_room_votes|kuro_d1_matchmaking_queue|game_daifugo_private_sessions|game_daifugo_room_ready|game_daifugo_action_receipts)\b/g, name => TABLE_MAP[name]);
}

/** Route the existing authoritative game reducers to the isolated AI LAB tables. */
export function createKuroAiLabDatabase(database) {
  if (!database || typeof database.prepare !== "function" || typeof database.batch !== "function") {
    throw new TypeError("AI LAB D1 database is unavailable");
  }
  return {
    prepare(sql) { return database.prepare(mappedSql(sql)); },
    batch(statements) { return database.batch(statements); }
  };
}
function normalizeAgents(input) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 4) {
    throw new TypeError("参加AIは2〜4体にしてください。");
  }
  return input.map((agent, index) => {
    const value = typeof agent === "string" ? { name: agent } : (agent || {});
    const difficulty = DIFFICULTIES.has(String(value.difficulty || "normal")) ? String(value.difficulty || "normal") : "normal";
    return {
      name: text(value.name, "AI " + (index + 1), 32),
      difficulty,
      version: normalizeStrategyVersion(value.version)
    };
  });
}
function normalizeRules(gameId, input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  if (gameId === UNON_GAME_ID) return { ruleMode: source.ruleMode === "local" ? "local" : "official" };
  if (gameId === DAIFUGO_GAME_ID) {
    return {
      revolution: source.revolution === true,
      eight: source.eight === true,
      joker: source.joker !== false,
      spade3: source.spade3 === true
    };
  }
  return {};
}
async function logEvent(database, experimentId, eventType, payload = {}, matchId = null) {
  await database.prepare(
    "INSERT INTO kuro_ai_lab_events(id,experiment_id,match_id,event_type,payload_json,created_at) VALUES(?,?,?,?,?,?)"
  ).bind(crypto.randomUUID(), experimentId, matchId, eventType, JSON.stringify(payload), new Date().toISOString()).run();
}
function gameAction(database, gameId, userId, action, body) {
  return gameId === SEVENS_GAME_ID
    ? runKuroD1SevensGameAction(database, userId, action, body)
    : runKuroD1DaifugoGameAction(database, userId, action, body);
}
async function createSandboxRoom(database, labDb, experiment, match, leaseOwner) {
  const agentConfigs = safeJson(experiment.agents_json, []);
  const baseAgents = normalizeAgents(agentConfigs);
  // Rotate seats between repeated runs to reduce first-seat bias in head-to-head comparisons.
  const rotation = baseAgents.length ? (Math.max(0, Number(match.match_index || 1) - 1) % baseAgents.length) : 0;
  const agents = baseAgents.slice(rotation).concat(baseAgents.slice(0, rotation));
  const agentIds = agents.map(() => crypto.randomUUID());
  const roomId = crypto.randomUUID();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const rules = normalizeRules(experiment.game_id, safeJson(experiment.rules_json, {}));
  const statements = [
    database.prepare(
      "UPDATE kuro_ai_lab_matches SET room_id=?,agent_ids_json=?,status='running',lease_owner=?,lease_until=?,updated_at=? WHERE id=?"
    ).bind(roomId, JSON.stringify(agentIds), leaseOwner, new Date(Date.now() + 120000).toISOString(), now, match.id),
    labDb.prepare(
      "INSERT INTO game_online_rooms(id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at,game_data) VALUES(?,?,?,?,?,?, 'waiting',?,?,?)"
    ).bind(roomId, experiment.game_id, randomRoomCode(), agentIds[0], agents.length, agents.length, now, expiresAt,
      experiment.game_id === DAIFUGO_GAME_ID ? JSON.stringify({ kind: "daifugo-random-match", phase: "started", rules }) : null)
  ];
  for (let i = 0; i < agents.length; i++) {
    const id = agentIds[i];
    const agent = agents[i];
    const suffix = id.replace(/-/g, "").slice(-8).toUpperCase();
    statements.push(labDb.prepare(
      "INSERT INTO profiles(id,username,display_name,bio,avatar_url,created_at,updated_at,official_follow_initialized,kuro_id) VALUES(?,?,?, ?,NULL,?,?,1,?)"
    ).bind(id, "kuro_ai_lab_" + id.slice(-12), agent.name, "KURO AI LAB実験専用エージェント", now, now, "LAB-" + suffix));
    statements.push(labDb.prepare(
      "INSERT INTO game_online_room_members(room_id,user_id,joined_at,last_seen_at) VALUES(?,?,?,?)"
    ).bind(roomId, id, now, now));
    if (experiment.game_id === SEVENS_GAME_ID) {
      statements.push(labDb.prepare(
        "INSERT INTO game_sevens_room_votes(room_id,user_id,ready,start_vote,updated_at) VALUES(?,?,1,1,?)"
      ).bind(roomId, id, now));
    } else {
      statements.push(labDb.prepare(
        "INSERT INTO game_daifugo_room_ready(room_id,game_id,user_id,is_ready,updated_at) VALUES(?,?,?,1,?)"
      ).bind(roomId, experiment.game_id, id, now));
    }
  }
  await database.batch(statements);
  await gameAction(labDb, experiment.game_id, agentIds[0], GAME_ACTIONS[experiment.game_id].start, { roomId, rules });
  return { roomId, agentIds, agents };
}
async function loadLabSnapshot(labDb, gameId, roomId, playerId) {
  return gameAction(labDb, gameId, playerId, GAME_ACTIONS[gameId].state, { roomId });
}
function actionBody(gameId, roomId, action) {
  if (gameId === SEVENS_GAME_ID) {
    return { roomId, gameAction: action.type, suit: action.suit, rank: action.rank, actionId: crypto.randomUUID() };
  }
  return {
    roomId,
    gameAction: action.type,
    cardIds: Array.isArray(action.cardIds) ? action.cardIds : [],
    actionId: crypto.randomUUID()
  };
}
function resultRanking(gameId, publicState, agents, agentIds, turns) {
  const raw = gameId === SEVENS_GAME_ID
    ? (Array.isArray(publicState?.rankingUserIds) ? publicState.rankingUserIds : [])
    : (Array.isArray(publicState?.finishOrder) ? publicState.finishOrder : []);
  const ids = raw.map(String);
  const complete = agentIds.filter(id => ids.includes(id)).sort((a, b) => ids.indexOf(a) - ids.indexOf(b));
  for (const id of agentIds) if (!complete.includes(id)) complete.push(id);
  const ranking = complete.map((id, index) => {
    const agentIndex = agentIds.indexOf(id);
    return {
      agentId: id,
      name: agents[agentIndex]?.name || "AI",
      difficulty: agents[agentIndex]?.difficulty || "normal",
      version: agents[agentIndex]?.version || "default",
      placement: index + 1
    };
  });
  return {
    gameId,
    gameName: GAME_NAMES[gameId],
    turns,
    winner: ranking[0] || null,
    ranking,
    finishedAt: new Date().toISOString()
  };
}
function rotateLabAgents(agents, matchIndex) {
  const rotation = agents.length ? (Math.max(0, Number(matchIndex || 1) - 1) % agents.length) : 0;
  return agents.slice(rotation).concat(agents.slice(0, rotation));
}

function rankUnonLabGame(game, agents, agentIds, turns, matchIndex) {
  const winnerId = String(game?.result?.winnerId || "");
  const players = Array.isArray(game?.players) ? game.players : [];
  const handPoints = player => (Array.isArray(player?.hand) ? player.hand : [])
    .reduce((sum, card) => sum + Number(UNON_RULES.points(card) || 0), 0);
  const ordered = players.slice().sort((a, b) => {
    if (a.userId === winnerId) return -1;
    if (b.userId === winnerId) return 1;
    return handPoints(a) - handPoints(b) || a.hand.length - b.hand.length ||
      agentIds.indexOf(a.userId) - agentIds.indexOf(b.userId);
  });
  const ranking = ordered.map((player, index) => {
    const agentIndex = agentIds.indexOf(player.userId);
    const agent = agents[agentIndex] || {};
    return {
      agentId: player.userId,
      name: agent.name || player.name || "AI",
      difficulty: agent.difficulty || "normal",
      version: normalizeStrategyVersion(agent.version),
      placement: index + 1,
      remainingCards: Array.isArray(player.hand) ? player.hand.length : 0,
      remainingPoints: handPoints(player),
      score: Number(game?.result?.scores?.[player.userId] || 0)
    };
  });
  return {
    gameId: UNON_GAME_ID,
    gameName: GAME_NAMES[UNON_GAME_ID],
    ruleMode: game.ruleMode === "local" ? "local" : "official",
    matchIndex,
    turns,
    winner: ranking.find(item => item.agentId === winnerId) || null,
    ranking,
    finishedAt: new Date().toISOString()
  };
}

export function simulateKuroAiLabUnonMatch(options = {}) {
  const baseAgents = normalizeAgents(options.agents);
  if (baseAgents.length < 2 || baseAgents.length > 4) throw new TypeError("UNONは2〜4体で実験してください。");
  const matchIndex = Math.max(1, Math.floor(Number(options.matchIndex) || 1));
  const agents = rotateLabAgents(baseAgents, matchIndex);
  const agentIds = agents.map((_, index) => "00000000-0000-4000-8000-" + String(matchIndex).padStart(4, "0") + String(index + 1).padStart(8, "0"));
  const ruleMode = options.ruleMode === "local" ? "local" : "official";
  const seed = String(options.seed || UNON_GAME_ID) + ":" + matchIndex + ":" + ruleMode;
  const rng = createSeededRandom(seed + ":deck");
  const game = UNON_RULES.createGame({
    players: agents.map((agent, index) => ({ userId: agentIds[index], name: agent.name })),
    rng,
    ruleMode
  });
  game.matchId = "kuro-ai-lab-unon-" + matchIndex;
  let turns = 0;
  const maxActions = Math.max(20, Math.min(10000, Math.floor(Number(options.maxActions) || 3000)));
  while (game.phase === "playing" && turns < maxActions) {
    const actorId = String(game.unoPending || game.players[game.turn]?.userId || "");
    const agentIndex = agentIds.indexOf(actorId);
    if (agentIndex < 0) throw new Error("AI_LAB_UNON_UNKNOWN_TURN_OWNER");
    const split = UNON_RULES.split(game);
    const snapshot = {
      public: split.public,
      private: { [actorId]: split.private?.[actorId] },
      version: Number(game.version) || 0
    };
    const state = adaptUnoSnapshot(snapshot, actorId);
    const decisionRandom = createSeededRandom(seed + ":decision:" + game.version + ":" + agentIndex);
    const decision = chooseUnoAction(state, {
      difficulty: agents[agentIndex].difficulty,
      version: agents[agentIndex].version,
      random: decisionRandom
    });
    if (!decision?.action || ["wait", "none"].includes(decision.action.type)) {
      throw new Error("AI_LAB_UNON_NO_ACTION");
    }
    const applied = UNON_RULES.applyAction(game, actorId, decision.action, {
      rng: createSeededRandom(seed + ":engine:" + game.version)
    });
    if (!applied?.ok) throw new Error("AI_LAB_UNON_ACTION_REJECTED:" + String(applied?.code || "unknown"));
    Object.assign(game, applied.state);
    turns++;
  }
  if (game.phase !== "finished") throw new Error("AI_LAB_UNON_TURN_LIMIT");
  return {
    game,
    turns,
    agents,
    agentIds,
    result: rankUnonLabGame(game, agents, agentIds, turns, matchIndex)
  };
}

async function runLabUnonMatchSlice(database, experiment, match, leaseOwner) {
  const baseAgents = normalizeAgents(safeJson(experiment.agents_json, []));
  const matchIndex = Math.max(1, Number(match.match_index) || 1);
  const agents = rotateLabAgents(baseAgents, matchIndex);
  let agentIds = safeJson(match.agent_ids_json, []);
  const storedState = await database.prepare(
    "SELECT state_json FROM kuro_ai_lab_match_states WHERE match_id=? LIMIT 1"
  ).bind(match.id).first();
  let game = safeJson(storedState?.state_json, null);
  const rules = normalizeRules(UNON_GAME_ID, safeJson(experiment.rules_json, {}));
  const seed = UNON_GAME_ID + ":" + matchIndex + ":" + rules.ruleMode;

  if (!game || !Array.isArray(agentIds) || agentIds.length !== agents.length) {
    agentIds = agents.map(() => crypto.randomUUID());
    game = UNON_RULES.createGame({
      players: agents.map((agent, index) => ({ userId: agentIds[index], name: agent.name })),
      rng: createSeededRandom(seed + ":deck"),
      ruleMode: rules.ruleMode
    });
    game.matchId = "kuro-ai-lab-" + match.id;
    const createdAt = new Date().toISOString();
    await database.batch([
      database.prepare(
        "UPDATE kuro_ai_lab_matches SET agent_ids_json=?,status='running',lease_owner=?,lease_until=?,updated_at=? WHERE id=?"
      ).bind(JSON.stringify(agentIds), leaseOwner, new Date(Date.now() + 120000).toISOString(), createdAt, match.id),
      database.prepare(
        "INSERT INTO kuro_ai_lab_match_states(match_id,state_json,updated_at) VALUES(?,?,?) " +
        "ON CONFLICT(match_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at"
      ).bind(match.id, JSON.stringify(game), createdAt)
    ]);
    await logEvent(database, experiment.id, "match_started", {
      matchIndex, game: GAME_NAMES[UNON_GAME_ID], ruleMode: rules.ruleMode
    }, match.id);
  }

  let turns = Number(match.turn_count || 0);
  let progressedThisSlice = 0;
  for (let step = 0; step < MAX_ACTIONS_PER_SLICE; step++) {
    if (step % 4 === 0) {
      const current = await database.prepare(
        "SELECT status FROM kuro_ai_lab_experiments WHERE id=? LIMIT 1"
      ).bind(experiment.id).first();
      if (current?.status !== "running") {
        const matchStatus = current?.status === "stopped" ? "stopped" : "paused";
        const now = new Date().toISOString();
        await database.batch([
          database.prepare(
            "UPDATE kuro_ai_lab_matches SET status=?,turn_count=?,lease_owner=NULL,lease_until=NULL,updated_at=? WHERE id=?"
          ).bind(matchStatus, turns, now, match.id),
          database.prepare(
            "INSERT INTO kuro_ai_lab_match_states(match_id,state_json,updated_at) VALUES(?,?,?) " +
            "ON CONFLICT(match_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at"
          ).bind(match.id, JSON.stringify(game), now)
        ]);
        return { status: matchStatus, turns: progressedThisSlice };
      }
    }
    if (game.phase === "finished") break;
    if (turns >= 3000) throw new Error("AI_LAB_UNON_TURN_LIMIT");
    const actorId = String(game.unoPending || game.players[game.turn]?.userId || "");
    const agentIndex = agentIds.indexOf(actorId);
    if (agentIndex < 0) throw new Error("AI_LAB_UNON_UNKNOWN_TURN_OWNER");
    const split = UNON_RULES.split(game);
    const snapshot = {
      public: split.public,
      private: { [actorId]: split.private?.[actorId] },
      version: Number(game.version) || 0
    };
    const state = adaptUnoSnapshot(snapshot, actorId);
    const decisionRandom = createSeededRandom(seed + ":decision:" + game.version + ":" + agentIndex);
    const decision = chooseUnoAction(state, {
      difficulty: agents[agentIndex].difficulty,
      version: agents[agentIndex].version,
      random: decisionRandom
    });
    if (!decision?.action || ["wait", "none"].includes(decision.action.type)) {
      throw new Error("AI_LAB_UNON_NO_ACTION");
    }
    const applied = UNON_RULES.applyAction(game, actorId, decision.action, {
      rng: createSeededRandom(seed + ":engine:" + game.version)
    });
    if (!applied?.ok) throw new Error("AI_LAB_UNON_ACTION_REJECTED:" + String(applied?.code || "unknown"));
    game = applied.state;
    turns++;
    progressedThisSlice++;
  }

  const now = new Date().toISOString();
  if (game.phase === "finished") {
    const result = rankUnonLabGame(game, agents, agentIds, turns, matchIndex);
    await database.batch([
      database.prepare(
        "UPDATE kuro_ai_lab_matches SET status='completed',turn_count=?,result_json=?,lease_owner=NULL,lease_until=NULL,updated_at=?,finished_at=? WHERE id=?"
      ).bind(turns, JSON.stringify(result), now, now, match.id),
      database.prepare(
        "INSERT INTO kuro_ai_lab_match_states(match_id,state_json,updated_at) VALUES(?,?,?) " +
        "ON CONFLICT(match_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at"
      ).bind(match.id, JSON.stringify(game), now),
      database.prepare(
        "INSERT INTO kuro_ai_lab_events(id,experiment_id,match_id,event_type,payload_json,created_at) VALUES(?,?,?,?,?,?)"
      ).bind(crypto.randomUUID(), experiment.id, match.id, "match_completed", JSON.stringify({
        matchIndex, turns, winner: result.winner?.name || null,
        winnerVersion: result.winner?.version || null
      }), now)
    ]);
    await finishExperimentIfDone(database, experiment.id);
    return { status: "completed", turns: progressedThisSlice, result };
  }

  await database.batch([
    database.prepare(
      "UPDATE kuro_ai_lab_matches SET status='running',turn_count=?,lease_owner=NULL,lease_until=?,updated_at=? WHERE id=?"
    ).bind(turns, new Date(Date.now() + 1000).toISOString(), now, match.id),
    database.prepare(
      "INSERT INTO kuro_ai_lab_match_states(match_id,state_json,updated_at) VALUES(?,?,?) " +
      "ON CONFLICT(match_id) DO UPDATE SET state_json=excluded.state_json,updated_at=excluded.updated_at"
    ).bind(match.id, JSON.stringify(game), now)
  ]);
  return { status: "running", turns: progressedThisSlice };
}
async function finishExperimentIfDone(database, experimentId) {
  const counts = await database.prepare(
    "SELECT COUNT(*) AS total,SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed," +
    "SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed," +
    "SUM(CASE WHEN status IN ('queued','running','paused') THEN 1 ELSE 0 END) AS active " +
    "FROM kuro_ai_lab_matches WHERE experiment_id=?"
  ).bind(experimentId).first();
  if (Number(counts?.active || 0) > 0) return;
  const status = Number(counts?.failed || 0) > 0 && Number(counts?.completed || 0) === 0 ? "failed" : "completed";
  const now = new Date().toISOString();
  await database.prepare(
    "UPDATE kuro_ai_lab_experiments SET status=?,updated_at=?,completed_at=COALESCE(completed_at,?) WHERE id=? AND status='running'"
  ).bind(status, now, now, experimentId).run();
}
async function runLabMatchSlice(database, experiment, match, leaseOwner) {
  if (experiment.game_id === UNON_GAME_ID) return runLabUnonMatchSlice(database, experiment, match, leaseOwner);
  const labDb = createKuroAiLabDatabase(database);
  let roomId = match.room_id || null;
  let agentIds = safeJson(match.agent_ids_json, []);
  let agents = normalizeAgents(safeJson(experiment.agents_json, []));
  if (!roomId || !Array.isArray(agentIds) || agentIds.length !== agents.length) {
    const created = await createSandboxRoom(database, labDb, experiment, match, leaseOwner);
    roomId = created.roomId;
    agentIds = created.agentIds;
    agents = created.agents;
    await logEvent(database, experiment.id, "match_started", { matchIndex: Number(match.match_index), roomId }, match.id);
  } else {
    // Resume with the same rotated seat-to-agent mapping used when this match was created.
    agents = rotateLabAgents(agents, match.match_index);
    await gameAction(labDb, experiment.game_id, agentIds[0], GAME_ACTIONS[experiment.game_id].start, {
      roomId, rules: normalizeRules(experiment.game_id, safeJson(experiment.rules_json, {}))
    });
  }

  let turns = Number(match.turn_count || 0);
  let progressedThisSlice = 0;
  for (let step = 0; step < MAX_ACTIONS_PER_SLICE; step++) {
    if (step % 4 === 0) {
      const current = await database.prepare(
        "SELECT status FROM kuro_ai_lab_experiments WHERE id=? LIMIT 1"
      ).bind(experiment.id).first();
      if (current?.status !== "running") {
        const matchStatus = current?.status === "stopped" ? "stopped" : "paused";
        await database.prepare(
          "UPDATE kuro_ai_lab_matches SET status=?,lease_owner=NULL,lease_until=NULL,updated_at=? WHERE id=? AND status='running'"
        ).bind(matchStatus, new Date().toISOString(), match.id).run();
        return { status: matchStatus, turns: progressedThisSlice };
      }
    }
    const snapshot = await loadLabSnapshot(labDb, experiment.game_id, roomId, agentIds[0]);
    const publicState = snapshot?.publicState || {};
    if (publicState.phase === "finished" || publicState.over === true) {
      const result = resultRanking(experiment.game_id, publicState, agents, agentIds, turns);
      const now = new Date().toISOString();
      await database.batch([
        database.prepare(
          "UPDATE kuro_ai_lab_matches SET status='completed',turn_count=?,result_json=?,lease_owner=NULL,lease_until=NULL,updated_at=?,finished_at=? WHERE id=?"
        ).bind(turns, JSON.stringify(result), now, now, match.id),
        database.prepare(
          "INSERT INTO kuro_ai_lab_events(id,experiment_id,match_id,event_type,payload_json,created_at) VALUES(?,?,?,?,?,?)"
        ).bind(crypto.randomUUID(), experiment.id, match.id, "match_completed", JSON.stringify({
          matchIndex: Number(match.match_index), turns, winner: result.winner?.name || null
        }), now)
      ]);
      await finishExperimentIfDone(database, experiment.id);
      return { status: "completed", turns: progressedThisSlice, result };
    }
    let progressed = false;
    const actingPlayerId = String(publicState.currentUserId || "");
    const agentIndex = agentIds.indexOf(actingPlayerId);
    if (agentIndex < 0) throw new Error("AI_LAB_UNKNOWN_TURN_OWNER");
    const run = await runKuroAiD1TurnLoop({
      gameId: experiment.game_id,
      roomId,
      playerId: actingPlayerId,
      difficulty: agents[agentIndex].difficulty,
      version: agents[agentIndex].version,
      maxActions: 1,
      loadState: async () => loadLabSnapshot(labDb, experiment.game_id, roomId, actingPlayerId),
      submitAction: async ({ action }) => gameAction(
        labDb, experiment.game_id, actingPlayerId, GAME_ACTIONS[experiment.game_id].submit,
        actionBody(experiment.game_id, roomId, action)
      )
    });
    if (Array.isArray(run.actions) && run.actions.length) {
      progressed = true;
      turns += run.actions.length;
      progressedThisSlice += run.actions.length;
    }
    if (!progressed) {
      const lastSnapshot = await loadLabSnapshot(labDb, experiment.game_id, roomId, agentIds[0]);
      if (lastSnapshot?.publicState?.phase === "finished") continue;
      throw new Error("AI_LAB_NO_PROGRESS");
    }
  }

  const now = new Date().toISOString();
  await database.prepare(
    "UPDATE kuro_ai_lab_matches SET status='running',turn_count=?,lease_owner=NULL,lease_until=?,updated_at=? WHERE id=?"
  ).bind(turns, now, now, match.id).run();
  return { status: "running", turns: progressedThisSlice };
}
async function claimMatch(database, matchId, owner) {
  const now = new Date().toISOString();
  const until = new Date(Date.now() + 120000).toISOString();
  const result = await database.prepare(
    "UPDATE kuro_ai_lab_matches SET status='running',lease_owner=?,lease_until=?,updated_at=? " +
    "WHERE id=? AND (status='queued' OR (status='running' AND (lease_until IS NULL OR lease_until<=?))) " +
    "AND EXISTS(SELECT 1 FROM kuro_ai_lab_experiments e WHERE e.id=kuro_ai_lab_matches.experiment_id AND e.status='running')"
  ).bind(owner, until, now, matchId, now).run();
  return Number(result?.meta?.changes || 0) === 1;
}
export async function runKuroAiLabTick(env, options = {}) {
  const database = env?.KURO_GAME_ONLINE_DB;
  if (!database) return { available: false, processed: 0, completed: 0, failed: 0 };
  const maxMatches = Math.max(1, Math.min(4, Math.floor(Number(options.maxMatches) || 2)));
  const experiments = await database.prepare(
    "SELECT * FROM kuro_ai_lab_experiments WHERE status='running' ORDER BY created_at ASC LIMIT 20"
  ).all();
  const rows = Array.isArray(experiments?.results) ? experiments.results : [];
  const summary = { available: true, processed: 0, completed: 0, failed: 0, resumed: 0 };
  for (const experiment of rows) {
    if (summary.processed >= maxMatches) break;
    const slots = Math.min(
      maxMatches - summary.processed,
      Math.max(1, Math.min(4, Number(experiment.concurrency) || 1))
    );
    const now = new Date().toISOString();
    const candidates = await database.prepare(
      "SELECT * FROM kuro_ai_lab_matches WHERE experiment_id=? AND (" +
      "status='queued' OR (status='running' AND (lease_until IS NULL OR lease_until<=?))) " +
      "ORDER BY match_index ASC LIMIT ?"
    ).bind(experiment.id, now, slots).all();
    const matches = Array.isArray(candidates?.results) ? candidates.results : [];
    if (!matches.length) continue;
    const outcomes = await Promise.all(matches.map(async match => {
      const owner = crypto.randomUUID();
      if (!await claimMatch(database, match.id, owner)) return { status: "claimed_elsewhere" };
      try {
        summary.processed++;
        if (match.status === "running") summary.resumed++;
        const result = await runLabMatchSlice(database, experiment, match, owner);
        if (result.status === "completed") summary.completed++;
        return result;
      } catch (error) {
        const now = new Date().toISOString();
        const code = String(error?.code || error?.message || "AI_LAB_MATCH_FAILED").slice(0, 80);
        await database.batch([
          database.prepare(
            "UPDATE kuro_ai_lab_matches SET status='failed',error_code=?,lease_owner=NULL,lease_until=NULL,updated_at=?,finished_at=? WHERE id=?"
          ).bind(code, now, now, match.id),
          database.prepare(
            "INSERT INTO kuro_ai_lab_events(id,experiment_id,match_id,event_type,payload_json,created_at) VALUES(?,?,?,?,?,?)"
          ).bind(crypto.randomUUID(), experiment.id, match.id, "match_failed", JSON.stringify({ matchIndex: Number(match.match_index), errorCode: code }), now),
          database.prepare(
            "UPDATE kuro_ai_lab_experiments SET last_error=?,updated_at=? WHERE id=?"
          ).bind(code, now, experiment.id)
        ]);
        summary.failed++;
        return { status: "failed", errorCode: code };
      }
    }));
    await finishExperimentIfDone(database, experiment.id);
  }
  return summary;
}
async function readExperiment(database, row) {
  const [matchesResult, eventsResult, countsResult, resultsResult] = await Promise.all([
    database.prepare(
      "SELECT id,match_index,game_id,room_id,status,turn_count,result_json,error_code,created_at,updated_at,finished_at " +
      "FROM kuro_ai_lab_matches WHERE experiment_id=? ORDER BY match_index DESC LIMIT 30"
    ).bind(row.id).all(),
    database.prepare(
      "SELECT id,match_id,event_type,payload_json,created_at FROM kuro_ai_lab_events WHERE experiment_id=? ORDER BY created_at DESC LIMIT 30"
    ).bind(row.id).all(),
    database.prepare(
      "SELECT status,COUNT(*) AS count FROM kuro_ai_lab_matches WHERE experiment_id=? GROUP BY status"
    ).bind(row.id).all(),
    database.prepare(
      "SELECT result_json FROM kuro_ai_lab_matches WHERE experiment_id=? AND status='completed' ORDER BY match_index DESC LIMIT 500"
    ).bind(row.id).all()
  ]);
  const matches = (Array.isArray(matchesResult?.results) ? matchesResult.results : []).map(match => ({
    id: String(match.id),
    index: Number(match.match_index),
    status: String(match.status),
    turnCount: Number(match.turn_count || 0),
    roomId: match.room_id || null,
    errorCode: match.error_code || null,
    result: safeJson(match.result_json, null),
    createdAt: match.created_at || null,
    finishedAt: match.finished_at || null
  }));
  const events = (Array.isArray(eventsResult?.results) ? eventsResult.results : []).map(event => ({
    id: String(event.id),
    matchId: event.match_id || null,
    type: String(event.event_type),
    payload: safeJson(event.payload_json, {}),
    createdAt: event.created_at || null
  }));
  const leaderboard = new Map();
  for (const rowResult of Array.isArray(resultsResult?.results) ? resultsResult.results : []) {
    const result = safeJson(rowResult.result_json, null);
    if (!Array.isArray(result?.ranking)) continue;
    for (const item of result.ranking) {
      const key = String(item.name || "AI") + "|" + String(item.version || "default");
      const current = leaderboard.get(key) || {
        name: String(item.name || "AI"),
        version: String(item.version || "default"),
        difficulty: String(item.difficulty || "normal"),
        games: 0,
        wins: 0,
        placementTotal: 0
      };
      current.games++;
      if (Number(item.placement) === 1) current.wins++;
      current.placementTotal += Number(item.placement) || 0;
      leaderboard.set(key, current);
    }
  }
  const stats = [...leaderboard.values()].map(item => ({
    ...item,
    winRate: item.games ? Math.round(item.wins / item.games * 1000) / 10 : 0,
    averagePlacement: item.games ? Math.round(item.placementTotal / item.games * 100) / 100 : null
  })).sort((a, b) => b.winRate - a.winRate || (a.averagePlacement || 99) - (b.averagePlacement || 99));
  const counts = { total: Number(row.target_games) || 0, queued: 0, running: 0, paused: 0, completed: 0, failed: 0, stopped: 0 };
  for (const item of Array.isArray(countsResult?.results) ? countsResult.results : []) {
    if (Object.hasOwn(counts, String(item.status))) counts[String(item.status)] = Number(item.count || 0);
  }
  return {
    id: String(row.id),
    name: String(row.name),
    gameId: String(row.game_id),
    gameName: GAME_NAMES[row.game_id] || row.game_id,
    status: String(row.status),
    targetGames: Number(row.target_games),
    concurrency: Number(row.concurrency),
    agents: safeJson(row.agents_json, []),
    rules: safeJson(row.rules_json, {}),
    counts,
    leaderboard: stats,
    matches: matches.reverse(),
    events,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at || null,
    lastError: row.last_error || null
  };
}
export async function handleKuroAiLab(request, env, deps = {}) {
  const origin = request.headers.get("Origin");
  const respond = (data, status = 200) => response(data, status, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return respond({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") return new Response(null, {
    status: 204,
    headers: {
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Vary": "Origin"
    }
  });
  if (!["GET", "POST"].includes(request.method)) return respond({ error: "Method not allowed" }, 405);
  const authResult = await requireAdmin(request, env, deps.checkAdmin || handleKuroD1AdminCheck);
  if (authResult.response) return authResult.response;
  const database = env?.KURO_GAME_ONLINE_DB;
  if (!database) return respond({ error: "オンライン対戦D1に接続できません。" }, 503);

  if (request.method === "GET") {
    try {
      const rows = await database.prepare(
        "SELECT * FROM kuro_ai_lab_experiments ORDER BY created_at DESC LIMIT 30"
      ).all();
      const experiments = [];
      for (const row of Array.isArray(rows?.results) ? rows.results : []) experiments.push(await readExperiment(database, row));
      return respond({ ok: true, experiments, checkedAt: new Date().toISOString() });
    } catch (error) {
      return respond({ error: "AI LABの実験一覧を取得できません。", detail: String(error?.message || error).slice(0, 140) }, 503);
    }
  }

  let body;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 16000) return respond({ error: "request_too_large" }, 413);
    body = JSON.parse(raw || "null");
  } catch (_) { return respond({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return respond({ error: "invalid_request" }, 400);
  const action = String(body.action || "");
  const actor = String(authResult.auth.userId || authResult.auth.user?.id || "admin").slice(0, 128);
  const now = new Date().toISOString();

  if (action === "tick") {
    const maxMatches = Math.max(1, Math.min(4, Math.floor(Number(body.maxMatches) || 2)));
    try {
      const summary = await runKuroAiLabTick(env, { maxMatches, manual: true });
      return respond({ ok: true, manual: true, summary });
    } catch (error) {
      return respond({ error: "AI LABを手動で進行できませんでした。", detail: String(error?.message || error).slice(0, 140) }, 503);
    }
  }

  if (action === "create") {
    const gameId = String(body.gameId || "");
    if (!Object.hasOwn(GAME_NAMES, gameId)) return respond({ error: "UNON・七ならべ・大富豪から選択してください。" }, 400);
    let agents;
    try { agents = normalizeAgents(body.agents); }
    catch (error) { return respond({ error: String(error.message || error) }, 400); }
    const targetGames = Math.floor(Number(body.targetGames || 0));
    if (!Number.isSafeInteger(targetGames) || targetGames < 1 || targetGames > MAX_GAMES) {
      return respond({ error: "試合数は1〜500試合で指定してください。" }, 400);
    }
    const concurrency = Math.max(1, Math.min(4, Math.floor(Number(body.concurrency) || 1)));
    const name = text(body.name, GAME_NAMES[gameId] + " AI対戦実験", 80);
    const rules = normalizeRules(gameId, body.rules);
    const experimentId = crypto.randomUUID();
    try {
      await database.prepare(
        "INSERT INTO kuro_ai_lab_experiments(id,name,game_id,status,target_games,concurrency,agents_json,rules_json,created_by,created_at,updated_at,started_at) " +
        "VALUES(?,?,?,'running',?,?,?,?,?,?,?,?)"
      ).bind(
        experimentId, name, gameId, targetGames, concurrency, JSON.stringify(agents),
        JSON.stringify(rules), actor, now, now, now
      ).run();
      for (let offset = 0; offset < targetGames; offset += 50) {
        const statements = [];
        for (let index = offset; index < Math.min(targetGames, offset + 50); index++) {
          statements.push(database.prepare(
            "INSERT INTO kuro_ai_lab_matches(id,experiment_id,match_index,game_id,status,created_at,updated_at) VALUES(?,?,?,?,'queued',?,?)"
          ).bind(crypto.randomUUID(), experimentId, index + 1, gameId, now, now));
        }
        await database.batch(statements);
      }
      await logEvent(database, experimentId, "experiment_created", {
        name, gameId, targetGames, concurrency, agents: agents.map(agent => ({ name: agent.name, difficulty: agent.difficulty, version: agent.version }))
      });
      const experiment = await database.prepare(
        "SELECT * FROM kuro_ai_lab_experiments WHERE id=? LIMIT 1"
      ).bind(experimentId).first();
      return respond({ ok: true, experimentId, experiment: experiment ? await readExperiment(database, experiment) : null });
    } catch (error) {
      await database.prepare("UPDATE kuro_ai_lab_experiments SET status='failed',last_error=?,updated_at=? WHERE id=?")
        .bind(String(error?.message || error).slice(0, 100), now, experimentId).run().catch(() => {});
      return respond({ error: "AI LAB実験を作成できませんでした。", detail: String(error?.message || error).slice(0, 140) }, 503);
    }
  }

  const experimentId = String(body.experimentId || "");
  if (!/^[0-9a-f-]{36}$/i.test(experimentId)) return respond({ error: "experimentIdが正しくありません。" }, 400);
  const exists = await database.prepare(
    "SELECT id,status FROM kuro_ai_lab_experiments WHERE id=? LIMIT 1"
  ).bind(experimentId).first();
  if (!exists) return respond({ error: "実験が見つかりません。" }, 404);
  try {
    if (action === "pause") {
      await database.batch([
        database.prepare("UPDATE kuro_ai_lab_experiments SET status='paused',updated_at=? WHERE id=? AND status='running'").bind(now, experimentId),
        database.prepare("UPDATE kuro_ai_lab_matches SET status='paused',lease_owner=NULL,lease_until=NULL,updated_at=? WHERE experiment_id=? AND status IN ('queued','running')").bind(now, experimentId)
      ]);
    } else if (action === "resume") {
      await database.batch([
        database.prepare("UPDATE kuro_ai_lab_experiments SET status='running',updated_at=?,completed_at=NULL WHERE id=? AND status='paused'").bind(now, experimentId),
        database.prepare("UPDATE kuro_ai_lab_matches SET status='queued',lease_owner=NULL,lease_until=NULL,updated_at=? WHERE experiment_id=? AND status='paused'").bind(now, experimentId)
      ]);
    } else if (action === "stop") {
      await database.batch([
        database.prepare("UPDATE kuro_ai_lab_experiments SET status='stopped',updated_at=?,completed_at=? WHERE id=? AND status IN ('running','paused')").bind(now, now, experimentId),
        database.prepare("UPDATE kuro_ai_lab_matches SET status='stopped',lease_owner=NULL,lease_until=NULL,updated_at=?,finished_at=? WHERE experiment_id=? AND status IN ('queued','running','paused')").bind(now, now, experimentId),
        database.prepare("UPDATE kuro_ai_lab_rooms SET status='closed' WHERE id IN (SELECT room_id FROM kuro_ai_lab_matches WHERE experiment_id=? AND room_id IS NOT NULL)").bind(experimentId)
      ]);
    } else {
      return respond({ error: "unsupported_action" }, 400);
    }
    await logEvent(database, experimentId, "experiment_" + action, { previousStatus: exists.status });
    const updated = await database.prepare("SELECT * FROM kuro_ai_lab_experiments WHERE id=? LIMIT 1").bind(experimentId).first();
    return respond({ ok: true, experiment: updated ? await readExperiment(database, updated) : null });
  } catch (error) {
    return respond({ error: "AI LAB実験を更新できませんでした。", detail: String(error?.message || error).slice(0, 140) }, 503);
  }
}
