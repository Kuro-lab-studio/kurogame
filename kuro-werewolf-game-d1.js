const WEREWOLF_GAME_ID = "903a4c45-37bb-4a4b-a259-a5a8245de998";
const WEREWOLF_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class WerewolfD1Error extends Error {
  constructor(code, status = 409) {
    super(code);
    this.name = "WerewolfD1Error";
    this.code = code;
    this.status = status;
  }
}

async function first(db, sql, params = []) {
  return db.prepare(sql).bind(...params).first();
}
async function all(db, sql, params = []) {
  const result = await db.prepare(sql).bind(...params).all();
  return Array.isArray(result?.results) ? result.results : [];
}
function parseObject(value, fallback = {}) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string") return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
  } catch (_) { return fallback; }
}
function parseArray(value, fallback = []) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return fallback;
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : fallback; }
  catch (_) { return fallback; }
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function randomIndex(length) {
  if (!length) return -1;
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] % length;
}
function shuffle(values) {
  const out = values.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function randomId() {
  return crypto.randomUUID();
}
function epochMs() { return Date.now(); }
function alive(player) { return player?.isAlive !== false; }
function isRole(value, role) { return String(value || "") === role; }
function makeInitialLobby(room, profile, userId) {
  return {
    roomId: String(room.room_code || ""),
    hostUid: String(userId),
    status: "lobby",
    createdAt: epochMs(),
    players: [{
      uid: String(userId),
      kuroId: profile?.kuro_id || null,
      name: String(profile?.display_name || profile?.username || "プレイヤー").trim().slice(0, 24) || "プレイヤー",
      isAlive: true
    }],
    rolesConfig: { werewolf: 1, seer: 1, guard: 0, medium: 0, madman: 0 },
    gameState: null,
    latestReaction: null
  };
}
function safeProfile(profile, userId) {
  return {
    uid: String(userId),
    kuroId: profile?.kuro_id || null,
    name: String(profile?.display_name || profile?.username || "プレイヤー").trim().slice(0, 24) || "プレイヤー",
    isAlive: true
  };
}

async function getProfile(db, userId) {
  return first(db,
    "SELECT id,kuro_id,username,display_name FROM profiles WHERE id=? LIMIT 1",
    [userId]);
}
async function getRoom(db, roomId) {
  const room = await first(db,
    "SELECT id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at,game_data,game_data_updated_at " +
    "FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
    [roomId, WEREWOLF_GAME_ID]);
  if (!room) throw new WerewolfD1Error("ROOM_NOT_FOUND", 404);
  return { ...room, game_data: parseObject(room.game_data, {}) };
}
async function requireMember(db, roomId, userId) {
  const member = await first(db,
    "SELECT 1 AS member FROM game_online_room_members WHERE room_id=? AND user_id=? LIMIT 1",
    [roomId, userId]);
  if (!member) throw new WerewolfD1Error("ROOM_MEMBERSHIP_REQUIRED", 403);
}
async function getPrivate(db, roomId) {
  const row = await first(db,
    "SELECT private_state FROM werewolf_private_sessions WHERE room_id=? AND game_id=? LIMIT 1",
    [roomId, WEREWOLF_GAME_ID]);
  return row ? parseObject(row.private_state, {}) : null;
}

export async function initializeKuroD1WerewolfRoom(db, roomId, userId) {
  const room = await getRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const profile = await getProfile(db, userId);
  if (!profile || !String(profile.username || profile.display_name || "").trim()) {
    throw new WerewolfD1Error("ACCOUNT_NAME_REQUIRED", 403);
  }
  if (room.host_user_id !== userId) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
  const state = makeInitialLobby(room, profile, userId);
  const now = new Date().toISOString();
  await db.prepare(
    "UPDATE game_online_rooms SET game_data=?,game_data_updated_at=? WHERE id=? AND game_id=? " +
    "AND (game_data IS NULL OR game_data='{}' OR game_data='null')"
  ).bind(JSON.stringify(state), now, roomId, WEREWOLF_GAME_ID).run();
  const refreshed = await getRoom(db, roomId);
  return personalizedState(refreshed.game_data, await getPrivate(db, roomId), userId);
}

export async function joinKuroD1WerewolfRoom(db, roomId, userId) {
  const room = await getRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const profile = await getProfile(db, userId);
  if (!profile || !String(profile.username || profile.display_name || "").trim()) {
    throw new WerewolfD1Error("ACCOUNT_NAME_REQUIRED", 403);
  }
  const data = parseObject(room.game_data, {});
  if (data.status !== "lobby") {
    if (parseArray(data.players).some(player => String(player.uid) === String(userId))) {
      return personalizedState(data, await getPrivate(db, roomId), userId);
    }
    throw new WerewolfD1Error("GAME_ALREADY_STARTED");
  }
  const players = parseArray(data.players);
  if (!players.some(player => String(player.uid) === String(userId))) {
    if (players.length >= Math.min(Number(room.max_players) || 35, 35)) {
      throw new WerewolfD1Error("ROOM_FULL", 409);
    }
    players.push(safeProfile(profile, userId));
    data.players = players;
    const now = new Date().toISOString();
    const result = await db.prepare(
      "UPDATE game_online_rooms SET game_data=?,game_data_updated_at=? WHERE id=? AND game_id=? " +
      "AND game_data_updated_at IS ?"
    ).bind(JSON.stringify(data), now, roomId, WEREWOLF_GAME_ID, room.game_data_updated_at || null).run();
    if (Number(result?.meta?.changes || 0) !== 1) throw new WerewolfD1Error("WEREWOLF_STATE_CONFLICT");
  }
  const refreshed = await getRoom(db, roomId);
  return personalizedState(refreshed.game_data, await getPrivate(db, roomId), userId);
}

export async function syncKuroD1WerewolfRoomMembers(db, roomId) {
  const room = await getRoom(db, roomId);
  const [members, privateState] = await Promise.all([
    all(db,
      "SELECT m.user_id,m.joined_at,p.kuro_id,p.username,p.display_name FROM game_online_room_members m " +
      "LEFT JOIN profiles p ON p.id=m.user_id WHERE m.room_id=? ORDER BY m.joined_at,m.user_id",
      [roomId]),
    getPrivate(db, roomId)
  ]);
  const oldPlayers = parseArray(room.game_data.players);
  const players = members.map(member => {
    const previous = oldPlayers.find(player => String(player.uid) === String(member.user_id));
    return {
      uid: String(member.user_id),
      kuroId: member.kuro_id || null,
      name: String(member.display_name || member.username || "プレイヤー").slice(0, 24),
      isAlive: previous ? alive(previous) : true
    };
  });
  const data = { ...room.game_data, hostUid: room.host_user_id, players };
  if (!players.length) {
    data.status = "disbanded";
    data.gameState = null;
    await db.prepare("DELETE FROM werewolf_private_sessions WHERE room_id=?").bind(roomId).run();
  }
  const now = new Date().toISOString();
  await db.prepare(
    "UPDATE game_online_rooms SET game_data=?,game_data_updated_at=?,player_count=?,status=? " +
    "WHERE id=? AND game_id=?"
  ).bind(JSON.stringify(data), now, players.length, players.length ? room.status : "closed",
    roomId, WEREWOLF_GAME_ID).run();
  return data;
}

function publicRoleForPlayer(player, userId, viewerRole, roles, status) {
  const role = roles[String(player.uid)] || null;
  let visibleRole = null;
  if (status === "gameover") visibleRole = role || "villager";
  else if (String(player.uid) === String(userId)) visibleRole = role;
  else if (viewerRole === "werewolf" && role === "werewolf") visibleRole = "werewolf";
  return { ...player, role: visibleRole };
}
export function personalizedState(dataValue, privateValue, userId) {
  const data = clone(parseObject(dataValue, {}));
  const privateState = parseObject(privateValue, {});
  const roles = parseObject(privateState.roles, {});
  const viewerRole = roles[String(userId)] || null;
  const status = String(data.status || "lobby");
  const players = parseArray(data.players).map(player =>
    publicRoleForPlayer(player, userId, viewerRole, roles, status)
  );
  let gameState = data.gameState && typeof data.gameState === "object" ? clone(data.gameState) : null;
  if (gameState && privateValue) {
    const votes = parseObject(privateState.votes, {});
    const night = parseObject(privateState.nightActions, {});
    const seer = parseObject(night.seer, {});
    const guard = parseObject(night.guard, {});
    const wolves = parseObject(night.werewolf, {});
    const userText = String(userId);
    const voterCount = Object.keys(votes).filter(uid =>
      players.some(player => String(player.uid) === uid && alive(player))
    ).length;
    const nightActions = {
      werewolf: viewerRole === "werewolf"
        ? wolves
        : Object.prototype.hasOwnProperty.call(wolves, userText) ? { [userText]: wolves[userText] } : {},
      seer: viewerRole === "seer" && Object.prototype.hasOwnProperty.call(seer, userText)
        ? { [userText]: {
            targetUid: seer[userText],
            isWerewolf: roles[String(seer[userText])] === "werewolf"
          } }
        : {},
      guard: viewerRole === "guard" && Object.prototype.hasOwnProperty.call(guard, userText)
        ? { [userText]: guard[userText] }
        : {}
    };
    gameState = {
      ...gameState,
      confirmedPlayers: parseArray(privateState.confirmedPlayers),
      isTieVote: privateState.isTieVote === true,
      votedCount: voterCount,
      votes: Object.prototype.hasOwnProperty.call(votes, userText) ? { [userText]: votes[userText] } : {},
      nightActions,
      seerLogs: parseArray(privateState.seerLogs).filter(log => String(log.seerUid) === userText),
      mediumLogs: viewerRole === "medium" ? parseArray(privateState.mediumLogs) : []
    };
  }
  return { ...data, players, gameState };
}

export async function readKuroD1WerewolfState(db, roomId, userId) {
  const room = await getRoom(db, roomId);
  await requireMember(db, roomId, userId);
  await db.prepare(
    "UPDATE game_online_room_members SET last_seen_at=? WHERE room_id=? AND user_id=?"
  ).bind(new Date().toISOString(), roomId, userId).run();
  const privateState = await getPrivate(db, roomId);
  return {
    state: personalizedState(room.game_data, privateState, userId),
    updatedAt: room.game_data_updated_at || null,
    roomStatus: room.status
  };
}

function normalizedConfig(value) {
  const source = parseObject(value, {});
  const clamp = (key, fallback, min) => Math.max(min, Math.min(35,
    Number.isFinite(Number(source[key])) ? Math.floor(Number(source[key])) : fallback));
  return {
    werewolf: clamp("werewolf", 1, 1),
    seer: clamp("seer", 1, 0),
    guard: clamp("guard", 0, 0),
    medium: clamp("medium", 0, 0),
    madman: clamp("madman", 0, 0)
  };
}
export function roleListFromConfig(config, playerCount) {
  const total = config.werewolf + config.seer + config.guard + config.medium + config.madman;
  if (total > playerCount) throw new WerewolfD1Error("ROLE_COUNT_EXCEEDS_PLAYERS");
  const roles = [
    ...Array(config.werewolf).fill("werewolf"),
    ...Array(config.seer).fill("seer"),
    ...Array(config.guard).fill("guard"),
    ...Array(config.medium).fill("medium"),
    ...Array(config.madman).fill("madman")
  ];
  while (roles.length < playerCount) roles.push("villager");
  return shuffle(roles);
}
function createPrivateState(players, roles) {
  const roleMap = {};
  players.forEach((player, index) => { roleMap[String(player.uid)] = roles[index]; });
  return {
    roles: roleMap,
    votes: {},
    confirmedPlayers: [],
    isTieVote: false,
    nightActions: { werewolf: {}, seer: {}, guard: {} },
    seerLogs: [],
    mediumLogs: []
  };
}
function livingPlayers(players) { return players.filter(alive); }
export function countFaction(players, roles) {
  let wolves = 0;
  let humans = 0;
  for (const player of livingPlayers(players)) {
    if (roles[String(player.uid)] === "werewolf") wolves++;
    else humans++;
  }
  if (wolves === 0) return { winner: "villagers", reason: "すべての人狼を排除し、村に平和が戻りました！" };
  if (wolves >= humans) return { winner: "werewolves", reason: "生存している人狼の数が人間と同数以上になり、村は制圧されました！" };
  return { winner: null, reason: "" };
}
function resultEnvelope(roundId, winner, players, roles) {
  const winningUserIds = [];
  const losingUserIds = [];
  for (const player of players) {
    const isWolf = roles[String(player.uid)] === "werewolf";
    if (isWolf === (winner === "werewolves")) winningUserIds.push(String(player.uid));
    else losingUserIds.push(String(player.uid));
  }
  return {
    gameId: WEREWOLF_GAME_ID,
    roundId,
    winner,
    winningUserIds,
    losingUserIds
  };
}
function addDistinct(array, value) {
  const result = Array.isArray(array) ? array.map(String) : [];
  if (!result.includes(String(value))) result.push(String(value));
  return result;
}
function chooseRandom(values) {
  if (!values.length) return null;
  return values[randomIndex(values.length)];
}
function countVoteTargets(votes, players) {
  const aliveIds = new Set(livingPlayers(players).map(player => String(player.uid)));
  const counts = {};
  for (const [voter, target] of Object.entries(votes)) {
    if (aliveIds.has(String(voter)) && aliveIds.has(String(target))) {
      counts[String(target)] = (counts[String(target)] || 0) + 1;
    }
  }
  return counts;
}
function nextPhaseTime() { return epochMs(); }

async function loadReceipt(db, roomId, userId, actionId) {
  return first(db,
    "SELECT created_at FROM werewolf_action_receipts WHERE room_id=? AND user_id=? AND action_id=? LIMIT 1",
    [roomId, userId, actionId]);
}

async function commitWerewolfState(db, room, privateState, data, userId, actionId, now, removePrivate = false) {
  const expectedUpdatedAt = room.game_data_updated_at || null;
  const statements = [
    db.prepare(
      "INSERT OR IGNORE INTO werewolf_action_receipts(room_id,user_id,action_id,created_at) VALUES(?,?,?,?)"
    ).bind(room.id, userId, actionId, now),
    db.prepare(
      "UPDATE game_online_rooms SET game_data=?,game_data_updated_at=?,status=? " +
      "WHERE id=? AND game_id=? AND game_data_updated_at IS ? AND changes()=1 " +
      "AND EXISTS(SELECT 1 FROM werewolf_action_receipts WHERE room_id=? AND user_id=? AND action_id=?)"
    ).bind(JSON.stringify(data), now, data.status === "disbanded" ? "closed" :
      (data.status === "gameover" ? "waiting" : (data.status === "playing" ? "playing" : "waiting")),
      room.id, WEREWOLF_GAME_ID, expectedUpdatedAt, room.id, userId, actionId)
  ];
  if (removePrivate) {
    statements.push(
      db.prepare("DELETE FROM werewolf_private_sessions WHERE room_id=? AND changes()=1").bind(room.id)
    );
  } else if (privateState) {
    statements.push(db.prepare(
      "INSERT INTO werewolf_private_sessions(room_id,game_id,room_code,private_state,created_at,updated_at) " +
      "SELECT ?,?,?,?,?,? WHERE changes()=1 " +
      "ON CONFLICT(room_id) DO UPDATE SET game_id=excluded.game_id," +
      "room_code=excluded.room_code,private_state=excluded.private_state,updated_at=excluded.updated_at"
    ).bind(room.id, WEREWOLF_GAME_ID, room.room_code, JSON.stringify(privateState), now, now));
  }
  const result = await db.batch(statements);
  const inserted = Number(result?.[0]?.meta?.changes || 0);
  const updated = Number(result?.[1]?.meta?.changes || 0);
  if (!inserted) return { duplicate: true };
  if (!updated) {
    await db.prepare(
      "DELETE FROM werewolf_action_receipts WHERE room_id=? AND user_id=? AND action_id=? AND created_at=?"
    ).bind(room.id, userId, actionId, now).run();
    throw new WerewolfD1Error("WEREWOLF_STATE_CONFLICT");
  }
  return { duplicate: false };
}

function completedResults(data, privateState) {
  const gameState = parseObject(data?.gameState, {});
  if (data?.status !== "gameover" || !gameState.roundId || !gameState.winner) return [];
  const roles = parseObject(privateState?.roles, {});
  return [resultEnvelope(String(gameState.roundId), String(gameState.winner), parseArray(data.players), roles)];
}

export async function runKuroD1WerewolfAction(db, userId, action, body = {}) {
  if (!db || typeof db.prepare !== "function") throw new WerewolfD1Error("d1_unavailable", 503);
  const roomId = String(body.roomId || "").trim();
  if (!WEREWOLF_UUID_RE.test(roomId) || !WEREWOLF_UUID_RE.test(String(userId || ""))) {
    throw new WerewolfD1Error("invalid_room_id", 400);
  }
  const actionId = String(body.actionId || "");
  if (!WEREWOLF_UUID_RE.test(actionId)) throw new WerewolfD1Error("ACTION_ID_REQUIRED", 400);
  await requireMember(db, roomId, userId);
  const receipt = await loadReceipt(db, roomId, userId, actionId);
  const room = await getRoom(db, roomId);
  if (receipt) {
    const privateState = await getPrivate(db, roomId);
    return {
      ok: true, duplicate: true,
      state: personalizedState(room.game_data, privateState, userId),
      completedResults: completedResults(room.game_data, privateState)
    };
  }
  const data = clone(room.game_data);
  let players = parseArray(data.players);
  const player = players.find(item => String(item.uid) === String(userId));
  if (!player) throw new WerewolfD1Error("PLAYER_NOT_IN_GAME", 403);
  const payload = parseObject(body.payload, {});
  let privateState = await getPrivate(db, roomId);
  let gameState = data.gameState && typeof data.gameState === "object" ? clone(data.gameState) : null;
  let roles = parseObject(privateState?.roles, {});
  let role = roles[String(userId)] || null;
  let removePrivate = false;

  if (action === "disband") {
    if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
    data.status = "disbanded";
    data.players = [];
    data.gameState = null;
    gameState = null;
    removePrivate = true;
  } else if (action === "set_config") {
    if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
    if (String(data.status || "lobby") !== "lobby") throw new WerewolfD1Error("GAME_ALREADY_STARTED");
    const config = normalizedConfig(payload.config);
    if (Object.values(config).reduce((sum, value) => sum + value, 0) > players.length) {
      throw new WerewolfD1Error("ROLE_COUNT_EXCEEDS_PLAYERS");
    }
    data.rolesConfig = config;
  } else if (action === "reaction") {
    const profile = await getProfile(db, userId);
    data.latestReaction = {
      id: String(userId) + "_" + String(epochMs()),
      senderName: String(profile?.username || profile?.display_name || player.name || "プレイヤー").slice(0, 24),
      emoji: String(payload.emoji || "✨").slice(0, 8),
      label: String(payload.label || "リアクション").slice(0, 24),
      ts: epochMs()
    };
  } else if (action === "start") {
    if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
    if (String(data.status || "lobby") !== "lobby") throw new WerewolfD1Error("GAME_ALREADY_STARTED");
    if (players.length < 3) throw new WerewolfD1Error("WEREWOLF_REQUIRES_THREE_PLAYERS");
    const config = normalizedConfig(data.rolesConfig || { werewolf: 1, seer: 1, guard: 0, medium: 0, madman: 0 });
    const roleList = roleListFromConfig(config, players.length);
    privateState = createPrivateState(players, roleList);
    roles = privateState.roles;
    gameState = {
      roundId: randomId(),
      day: 1,
      phase: "role_check",
      phaseStartedAt: epochMs(),
      discussDuration: 180,
      winner: null,
      winReason: "",
      lastVictim: null,
      lastExecution: null,
      votedCount: 0
    };
    data.status = "playing";
    data.gameState = gameState;
  } else {
    if (!privateState) throw new WerewolfD1Error("GAME_NOT_STARTED");
    privateState = clone(privateState);
    roles = parseObject(privateState.roles, {});
    role = roles[String(userId)] || null;
    gameState = gameState || {};
    if (String(data.status || "") !== "playing" && action !== "return_to_lobby") {
      throw new WerewolfD1Error("GAME_NOT_PLAYING");
    }

    if (action === "confirm_role") {
      if (gameState.phase !== "role_check") throw new WerewolfD1Error("INVALID_PHASE");
      if (!alive(player)) throw new WerewolfD1Error("PLAYER_DEAD");
      privateState.confirmedPlayers = addDistinct(privateState.confirmedPlayers, userId);
      if (privateState.confirmedPlayers.length >= players.length) {
        gameState.phase = "discuss";
        gameState.phaseStartedAt = nextPhaseTime();
      }
    } else if (action === "force_start_day1") {
      if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
      if (gameState.phase !== "role_check") throw new WerewolfD1Error("INVALID_PHASE");
      gameState.phase = "discuss";
      gameState.phaseStartedAt = nextPhaseTime();
    } else if (action === "adjust_discuss_time") {
      if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
      const duration = Number.isFinite(Number(payload.duration)) ? Math.floor(Number(payload.duration)) : 180;
      gameState.discussDuration = Math.max(60, Math.min(600, duration));
    } else if (action === "advance_vote") {
      if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
      if (gameState.phase !== "discuss") throw new WerewolfD1Error("INVALID_PHASE");
      privateState.votes = {};
      privateState.isTieVote = false;
      gameState.phase = "vote";
      gameState.phaseStartedAt = nextPhaseTime();
      gameState.votedCount = 0;
    } else if (action === "submit_vote" || action === "force_tally") {
      if (gameState.phase !== "vote") throw new WerewolfD1Error("INVALID_PHASE");
      if (action === "force_tally" && String(room.host_user_id) !== String(userId)) {
        throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
      }
      const votes = parseObject(privateState.votes, {});
      if (action === "submit_vote") {
        if (!alive(player)) throw new WerewolfD1Error("PLAYER_DEAD");
        const targetUid = String(payload.targetUid || "");
        const target = players.find(item => String(item.uid) === targetUid && alive(item));
        if (!target || targetUid === String(userId)) throw new WerewolfD1Error("INVALID_VOTE_TARGET", 400);
        votes[String(userId)] = targetUid;
        privateState.votes = votes;
        const aliveCount = livingPlayers(players).length;
        const votedCount = Object.keys(votes).filter(uid =>
          players.some(item => String(item.uid) === uid && alive(item))
        ).length;
        gameState.votedCount = votedCount;
        if (votedCount < aliveCount) {
          data.players = players;
          data.gameState = gameState;
          const now = new Date().toISOString();
          const committed = await commitWerewolfState(db, room, privateState, data, userId, actionId, now);
          if (committed.duplicate) return {
            ok: true, duplicate: true,
            state: personalizedState((await getRoom(db, roomId)).game_data, await getPrivate(db, roomId), userId)
          };
          return {
            ok: true,
            state: personalizedState(data, privateState, userId),
            completedResults: []
          };
        }
      }
      const counts = countVoteTargets(votes, players);
      const targets = Object.keys(counts);
      if (!targets.length) {
        privateState.votes = {};
        privateState.isTieVote = true;
        gameState.votedCount = 0;
      } else {
        const maxCount = Math.max(...Object.values(counts));
        const topTargets = targets.filter(target => counts[target] === maxCount);
        if (topTargets.length > 1 && privateState.isTieVote !== true) {
          privateState.votes = {};
          privateState.isTieVote = true;
          gameState.votedCount = 0;
        } else {
          const executedUid = chooseRandom(topTargets);
          const executedPlayer = players.find(item => String(item.uid) === executedUid);
          if (!executedPlayer) throw new WerewolfD1Error("INVALID_VOTE_TARGET");
          players = players.map(item => String(item.uid) === executedUid ? { ...item, isAlive: false } : item);
          const mediumLogs = parseArray(privateState.mediumLogs);
          mediumLogs.push({
            day: Number(gameState.day) || 1,
            targetName: executedPlayer.name || "プレイヤー",
            isWerewolf: roles[executedUid] === "werewolf"
          });
          privateState.mediumLogs = mediumLogs;
          privateState.votes = {};
          privateState.isTieVote = false;
          const outcome = countFaction(players, roles);
          gameState.lastExecution = { uid: executedUid, name: executedPlayer.name || "プレイヤー" };
          gameState.votedCount = 0;
          if (outcome.winner) {
            gameState.phase = "gameover";
            gameState.winner = outcome.winner;
            gameState.winReason = outcome.reason;
            data.status = "gameover";
            data.players = players;
            data.gameState = gameState;
          } else {
            gameState.phase = "night";
            gameState.phaseStartedAt = epochMs();
            privateState.nightActions = { werewolf: {}, seer: {}, guard: {} };
            data.players = players;
            data.gameState = gameState;
          }
        }
      }
    } else if (action === "night_action" || action === "force_finish_night") {
      if (gameState.phase !== "night") throw new WerewolfD1Error("INVALID_PHASE");
      if (action === "force_finish_night" && String(room.host_user_id) !== String(userId)) {
        throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
      }
      const night = parseObject(privateState.nightActions, { werewolf: {}, seer: {}, guard: {} });
      if (action === "night_action") {
        if (!alive(player)) throw new WerewolfD1Error("PLAYER_DEAD");
        const targetUid = String(payload.targetUid || "");
        if (!["werewolf", "seer", "guard"].includes(role)) throw new WerewolfD1Error("ROLE_CANNOT_ACT", 403);
        const target = players.find(item => String(item.uid) === targetUid && alive(item));
        if (!target) throw new WerewolfD1Error("INVALID_NIGHT_TARGET", 400);
        if (role === "werewolf" && roles[targetUid] === "werewolf") {
          throw new WerewolfD1Error("INVALID_NIGHT_TARGET", 400);
        }
        if ((role === "seer" || role === "guard") && targetUid === String(userId)) {
          throw new WerewolfD1Error("INVALID_NIGHT_TARGET", 400);
        }
        const roleVotes = parseObject(night[role], {});
        if (role === "seer" && Object.prototype.hasOwnProperty.call(roleVotes, String(userId))) {
          throw new WerewolfD1Error("ALREADY_ACTED");
        }
        roleVotes[String(userId)] = targetUid;
        night[role] = roleVotes;
        privateState.nightActions = night;
        if (role === "seer") {
          const seerLogs = parseArray(privateState.seerLogs);
          seerLogs.push({
            day: Number(gameState.day) || 1,
            seerUid: String(userId),
            targetName: target.name || "プレイヤー",
            isWerewolf: roles[targetUid] === "werewolf"
          });
          privateState.seerLogs = seerLogs;
        }
      }

      const aliveActors = players.filter(item => alive(item) &&
        ["werewolf", "seer", "guard"].includes(roles[String(item.uid)]));
      const votesDone = aliveActors.filter(item =>
        Object.prototype.hasOwnProperty.call(parseObject(night[roles[String(item.uid)]], {}), String(item.uid))
      ).length;
      if (action === "force_finish_night" || votesDone >= aliveActors.length) {
        const wolfVotes = parseObject(night.werewolf, {});
        const wolfCounts = {};
        for (const [wolfUid, targetUid] of Object.entries(wolfVotes)) {
          if (players.some(item => String(item.uid) === wolfUid && alive(item) && roles[wolfUid] === "werewolf") &&
              players.some(item => String(item.uid) === String(targetUid) && alive(item) && roles[String(targetUid)] !== "werewolf")) {
            wolfCounts[String(targetUid)] = (wolfCounts[String(targetUid)] || 0) + 1;
          }
        }
        let victimUid = null;
        const wolfTargets = Object.keys(wolfCounts);
        if (wolfTargets.length) {
          const maxVotes = Math.max(...Object.values(wolfCounts));
          victimUid = chooseRandom(wolfTargets.filter(target => wolfCounts[target] === maxVotes));
        }
        if (victimUid && Object.values(parseObject(night.guard, {})).map(String).includes(victimUid)) {
          victimUid = null;
        }
        const victim = victimUid ? players.find(item => String(item.uid) === victimUid) : null;
        if (victimUid) players = players.map(item =>
          String(item.uid) === victimUid ? { ...item, isAlive: false } : item
        );
        const outcome = countFaction(players, roles);
        gameState.day = (Number(gameState.day) || 1) + 1;
        gameState.lastVictim = victimUid ? { uid: victimUid, name: victim?.name || "プレイヤー" } : null;
        gameState.phaseStartedAt = epochMs();
        if (outcome.winner) {
          gameState.phase = "gameover";
          gameState.winner = outcome.winner;
          gameState.winReason = outcome.reason;
          data.status = "gameover";
          data.players = players;
          data.gameState = gameState;
        } else {
          gameState.phase = "discuss";
          privateState.votes = {};
          privateState.isTieVote = false;
          privateState.nightActions = { werewolf: {}, seer: {}, guard: {} };
          data.players = players;
          data.gameState = gameState;
        }
      }
    } else if (action === "return_to_lobby") {
      if (String(room.host_user_id) !== String(userId)) throw new WerewolfD1Error("HOST_ONLY_ACTION", 403);
      if (data.status !== "gameover") throw new WerewolfD1Error("GAME_NOT_FINISHED");
      players = players.map(item => ({
        uid: String(item.uid),
        kuroId: item.kuroId || null,
        name: String(item.name || "プレイヤー"),
        isAlive: true
      }));
      data.status = "lobby";
      data.players = players;
      data.gameState = null;
      gameState = null;
      removePrivate = true;
    } else {
      throw new WerewolfD1Error("UNKNOWN_WEREWOLF_ACTION", 400);
    }
  }

  data.players = players;
  if (gameState !== null) data.gameState = gameState;
  const now = new Date().toISOString();
  const committed = await commitWerewolfState(db, room, removePrivate ? null : privateState,
    data, userId, actionId, now, removePrivate);
  if (committed.duplicate) {
    const currentRoom = await getRoom(db, roomId);
    const currentPrivate = await getPrivate(db, roomId);
    return {
      ok: true, duplicate: true,
      state: personalizedState(currentRoom.game_data, currentPrivate, userId),
      completedResults: completedResults(currentRoom.game_data, currentPrivate)
    };
  }
  const visible = personalizedState(data, removePrivate ? null : privateState, userId);
  return {
    ok: true,
    state: visible,
    completedResults: completedResults(data, removePrivate ? null : privateState)
  };
}
