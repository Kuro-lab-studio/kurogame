const SEVENS_D1_GAME_ID = "4ccccb72-d5db-4098-a7d4-1c28a0755e7b";
const SEVENS_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class SevensD1Error extends Error {
  constructor(code, status = 409) {
    super(code);
    this.name = "SevensD1Error";
    this.code = code;
    this.status = status;
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function secureRandomInt(max) {
  if (!Number.isSafeInteger(max) || max < 1) throw new RangeError("Invalid random range");
  const limit = Math.floor(0x100000000 / max) * max;
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % max;
}

function defaultRandom(max) {
  return secureRandomInt(max);
}

export function buildSevensInitialState(players, rng = defaultRandom) {
  if (!Array.isArray(players) || players.length < 2 || players.length > 4) {
    throw new SevensD1Error("SEVENS_REQUIRES_TWO_TO_FOUR_PLAYERS");
  }
  const seen = new Set();
  const normalized = players.map((player) => {
    const userId = String(player?.userId || "");
    if (!SEVENS_UUID_RE.test(userId) || seen.has(userId)) {
      throw new SevensD1Error("ROOM_MEMBERSHIP_REQUIRED", 403);
    }
    seen.add(userId);
    const displayName = String(player?.displayName || "プレイヤー").trim().slice(0, 48) || "プレイヤー";
    return { userId, displayName };
  });

  const deck = [];
  for (let suit = 0; suit < 4; suit++) {
    for (let rank = 1; rank <= 13; rank++) {
      if (rank !== 7) deck.push({ s: suit, r: rank });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    if (!Number.isInteger(j) || j < 0 || j > i) throw new RangeError("Random source returned an invalid value");
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const hands = {};
  normalized.forEach((player) => { hands[player.userId] = []; });
  deck.forEach((card, index) => hands[normalized[index % normalized.length].userId].push(card));
  normalized.forEach((player) => {
    hands[player.userId].sort((a, b) => a.s - b.s || a.r - b.r);
  });

  const board = Array.from({ length: 4 }, () => {
    const row = Array(15).fill(false);
    row[7] = true;
    return row;
  });
  const publicPlayers = normalized.map((player) => ({
    userId: player.userId,
    displayName: player.displayName,
    cardCount: hands[player.userId].length,
    passes: 0,
    status: "playing",
    streak: 0,
    played: 0
  }));
  return {
    hands,
    public: {
      phase: "playing",
      board,
      players: publicPlayers,
      currentUserId: normalized[0].userId,
      finishUserIds: [],
      bustUserIds: [],
      rankingUserIds: [],
      over: false,
      last: null,
      fresh: null,
      bump: null,
      msg: "7はすべて場に出ています。対戦スタート！"
    }
  };
}

function getActivePlayers(publicState) {
  return (publicState.players || []).filter((player) => player.status === "playing");
}

function buildCompletedResults(publicState) {
  if (!publicState || (publicState.phase !== "finished" && publicState.over !== true)) return [];
  const ranking = Array.isArray(publicState.rankingUserIds) ? publicState.rankingUserIds : [];
  const playerCount = Array.isArray(publicState.players) ? publicState.players.length : 0;
  return ranking.map((userId, index) => {
    const placement = index + 1;
    let ratingDelta = -24;
    if (playerCount === 2) ratingDelta = placement === 1 ? 24 : -24;
    else if (playerCount === 3) ratingDelta = placement === 1 ? 24 : placement === 2 ? 0 : -24;
    else ratingDelta = placement === 1 ? 24 : placement === 2 ? 8 : placement === 3 ? -8 : -24;
    return { userId: String(userId), placement, ratingDelta };
  });
}

function finishIfComplete(publicState) {
  if (getActivePlayers(publicState).length > 1) return false;
  const finish = Array.isArray(publicState.finishUserIds) ? publicState.finishUserIds : [];
  const bust = Array.isArray(publicState.bustUserIds) ? publicState.bustUserIds : [];
  const stillPlaying = (publicState.players || [])
    .filter((player) => player.status === "playing")
    .map((player) => player.userId);
  publicState.rankingUserIds = finish.concat(stillPlaying, bust.slice().reverse());
  publicState.phase = "finished";
  publicState.over = true;
  publicState.currentUserId = null;
  return true;
}

function playerDelta(player) {
  return {
    userId: player.userId,
    displayName: player.displayName,
    cardCount: Number(player.cardCount) || 0,
    passes: Number(player.passes) || 0,
    status: player.status || "playing",
    streak: Number(player.streak) || 0,
    played: Number(player.played) || 0
  };
}

export function findSevensActionReceipt(sessionState, actionId) {
  if (typeof actionId !== "string" || !SEVENS_UUID_RE.test(actionId)) return null;
  const receipts = Array.isArray(sessionState?.recentActions) ? sessionState.recentActions : [];
  return receipts.find((receipt) => receipt && receipt.id === actionId) || null;
}

export function applySevensAction(sessionState, actorUserId, action, suitValue, rankValue, nextVersion, actionId = null) {
  const state = clone(sessionState);
  const publicState = state.public || {};
  if (action !== "play" && action !== "pass") throw new SevensD1Error("SEVENS_INVALID_ACTION", 400);
  if (publicState.phase !== "playing") throw new SevensD1Error("SEVENS_GAME_FINISHED");
  if (publicState.currentUserId !== actorUserId) throw new SevensD1Error("SEVENS_NOT_YOUR_TURN");

  const hands = state.hands || {};
  const hand = Array.isArray(hands[actorUserId]) ? hands[actorUserId] : [];
  const playerIndex = (publicState.players || []).findIndex((player) => player.userId === actorUserId);
  if (playerIndex < 0) throw new SevensD1Error("ROOM_MEMBERSHIP_REQUIRED", 403);
  const players = publicState.players;
  const player = players[playerIndex];
  const board = publicState.board;
  if (!Array.isArray(board) || board.length !== 4) throw new SevensD1Error("SEVENS_STATE_INVALID", 500);

  const boardChanges = [];
  let message = "";
  let card = null;
  if (action === "play") {
    const suit = Number(suitValue);
    const rank = Number(rankValue);
    if (!Number.isInteger(suit) || suit < 0 || suit > 3 ||
        !Number.isInteger(rank) || rank < 1 || rank > 13 || rank === 7) {
      throw new SevensD1Error("SEVENS_INVALID_CARD", 400);
    }
    const foundIndex = hand.findIndex((item) => Number(item.s) === suit && Number(item.r) === rank);
    if (foundIndex < 0) throw new SevensD1Error("SEVENS_CARD_NOT_IN_HAND");
    if (board[suit]?.[rank] === true) throw new SevensD1Error("SEVENS_CARD_ALREADY_PLAYED");
    if (rank < 7 && board[suit]?.[rank + 1] !== true) throw new SevensD1Error("SEVENS_CARD_NOT_PLAYABLE");
    if (rank > 7 && board[suit]?.[rank - 1] !== true) throw new SevensD1Error("SEVENS_CARD_NOT_PLAYABLE");

    card = { s: suit, r: rank };
    hand.splice(foundIndex, 1);
    hands[actorUserId] = hand;
    board[suit][rank] = true;
    boardChanges.push({ s: suit, r: rank, value: true });
    player.cardCount = hand.length;
    player.played = (Number(player.played) || 0) + 1;
    player.streak = (Number(player.streak) || 0) + 1;
    if (hand.length === 0) {
      player.status = "done";
      if (!publicState.finishUserIds.includes(actorUserId)) publicState.finishUserIds.push(actorUserId);
      message = "プレイヤーがあがりました！";
    } else {
      message = "カードが出されました。";
    }
    publicState.last = card;
    publicState.fresh = card;
    publicState.bump = actorUserId;
  } else {
    publicState.fresh = null;
    const hasPlayable = hand.some((item) => {
      const suit = Number(item.s), rank = Number(item.r);
      if (!Number.isInteger(suit) || suit < 0 || suit > 3 || !Number.isInteger(rank)) return false;
      if (rank === 7) return false;
      return rank < 7 ? board[suit]?.[rank + 1] === true : board[suit]?.[rank - 1] === true;
    });
    if (hasPlayable) throw new SevensD1Error("SEVENS_PASS_WHEN_PLAYABLE");

    player.passes = (Number(player.passes) || 0) + 1;
    player.streak = 0;
    if (player.passes > 3) {
      for (const remaining of hand) {
        const suit = Number(remaining.s), rank = Number(remaining.r);
        if (Number.isInteger(suit) && suit >= 0 && suit < 4 && Number.isInteger(rank) && rank >= 1 && rank <= 13) {
          board[suit][rank] = true;
          boardChanges.push({ s: suit, r: rank, value: true });
        }
      }
      hands[actorUserId] = [];
      player.cardCount = 0;
      player.status = "bust";
      if (!publicState.bustUserIds.includes(actorUserId)) publicState.bustUserIds.push(actorUserId);
      publicState.last = null;
      publicState.fresh = null;
      message = "プレイヤーは4回目のパスで失格。手札が場に置かれました。";
    } else {
      message = "プレイヤーがパスしました（" + player.passes + "回目）。";
    }
    publicState.bump = actorUserId;
  }

  const finished = finishIfComplete(publicState);
  let nextUserId = null;
  if (!finished) {
    const count = players.length;
    for (let step = 1; step <= count; step++) {
      const candidate = players[(playerIndex + step) % count];
      if (candidate.status === "playing") {
        nextUserId = candidate.userId;
        break;
      }
    }
    publicState.currentUserId = nextUserId;
  }

  publicState.msg = message;
  const delta = {
    version: Number(nextVersion),
    actorUserId,
    action,
    card,
    clearHand: player.status === "bust",
    player: playerDelta(player),
    boardChanges,
    last: publicState.last || null,
    fresh: publicState.fresh || null,
    bump: publicState.bump || null,
    currentUserId: publicState.currentUserId || null,
    finishUserIds: publicState.finishUserIds || [],
    bustUserIds: publicState.bustUserIds || [],
    rankingUserIds: publicState.rankingUserIds || [],
    phase: publicState.phase || "playing",
    over: publicState.over === true,
    msg: publicState.msg || ""
  };
  state.public = publicState;
  state.lastDelta = delta;
  if (typeof actionId === "string" && SEVENS_UUID_RE.test(actionId)) {
    const recentActions = Array.isArray(state.recentActions) ? state.recentActions : [];
    state.recentActions = recentActions
      .filter((receipt) => receipt && receipt.id !== actionId)
      .concat([{ id: actionId, version: Number(nextVersion), delta }])
      .slice(-32);
  }
  return { state, delta, finished, completedResults: buildCompletedResults(publicState) };
}

export function applySevensDeparture(sessionState, departedUserId, nextVersion) {
  const state = clone(sessionState);
  const publicState = state.public || {};
  if (publicState.phase !== "playing") return null;
  const playerIndex = (publicState.players || []).findIndex((player) =>
    player.userId === departedUserId && player.status === "playing"
  );
  if (playerIndex < 0) return null;

  const hands = state.hands || {};
  const hand = Array.isArray(hands[departedUserId]) ? hands[departedUserId] : [];
  const board = publicState.board;
  const boardChanges = [];
  for (const item of hand) {
    const suit = Number(item.s), rank = Number(item.r);
    if (Number.isInteger(suit) && suit >= 0 && suit < 4 && Number.isInteger(rank) && rank >= 1 && rank <= 13) {
      board[suit][rank] = true;
      boardChanges.push({ s: suit, r: rank, value: true });
    }
  }
  hands[departedUserId] = [];
  const player = publicState.players[playerIndex];
  player.status = "bust";
  player.cardCount = 0;
  if (!publicState.bustUserIds.includes(departedUserId)) publicState.bustUserIds.push(departedUserId);
  publicState.board = board;
  publicState.players = publicState.players;
  publicState.msg = "対戦相手が退出しました。残りの手札は場に置かれます。";

  if (publicState.currentUserId === departedUserId) {
    let nextUserId = null;
    for (let step = 1; step <= publicState.players.length; step++) {
      const candidate = publicState.players[(playerIndex + step) % publicState.players.length];
      if (candidate.status === "playing") {
        nextUserId = candidate.userId;
        break;
      }
    }
    publicState.currentUserId = nextUserId;
  }
  const finished = finishIfComplete(publicState);
  const delta = {
    version: Number(nextVersion),
    actorUserId: departedUserId,
    action: "leave",
    card: null,
    clearHand: true,
    player: playerDelta(player),
    boardChanges,
    last: publicState.last || null,
    fresh: publicState.fresh || null,
    bump: publicState.bump || null,
    currentUserId: publicState.currentUserId || null,
    finishUserIds: publicState.finishUserIds || [],
    bustUserIds: publicState.bustUserIds || [],
    rankingUserIds: publicState.rankingUserIds || [],
    phase: publicState.phase || "playing",
    over: publicState.over === true,
    msg: publicState.msg || ""
  };
  state.public = publicState;
  state.hands = hands;
  state.lastDelta = delta;
  return { state, delta, finished, completedResults: buildCompletedResults(publicState) };
}

async function first(db, sql, params = []) {
  return db.prepare(sql).bind(...params).first();
}

async function all(db, sql, params = []) {
  const result = await db.prepare(sql).bind(...params).all();
  return Array.isArray(result?.results) ? result.results : [];
}

async function batchTransition(db, roomId, gameId, oldVersion, transition, updatedAt) {
  const nextVersion = oldVersion + 1;
  const serialized = JSON.stringify(transition.state);
  const result = await db.batch([
    db.prepare(
      "UPDATE game_sevens_private_sessions SET session_state=?,version=?,updated_at=? " +
      "WHERE room_id=? AND game_id=? AND version=?"
    ).bind(serialized, nextVersion, updatedAt, roomId, gameId, oldVersion),
    db.prepare(
      "UPDATE game_online_rooms SET status=CASE WHEN ?=1 THEN 'closed' ELSE status END," +
      "game_data_updated_at=? WHERE id=? AND game_id=? AND EXISTS(" +
      "SELECT 1 FROM game_sevens_private_sessions WHERE room_id=? AND version=?)"
    ).bind(transition.finished ? 1 : 0, updatedAt, roomId, gameId, roomId, nextVersion)
  ]);
  if (Number(result?.[0]?.meta?.changes || 0) !== 1) {
    throw new SevensD1Error("SEVENS_STATE_CONFLICT");
  }
  return nextVersion;
}

async function loadRoom(db, roomId) {
  if (!SEVENS_UUID_RE.test(roomId)) throw new SevensD1Error("ROOM_NOT_FOUND", 404);
  const room = await first(db,
    "SELECT id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at " +
    "FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
    [roomId, SEVENS_D1_GAME_ID]);
  if (!room) throw new SevensD1Error("ROOM_NOT_FOUND", 404);
  return room;
}

async function requireMember(db, roomId, userId) {
  const member = await first(db,
    "SELECT 1 AS member FROM game_online_room_members WHERE room_id=? AND user_id=? LIMIT 1",
    [roomId, userId]);
  if (!member) throw new SevensD1Error("ROOM_MEMBERSHIP_REQUIRED", 403);
}

async function loadSession(db, roomId) {
  const row = await first(db,
    "SELECT session_state,version,updated_at FROM game_sevens_private_sessions " +
    "WHERE room_id=? AND game_id=? LIMIT 1",
    [roomId, SEVENS_D1_GAME_ID]);
  if (!row) return null;
  let state;
  try { state = typeof row.session_state === "string" ? JSON.parse(row.session_state) : row.session_state; }
  catch (_) { throw new SevensD1Error("SEVENS_STATE_INVALID", 500); }
  if (!state || typeof state !== "object" || !state.public || !state.hands) {
    throw new SevensD1Error("SEVENS_STATE_INVALID", 500);
  }
  return { state, version: Number(row.version) || 0, updatedAt: row.updated_at || null };
}

function snapshot(session, userId) {
  return {
    ok: true,
    publicState: session.state.public,
    hand: Array.isArray(session.state.hands[userId]) ? session.state.hands[userId] : [],
    version: session.version,
    updatedAt: session.updatedAt || null,
    completedResults: buildCompletedResults(session.state.public)
  };
}

async function ensureStarted(db, roomId, userId) {
  const room = await loadRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const existing = await loadSession(db, roomId);
  if (existing) {
    await db.batch([
      db.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=?").bind(roomId),
      db.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND room_id=?").bind(SEVENS_D1_GAME_ID, roomId)
    ]);
    return snapshot(existing, userId);
  }
  if (room.status !== "waiting") throw new SevensD1Error("SEVENS_GAME_NOT_STARTED");

  const members = await all(db,
    "SELECT user_id,joined_at FROM game_online_room_members WHERE room_id=? ORDER BY joined_at ASC,user_id ASC",
    [roomId]);
  if (members.length < 2 || members.length > 4) throw new SevensD1Error("SEVENS_REQUIRES_TWO_TO_FOUR_PLAYERS");
  const voteCounts = await first(db,
    "SELECT COUNT(*) AS member_count," +
    "SUM(CASE WHEN COALESCE(v.ready,0)=1 THEN 1 ELSE 0 END) AS ready_count," +
    "SUM(CASE WHEN COALESCE(v.start_vote,0)=1 THEN 1 ELSE 0 END) AS start_count " +
    "FROM game_online_room_members m LEFT JOIN game_sevens_room_votes v " +
    "ON v.room_id=m.room_id AND v.user_id=m.user_id WHERE m.room_id=?",
    [roomId]);
  const count = Number(voteCounts?.member_count || 0);
  if (count < 2 || count > 4 || Number(voteCounts?.ready_count || 0) !== count ||
      Number(voteCounts?.start_count || 0) !== count) {
    throw new SevensD1Error("SEVENS_NOT_ALL_READY");
  }

  const ids = members.map((member) => String(member.user_id));
  const profiles = await all(db,
    "SELECT id,username,display_name FROM profiles WHERE id IN (" + ids.map(() => "?").join(",") + ")",
    ids);
  const profileMap = new Map(profiles.map((profile) => [String(profile.id),
    String(profile.username || profile.display_name || "プレイヤー")]));
  const players = members.map((member) => ({
    userId: String(member.user_id),
    displayName: profileMap.get(String(member.user_id)) || "プレイヤー"
  }));
  const initial = buildSevensInitialState(players);
  const now = new Date().toISOString();
  await db.batch([
    db.prepare(
      "INSERT OR IGNORE INTO game_sevens_private_sessions(room_id,game_id,session_state,version,updated_at) " +
      "SELECT ?,?,?,1,? WHERE EXISTS(SELECT 1 FROM game_online_rooms WHERE id=? AND game_id=? AND status='waiting')"
    ).bind(roomId, SEVENS_D1_GAME_ID, JSON.stringify(initial), now, roomId, SEVENS_D1_GAME_ID),
    db.prepare(
      "UPDATE game_online_rooms SET status='playing',game_data_updated_at=? " +
      "WHERE id=? AND game_id=? AND EXISTS(SELECT 1 FROM game_sevens_private_sessions WHERE room_id=? AND game_id=?)"
    ).bind(now, roomId, SEVENS_D1_GAME_ID, roomId, SEVENS_D1_GAME_ID),
    db.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=?").bind(roomId),
    db.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND room_id=?").bind(SEVENS_D1_GAME_ID, roomId)
  ]);
  const created = await loadSession(db, roomId);
  if (!created) throw new SevensD1Error("SEVENS_GAME_START_FAILED", 503);
  return snapshot(created, userId);
}

async function performVote(db, roomId, userId, vote) {
  if (vote !== "ready" && vote !== "start") throw new SevensD1Error("SEVENS_INVALID_VOTE", 400);
  const room = await loadRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const existing = await loadSession(db, roomId);
  if (existing) {
    return { started: true, memberCount: Number(room.player_count) || 0,
      readyCount: Number(room.player_count) || 0, startCount: Number(room.player_count) || 0 };
  }
  if (room.status !== "waiting") return { started: false, memberCount: 0, readyCount: 0, startCount: 0 };

  const members = await all(db,
    "SELECT user_id FROM game_online_room_members WHERE room_id=? ORDER BY joined_at ASC,user_id ASC",
    [roomId]);
  if (vote === "start") {
    if (members.length < 2 || members.length > 4) {
      throw new SevensD1Error("SEVENS_REQUIRES_TWO_TO_FOUR_PLAYERS");
    }
    const ownVote = await first(db,
      "SELECT ready FROM game_sevens_room_votes WHERE room_id=? AND user_id=? LIMIT 1",
      [roomId, userId]);
    if (!ownVote || Number(ownVote.ready) !== 1) throw new SevensD1Error("SEVENS_READY_REQUIRED");
  }

  const now = new Date().toISOString();
  await db.prepare(
    "INSERT INTO game_sevens_room_votes(room_id,user_id,ready,start_vote,updated_at) VALUES(?,?,?,?,?) " +
    "ON CONFLICT(room_id,user_id) DO UPDATE SET " +
    "ready=MAX(game_sevens_room_votes.ready,excluded.ready)," +
    "start_vote=MAX(game_sevens_room_votes.start_vote,excluded.start_vote),updated_at=excluded.updated_at"
  ).bind(roomId, userId, vote === "ready" ? 1 : 0, vote === "start" ? 1 : 0, now).run();

  const counts = await first(db,
    "SELECT COUNT(*) AS member_count," +
    "SUM(CASE WHEN COALESCE(v.ready,0)=1 THEN 1 ELSE 0 END) AS ready_count," +
    "SUM(CASE WHEN COALESCE(v.start_vote,0)=1 THEN 1 ELSE 0 END) AS start_count " +
    "FROM game_online_room_members m LEFT JOIN game_sevens_room_votes v " +
    "ON v.room_id=m.room_id AND v.user_id=m.user_id WHERE m.room_id=?",
    [roomId]);
  const memberCount = Number(counts?.member_count || 0);
  const readyCount = Number(counts?.ready_count || 0);
  const startCount = Number(counts?.start_count || 0);
  const started = memberCount >= 2 && memberCount <= 4 &&
    readyCount === memberCount && startCount === memberCount;
  if (started) {
    await ensureStarted(db, roomId, userId);
  }
  return { started, memberCount, readyCount, startCount };
}

async function syncDepartedPlayer(db, roomId, session) {
  const staleBefore = new Date(Date.now() - 30000).toISOString();
  for (const player of session.state.public.players || []) {
    if (player.status !== "playing") continue;
    const member = await first(db,
      "SELECT last_seen_at FROM game_online_room_members WHERE room_id=? AND user_id=? LIMIT 1",
      [roomId, player.userId]);
    if (member && String(member.last_seen_at || "") >= staleBefore) continue;
    const transition = applySevensDeparture(session.state, player.userId, session.version + 1);
    if (!transition) continue;
    const now = new Date().toISOString();
    const nextVersion = await batchTransition(db, roomId, SEVENS_D1_GAME_ID, session.version, transition, now);
    await db.batch([
      db.prepare("DELETE FROM game_online_room_members WHERE room_id=? AND user_id=?").bind(roomId, player.userId),
      db.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=? AND user_id=?").bind(roomId, player.userId),
      db.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND user_id=? AND room_id=?")
        .bind(SEVENS_D1_GAME_ID, player.userId, roomId),
      db.prepare(
        "UPDATE game_online_rooms SET player_count=(SELECT COUNT(*) FROM game_online_room_members WHERE room_id=?)," +
        "host_user_id=CASE WHEN host_user_id=? THEN (SELECT user_id FROM game_online_room_members WHERE room_id=? ORDER BY joined_at,user_id LIMIT 1) ELSE host_user_id END " +
        "WHERE id=?"
      ).bind(roomId, player.userId, roomId, roomId)
    ]);
    return { ...transition, version: nextVersion, updatedAt: now };
  }
  return null;
}

async function performState(db, roomId, userId, sinceVersionValue) {
  await loadRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const now = new Date().toISOString();
  await db.prepare(
    "UPDATE game_online_room_members SET last_seen_at=? WHERE room_id=? AND user_id=?"
  ).bind(now, roomId, userId).run();

  let session = await loadSession(db, roomId);
  if (!session) throw new SevensD1Error("SEVENS_GAME_NOT_STARTED");
  const sinceVersion = Number(sinceVersionValue);
  if (Number.isSafeInteger(sinceVersion) && sinceVersion >= 0) {
    await syncDepartedPlayer(db, roomId, session);
    session = await loadSession(db, roomId);
    if (!session) throw new SevensD1Error("SEVENS_GAME_NOT_STARTED");
    if (sinceVersion === session.version) {
      const out = { ok: true, unchanged: true, version: session.version,
        completedResults: buildCompletedResults(session.state.public) };
      return out;
    }
    const delta = session.state.lastDelta;
    if (sinceVersion === session.version - 1 && Number(delta?.version) === session.version) {
      return { ok: true, delta, version: session.version,
        completedResults: buildCompletedResults(session.state.public) };
    }
  }
  return snapshot(session, userId);
}

async function performAction(db, roomId, userId, body) {
  const room = await loadRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const session = await loadSession(db, roomId);
  if (!session) throw new SevensD1Error("SEVENS_GAME_NOT_STARTED");
  if (room.status === "closed" && session.state.public.phase === "playing") {
    throw new SevensD1Error("SEVENS_GAME_FINISHED");
  }
  const action = body.gameAction === "play" || body.gameAction === "pass" ? body.gameAction : "";
  if (!action) throw new SevensD1Error("SEVENS_INVALID_ACTION", 400);
  const actionId = body.actionId == null ? null : String(body.actionId);
  if (actionId !== null && !SEVENS_UUID_RE.test(actionId)) {
    throw new SevensD1Error("SEVENS_INVALID_ACTION_ID", 400);
  }
  const prior = findSevensActionReceipt(session.state, actionId);
  if (prior) {
    return {
      ok: true,
      duplicate: true,
      delta: prior.delta,
      version: Number(prior.version) || Number(prior.delta?.version) || session.version,
      completedResults: buildCompletedResults(session.state.public),
      roomStatus: session.state.public.phase === "finished" ? "closed" : room.status
    };
  }
  const transition = applySevensAction(
    session.state, userId, action, body.suit, body.rank, session.version + 1, actionId
  );
  const now = new Date().toISOString();
  const nextVersion = await batchTransition(db, roomId, SEVENS_D1_GAME_ID, session.version, transition, now);
  return {
    ok: true,
    delta: transition.delta,
    version: nextVersion,
    completedResults: transition.completedResults,
    roomStatus: transition.finished ? "closed" : room.status
  };
}

async function performLeave(db, roomId, userId) {
  const room = await loadRoom(db, roomId);
  await requireMember(db, roomId, userId);
  const session = await loadSession(db, roomId);
  const now = new Date().toISOString();
  let transition = null;
  if (session && session.state.public.phase === "playing") {
    transition = applySevensDeparture(session.state, userId, session.version + 1);
    if (transition) {
      const nextVersion = session.version + 1;
      const results = await db.batch([
        db.prepare(
          "UPDATE game_sevens_private_sessions SET session_state=?,version=?,updated_at=? " +
          "WHERE room_id=? AND game_id=? AND version=?"
        ).bind(JSON.stringify(transition.state), nextVersion, now, roomId, SEVENS_D1_GAME_ID, session.version),
        db.prepare("DELETE FROM game_online_room_members WHERE room_id=? AND user_id=? AND " +
          "EXISTS(SELECT 1 FROM game_sevens_private_sessions WHERE room_id=? AND version=?)")
          .bind(roomId, userId, roomId, nextVersion),
        db.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=? AND user_id=? AND " +
          "EXISTS(SELECT 1 FROM game_sevens_private_sessions WHERE room_id=? AND version=?)")
          .bind(roomId, userId, roomId, nextVersion),
        db.prepare(
          "UPDATE game_online_rooms SET player_count=(SELECT COUNT(*) FROM game_online_room_members WHERE room_id=?)," +
          "host_user_id=CASE WHEN host_user_id=? THEN (SELECT user_id FROM game_online_room_members WHERE room_id=? ORDER BY joined_at,user_id LIMIT 1) ELSE host_user_id END," +
          "status=CASE WHEN ?=1 THEN 'closed' ELSE status END,game_data_updated_at=? " +
          "WHERE id=? AND EXISTS(SELECT 1 FROM game_sevens_private_sessions WHERE room_id=? AND version=?)"
        ).bind(roomId, userId, roomId, transition.finished ? 1 : 0, now, roomId, roomId, nextVersion),
        db.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND user_id=? AND room_id=?")
          .bind(SEVENS_D1_GAME_ID, userId, roomId)
      ]);
      if (Number(results?.[0]?.meta?.changes || 0) !== 1) throw new SevensD1Error("SEVENS_STATE_CONFLICT");
      return {
        ok: true, left: true, roomStatus: transition.finished ? "closed" : room.status,
        completedResults: transition.completedResults
      };
    }
  }

  await db.batch([
    db.prepare("DELETE FROM game_online_room_members WHERE room_id=? AND user_id=?").bind(roomId, userId),
    db.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=? AND user_id=?").bind(roomId, userId),
    db.prepare(
      "UPDATE game_online_rooms SET player_count=(SELECT COUNT(*) FROM game_online_room_members WHERE room_id=?)," +
      "host_user_id=CASE WHEN host_user_id=? THEN (SELECT user_id FROM game_online_room_members WHERE room_id=? ORDER BY joined_at,user_id LIMIT 1) ELSE host_user_id END," +
      "status=CASE WHEN NOT EXISTS(SELECT 1 FROM game_online_room_members WHERE room_id=?) THEN 'closed' ELSE status END " +
      "WHERE id=? AND game_id=?"
    ).bind(roomId, userId, roomId, roomId, roomId, SEVENS_D1_GAME_ID),
    db.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND user_id=? AND room_id=?")
      .bind(SEVENS_D1_GAME_ID, userId, roomId)
  ]);
  let remaining = await first(db,
    "SELECT status,(SELECT COUNT(*) FROM game_online_room_members WHERE room_id=?) AS member_count " +
    "FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
    [roomId, roomId, SEVENS_D1_GAME_ID]);
  if (remaining?.status === "waiting" && Number(remaining.member_count || 0) < 2) {
    await db.batch([
      db.prepare("UPDATE game_online_rooms SET status='closed',player_count=? WHERE id=? AND game_id=? AND status='waiting'")
        .bind(Number(remaining.member_count || 0), roomId, SEVENS_D1_GAME_ID),
      db.prepare("DELETE FROM game_sevens_room_votes WHERE room_id=?").bind(roomId),
      db.prepare("DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=? AND room_id=? AND status='matched'")
        .bind(SEVENS_D1_GAME_ID, roomId)
    ]);
    remaining = { ...remaining, status: "closed" };
  }
  return { ok: true, left: true, roomStatus: remaining?.status || "closed", completedResults: [] };
}

export async function runKuroD1SevensGameAction(db, userId, action, body = {}) {
  if (!db || typeof db.prepare !== "function") throw new SevensD1Error("d1_unavailable", 503);
  const roomId = typeof body.roomId === "string" ? body.roomId.trim() : "";
  if (!SEVENS_UUID_RE.test(roomId)) throw new SevensD1Error("ROOM_NOT_FOUND", 404);
  if (!SEVENS_UUID_RE.test(String(userId || ""))) throw new SevensD1Error("unauthorized", 401);

  if (action === "sevens_room_vote") {
    return performVote(db, roomId, userId, body.vote);
  }
  if (action === "sevens_game_start") {
    return ensureStarted(db, roomId, userId);
  }
  if (action === "sevens_game_state") {
    return performState(db, roomId, userId, body.sinceVersion);
  }
  if (action === "sevens_game_action") {
    return performAction(db, roomId, userId, body);
  }
  if (action === "sevens_game_leave") {
    return performLeave(db, roomId, userId);
  }
  throw new SevensD1Error("unsupported_action", 400);
}

export async function ensureKuroD1SevensMatchRoom(db, roomId, playerIds, now = new Date().toISOString()) {
  if (!db || typeof db.prepare !== "function") throw new SevensD1Error("d1_unavailable", 503);
  if (!SEVENS_UUID_RE.test(String(roomId || ""))) throw new SevensD1Error("invalid_room_id", 400);
  if (!Array.isArray(playerIds) || playerIds.length < 2 || playerIds.length > 4 ||
      playerIds.some((id) => !SEVENS_UUID_RE.test(String(id))) || new Set(playerIds).size !== playerIds.length) {
    throw new SevensD1Error("matchmaking_reservation_incomplete", 503);
  }
  const existing = await first(db,
    "SELECT id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at " +
    "FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
    [roomId, SEVENS_D1_GAME_ID]);
  if (!existing) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let created = false;
    for (let attempt = 0; attempt < 8 && !created; attempt++) {
      const random = new Uint8Array(6);
      crypto.getRandomValues(random);
      const roomCode = Array.from(random, (byte) => alphabet[byte % alphabet.length]).join("");
      try {
        const statements = [
          db.prepare(
            "INSERT INTO game_online_rooms(id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at) " +
            "VALUES(?,?,?,?,?,?, 'waiting',?,?)"
          ).bind(roomId, SEVENS_D1_GAME_ID, roomCode, playerIds[0], 4, playerIds.length, now,
            new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()),
          ...playerIds.map((userId) => db.prepare(
            "INSERT INTO game_online_room_members(room_id,user_id,joined_at,last_seen_at) VALUES(?,?,?,?)"
          ).bind(roomId, userId, now, now))
        ];
        await db.batch(statements);
        created = true;
      } catch (error) {
        const racedRoom = await first(db,
          "SELECT id FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
          [roomId, SEVENS_D1_GAME_ID]);
        if (racedRoom) {
          created = true;
          break;
        }
        if (attempt === 7) throw new SevensD1Error("sevens_room_create_failed", 503);
      }
    }
    if (!created) throw new SevensD1Error("sevens_room_create_failed", 503);
  }
  const room = await first(db,
    "SELECT id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at " +
    "FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
    [roomId, SEVENS_D1_GAME_ID]);
  const members = await all(db,
    "SELECT m.user_id,m.joined_at,p.username,p.display_name,p.kuro_id,p.avatar_url " +
    "FROM game_online_room_members m LEFT JOIN profiles p ON p.id=m.user_id " +
    "WHERE m.room_id=? ORDER BY m.joined_at ASC,m.user_id ASC",
    [roomId]);
  return {
    room,
    members: members.map((member) => ({
      userId: String(member.user_id),
      joinedAt: member.joined_at,
      user: {
        kuroId: member.kuro_id || null,
        username: member.display_name || member.username || "プレイヤー",
        display_name: member.display_name || member.username || "プレイヤー",
        avatar_url: member.avatar_url || null,
        cosmetics: {},
        isGuest: !member.username
      }
    }))
  };
}
