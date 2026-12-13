const DAIFUGO_GAME_ID = "2eb37847-1b7e-43e4-ad98-901d5b830ac4";
const DAIFUGO_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class DaifugoD1Error extends Error {
  constructor(code, status = 409) {
    super(code);
    this.name = "DaifugoD1Error";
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
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function shuffle(values) {
  const out = values.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const j = random[0] % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function sortHand(hand) {
  const order = { "♠": 0, "♥": 1, "♦": 2, "♣": 3, "": 9 };
  return hand.slice().sort((a, b) =>
    (Number(a.rank) || 0) - (Number(b.rank) || 0) ||
    (order[a.suit] ?? 9) - (order[b.suit] ?? 9)
  );
}
export function buildDeck(includeJoker) {
  const suits = ["♠", "♥", "♦", "♣"];
  const deck = [];
  for (let i = 0; i < 52; i++) {
    deck.push({
      id: i,
      rank: 3 + (i % 13),
      suit: suits[Math.floor(i / 13)],
      joker: false
    });
  }
  if (includeJoker) deck.push({ id: 52, rank: 16, suit: "", joker: true });
  return shuffle(deck);
}
function getPlayers(state, hands) {
  return (Array.isArray(state?.players) ? state.players : []).map(player => ({
    ...player,
    cardCount: Array.isArray(hands?.[String(player.userId)]) ? hands[String(player.userId)].length : 0
  }));
}
function personalSnapshot(state, userId, version) {
  const userText = String(userId);
  const publicState = state.public || {};
  return {
    ok: true,
    publicState: clone(publicState),
    hand: clone(Array.isArray(state.hands?.[userText]) ? state.hands[userText] : []),
    version: Number(version) || 0
  };
}
function isCardJoker(card) { return card?.joker === true; }
export function createCombination(cards) {
  if (!Array.isArray(cards) || !cards.length || cards.length > 4) {
    throw new DaifugoD1Error("DAIFUGO_INVALID_CARD_COUNT", 400);
  }
  const jokers = cards.filter(isCardJoker).length;
  const natural = cards.filter(card => !isCardJoker(card));
  const ranks = natural.map(card => Number(card.rank));
  if (cards.length > 1 && (!natural.length || jokers > 1 || new Set(ranks).size !== 1)) {
    throw new DaifugoD1Error("DAIFUGO_INVALID_COMBINATION", 400);
  }
  if (cards.length === 1) {
    const card = cards[0];
    return {
      count: 1,
      comboRank: isCardJoker(card) ? 16 : Number(card.rank),
      hasJoker: isCardJoker(card)
    };
  }
  return {
    count: cards.length,
    comboRank: ranks[0] + (jokers ? 0.01 : 0),
    hasJoker: jokers > 0
  };
}
export function beatsCombination(current, previous, revolution, spade3) {
  if (!previous) return true;
  if (Number(previous.count) !== Number(current.count)) {
    throw new DaifugoD1Error("DAIFUGO_WRONG_CARD_COUNT", 400);
  }
  const previousCard = previous.cards?.[0] || null;
  const previousJoker = previous.count === 1 && isCardJoker(previousCard);
  if (current.count === 1 && previousJoker && spade3 &&
      current.cards?.some(card => card.suit === "♠" && Number(card.rank) === 3)) return true;
  if (current.count === 1 && current.hasJoker) return !previousJoker;
  if (previousJoker) return false;
  return revolution
    ? Number(current.comboRank) < Number(previous.comboRank)
    : Number(current.comboRank) > Number(previous.comboRank);
}
export function nextDaifugoPlayer(order, currentId, hands, excluded = new Set()) {
  const index = order.indexOf(String(currentId));
  if (index < 0) throw new DaifugoD1Error("DAIFUGO_INVALID_PLAYER_STATE", 500);
  for (let step = 1; step <= order.length; step++) {
    const candidate = order[(index + step) % order.length];
    if ((hands[candidate] || []).length > 0 && !excluded.has(candidate)) return candidate;
  }
  for (let step = 1; step <= order.length; step++) {
    const candidate = order[(index + step) % order.length];
    if ((hands[candidate] || []).length > 0) return candidate;
  }
  return String(currentId);
}

export function validateDaifugoPlayers(order, roomMembers) {
  if (order.length < 2 || order.length > 4 || new Set(order).size !== order.length) {
    throw new DaifugoD1Error("DAIFUGO_REQUIRES_TWO_TO_FOUR_PLAYERS");
  }
  const members = new Set(roomMembers.map(row => String(row.user_id)));
  if (order.some(id => !members.has(id))) throw new DaifugoD1Error("ROOM_MEMBERSHIP_REQUIRED", 403);
}

async function ensureSchema(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS game_daifugo_action_receipts (" +
    "room_id TEXT NOT NULL,user_id TEXT NOT NULL,action_id TEXT NOT NULL,result_json TEXT NOT NULL," +
    "version INTEGER NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(room_id,user_id,action_id))"
  ).run();
}

async function loadContext(db, roomId, userId) {
  const [room, members] = await Promise.all([
    first(db,
      "SELECT id,game_id,host_user_id,status,game_data,game_data_updated_at,room_code " +
      "FROM game_online_rooms WHERE id=? AND game_id=? LIMIT 1",
      [roomId, DAIFUGO_GAME_ID]),
    all(db,
      "SELECT user_id,joined_at FROM game_online_room_members WHERE room_id=? ORDER BY joined_at,user_id",
      [roomId])
  ]);
  if (!room) throw new DaifugoD1Error("ROOM_NOT_FOUND", 404);
  if (!members.some(row => String(row.user_id) === String(userId))) {
    throw new DaifugoD1Error("ROOM_MEMBERSHIP_REQUIRED", 403);
  }
  return { room, members };
}

async function loadSession(db, roomId) {
  const row = await first(db,
    "SELECT session_state,version FROM game_daifugo_private_sessions WHERE room_id=? AND game_id=? LIMIT 1",
    [roomId, DAIFUGO_GAME_ID]);
  if (!row) return null;
  return {
    state: parseObject(row.session_state, null),
    version: Number(row.version) || 0
  };
}

async function readyState(db, roomId, userId) {
  await loadContext(db, roomId, userId);
  const rows = await all(db,
    "SELECT r.user_id,r.is_ready FROM game_daifugo_room_ready r " +
    "JOIN game_online_room_members m ON m.room_id=r.room_id AND m.user_id=r.user_id " +
    "WHERE r.room_id=? AND r.game_id=?",
    [roomId, DAIFUGO_GAME_ID]);
  const members = await all(db,
    "SELECT user_id FROM game_online_room_members WHERE room_id=?",
    [roomId]);
  const readyUserIds = rows.filter(row => Number(row.is_ready) === 1).map(row => String(row.user_id));
  const allReady = members.length >= 2 && members.length <= 4 &&
    rows.length === members.length && readyUserIds.length === members.length;
  return {
    readyUserIds,
    bothReady: allReady,
    allReady,
    playerCount: members.length,
    readyCount: readyUserIds.length
  };
}

async function setReady(db, roomId, userId, ready) {
  const { room, members } = await loadContext(db, roomId, userId);
  if (room.status !== "waiting") throw new DaifugoD1Error("ROOM_NOT_WAITING");
  if (members.length < 2 || members.length > 4) throw new DaifugoD1Error("DAIFUGO_REQUIRES_TWO_TO_FOUR_PLAYERS");
  const now = new Date().toISOString();
  await db.prepare(
    "INSERT INTO game_daifugo_room_ready(room_id,game_id,user_id,is_ready,updated_at) VALUES(?,?,?,?,?) " +
    "ON CONFLICT(room_id,user_id) DO UPDATE SET is_ready=excluded.is_ready,updated_at=excluded.updated_at"
  ).bind(roomId, DAIFUGO_GAME_ID, userId, ready ? 1 : 0, now).run();
  return readyState(db, roomId, userId);
}

async function startGame(db, roomId, userId, body) {
  const { room, members } = await loadContext(db, roomId, userId);
  if (members.length < 2 || members.length > 4) throw new DaifugoD1Error("DAIFUGO_REQUIRES_TWO_TO_FOUR_PLAYERS");
  const existing = await loadSession(db, roomId);
  if (existing) return personalSnapshot(existing.state, userId, existing.version);
  if (room.status !== "waiting") throw new DaifugoD1Error("ROOM_NOT_WAITING");

  const lobby = parseObject(room.game_data, {});
  if (lobby.kind !== "daifugo-random-match" || lobby.phase !== "started") {
    throw new DaifugoD1Error("DAIFUGO_PLAYERS_NOT_READY");
  }
  const readyRows = await all(db,
    "SELECT user_id,is_ready FROM game_daifugo_room_ready WHERE room_id=? AND game_id=?",
    [roomId, DAIFUGO_GAME_ID]);
  if (readyRows.length !== members.length || readyRows.some(row => Number(row.is_ready) !== 1) ||
      members.some(member => !readyRows.some(row => String(row.user_id) === String(member.user_id)))) {
    throw new DaifugoD1Error("DAIFUGO_PLAYERS_NOT_READY");
  }

  const order = members.map(row => String(row.user_id));
  validateDaifugoPlayers(order, members);
  const ruleSource = parseObject(lobby.rules, parseObject(body.rules, {}));
  const rules = {
    revolution: ruleSource.revolution === true,
    eight: ruleSource.eight === true || ruleSource.eightCut === true,
    joker: ruleSource.joker !== false,
    spade3: ruleSource.spade3 === true
  };
  const playersRows = await all(db,
    "SELECT m.user_id,p.username,p.display_name FROM game_online_room_members m " +
    "LEFT JOIN profiles p ON p.id=m.user_id WHERE m.room_id=? ORDER BY m.joined_at,m.user_id",
    [roomId]);
  const playerRecords = playersRows.map(row => ({
    userId: String(row.user_id),
    displayName: String(row.display_name || row.username || "プレイヤー").trim().slice(0, 24) || "プレイヤー"
  }));
  const deck = buildDeck(rules.joker);
  const hands = Object.fromEntries(order.map(id => [id, []]));
  deck.forEach((card, index) => hands[order[index % order.length]].push(card));
  for (const id of order) hands[id] = sortHand(hands[id]);
  const starter = order.find(id => hands[id].some(card =>
    card.suit === "♦" && Number(card.rank) === 3 && !isCardJoker(card)
  )) || order[0];
  const publicState = {
    phase: "playing",
    rules,
    players: playerRecords.map(player => ({
      ...player,
      cardCount: hands[player.userId].length
    })),
    currentUserId: starter,
    lastPlay: null,
    passedUserIds: [],
    revolution: false,
    finishOrder: [],
    firstMove: false,
    message: "♦3を持っているプレイヤーが先攻（最初のカードは自由）！"
  };
  const state = { phase: "playing", playerOrder: order, hands, public: publicState };
  const now = new Date().toISOString();
  await db.prepare(
    "INSERT OR IGNORE INTO game_daifugo_private_sessions(room_id,game_id,session_state,version,created_at,updated_at) " +
    "VALUES(?,?,?,1,?,?)"
  ).bind(roomId, DAIFUGO_GAME_ID, JSON.stringify(state), now, now).run();
  await db.prepare(
    "UPDATE game_online_rooms SET status='playing',game_data_updated_at=? WHERE id=? AND game_id=? AND status='waiting'"
  ).bind(now, roomId, DAIFUGO_GAME_ID).run();
  const actual = await loadSession(db, roomId);
  if (!actual) throw new DaifugoD1Error("DAIFUGO_GAME_START_FAILED", 503);
  return personalSnapshot(actual.state, userId, actual.version);
}

async function readState(db, roomId, userId) {
  await loadContext(db, roomId, userId);
  const session = await loadSession(db, roomId);
  if (!session) throw new DaifugoD1Error("DAIFUGO_GAME_NOT_STARTED");
  await db.prepare(
    "UPDATE game_online_room_members SET last_seen_at=? WHERE room_id=? AND user_id=?"
  ).bind(new Date().toISOString(), roomId, userId).run();
  return personalSnapshot(session.state, userId, session.version);
}

function buildCompletedResults(publicState, roomId) {
  if (publicState?.phase !== "finished") return [];
  const finish = Array.isArray(publicState.finishOrder) ? publicState.finishOrder : [];
  if (finish.length < 2) return [];
  return [{
    gameId: DAIFUGO_GAME_ID,
    roomId,
    winnerId: String(finish[0]),
    loserId: String(finish[finish.length - 1]),
    submissionId: String(roomId),
    mode: "wins-online",
    // Include every seat so the result sink can classify an AI match even
    // when the synthetic opponent finished between first and last place.
    playerIds: Array.isArray(publicState.players)
      ? publicState.players.map(player => String(player?.userId || "")).filter(id => DAIFUGO_UUID_RE.test(id))
      : []
  }];
}

async function readReceipt(db, roomId, userId, actionId) {
  if (!actionId) return null;
  return first(db,
    "SELECT result_json,version FROM game_daifugo_action_receipts WHERE room_id=? AND user_id=? AND action_id=? LIMIT 1",
    [roomId, userId, actionId]);
}

async function submitAction(db, roomId, userId, body) {
  await ensureSchema(db);
  const { room, members } = await loadContext(db, roomId, userId);
  const action = body.gameAction === "play" || body.gameAction === "pass" ? body.gameAction : "";
  if (!action) throw new DaifugoD1Error("DAIFUGO_INVALID_ACTION", 400);
  const actionId = body.actionId == null ? "" : String(body.actionId);
  if (!DAIFUGO_UUID_RE.test(actionId)) throw new DaifugoD1Error("DAIFUGO_INVALID_ACTION_ID", 400);
  const previousReceipt = await readReceipt(db, roomId, userId, actionId);
  if (previousReceipt) {
    const cached = parseObject(previousReceipt.result_json, {});
    return { ...cached, duplicate: true };
  }

  const session = await loadSession(db, roomId);
  if (!session) throw new DaifugoD1Error("DAIFUGO_GAME_NOT_STARTED");
  const state = clone(session.state);
  const publicState = state.public || {};
  if (publicState.phase !== "playing") throw new DaifugoD1Error("DAIFUGO_GAME_FINISHED");
  if (String(publicState.currentUserId) !== String(userId)) throw new DaifugoD1Error("DAIFUGO_NOT_YOUR_TURN");
  const order = Array.isArray(state.playerOrder) ? state.playerOrder.map(String) : [];
  validateDaifugoPlayers(order, members);
  const hands = state.hands || {};
  const hand = Array.isArray(hands[String(userId)]) ? hands[String(userId)] : [];
  let cards = [];
  let message = "";

  if (action === "play") {
    const rawIds = Array.isArray(body.cardIds) ? body.cardIds : [];
    if (rawIds.length < 1 || rawIds.length > 4) throw new DaifugoD1Error("DAIFUGO_INVALID_CARD_COUNT", 400);
    const ids = rawIds.map(Number);
    if (ids.some(id => !Number.isSafeInteger(id) || id < 0 || id > 52) || new Set(ids).size !== ids.length) {
      throw new DaifugoD1Error("DAIFUGO_DUPLICATE_CARD", 400);
    }
    cards = ids.map(id => hand.find(card => Number(card.id) === id)).filter(Boolean);
    if (cards.length !== ids.length) throw new DaifugoD1Error("DAIFUGO_CARD_NOT_IN_HAND", 400);
    const combination = createCombination(cards);
    if (!beatsCombination({ ...combination, cards }, publicState.lastPlay,
      publicState.revolution === true, publicState.rules?.spade3 === true)) {
      throw new DaifugoD1Error("DAIFUGO_CARD_NOT_STRONG_ENOUGH", 400);
    }
    const nextHand = hand.filter(card => !ids.includes(Number(card.id)));
    hands[String(userId)] = nextHand;
    const finishOrder = Array.isArray(publicState.finishOrder) ? publicState.finishOrder.slice() : [];
    if (nextHand.length === 0) {
      if (!finishOrder.includes(String(userId))) finishOrder.push(String(userId));
      message = "プレイヤーが上がりました！";
    } else {
      message = "カードが出されました。";
    }
    let revolution = publicState.revolution === true;
    if (publicState.rules?.revolution === true && cards.length === 4) {
      revolution = !revolution;
      message += " 革命！";
    }
    publicState.firstMove = false;
    publicState.lastPlay = {
      userId: String(userId),
      cards: clone(cards),
      count: cards.length,
      comboRank: combination.comboRank,
      hasJoker: combination.hasJoker
    };
    publicState.passedUserIds = [];
    publicState.revolution = revolution;
    publicState.finishOrder = finishOrder;

    if (finishOrder.length >= order.length - 1) {
      const loser = order.find(id => !finishOrder.includes(id));
      if (loser) finishOrder.push(loser);
      publicState.finishOrder = finishOrder;
      publicState.phase = "finished";
      publicState.currentUserId = null;
      publicState.message = message + " 対戦終了！";
    } else if (publicState.rules?.eight === true && cards.some(card => !isCardJoker(card) && Number(card.rank) === 8)) {
      publicState.lastPlay = null;
      publicState.passedUserIds = [];
      publicState.currentUserId = String(userId);
      publicState.message = message + " 8切り！場が流れました。";
    } else {
      publicState.currentUserId = nextDaifugoPlayer(order, userId, hands);
      publicState.message = message;
    }
  } else {
    const lastPlay = publicState.lastPlay;
    if (!lastPlay) throw new DaifugoD1Error("DAIFUGO_CANNOT_PASS_ON_EMPTY_TABLE", 400);
    const leader = String(lastPlay.userId);
    const passed = Array.isArray(publicState.passedUserIds) ? publicState.passedUserIds.map(String) : [];
    if (!passed.includes(String(userId))) passed.push(String(userId));
    const activePlayers = order.filter(id => (hands[id] || []).length > 0);
    const otherActivePlayers = activePlayers.filter(id => id !== leader);
    const passedSet = new Set(passed);
    if (otherActivePlayers.every(id => passedSet.has(id))) {
      publicState.lastPlay = null;
      publicState.passedUserIds = [];
      publicState.currentUserId = (hands[leader] || []).length > 0
        ? leader
        : nextDaifugoPlayer(order, userId, hands);
      message = "全員がパス。場が流れました！";
    } else {
      publicState.passedUserIds = passed;
      publicState.currentUserId = nextDaifugoPlayer(order, userId, hands, passedSet);
      message = "パスしました。";
    }
    publicState.message = message;
  }

  publicState.players = getPlayers(publicState, hands);
  state.hands = hands;
  state.public = publicState;
  const nextVersion = session.version + 1;
  const now = new Date().toISOString();
  const result = {
    ok: true,
    publicState: clone(publicState),
    hand: clone(hands[String(userId)] || []),
    version: nextVersion,
    completedResults: buildCompletedResults(publicState, roomId),
    roomStatus: publicState.phase === "finished" ? "closed" : room.status
  };
  const batch = await db.batch([
    db.prepare(
      "INSERT OR IGNORE INTO game_daifugo_action_receipts(room_id,user_id,action_id,result_json,version,created_at) " +
      "VALUES(?,?,?,?,?,?)"
    ).bind(roomId, userId, actionId, JSON.stringify(result), nextVersion, now),
    db.prepare(
      "UPDATE game_daifugo_private_sessions SET session_state=?,version=?,updated_at=? " +
      "WHERE room_id=? AND game_id=? AND version=? AND EXISTS(" +
      "SELECT 1 FROM game_daifugo_action_receipts WHERE room_id=? AND user_id=? AND action_id=? AND created_at=?)"
    ).bind(JSON.stringify(state), nextVersion, now, roomId, DAIFUGO_GAME_ID, session.version,
      roomId, userId, actionId, now),
    db.prepare(
      "UPDATE game_online_rooms SET status=?,game_data_updated_at=? WHERE id=? AND game_id=? " +
      "AND EXISTS(SELECT 1 FROM game_daifugo_private_sessions WHERE room_id=? AND version=?)"
    ).bind(publicState.phase === "finished" ? "closed" : "playing", now,
      roomId, DAIFUGO_GAME_ID, roomId, nextVersion),
    db.prepare(
      "UPDATE game_online_room_members SET last_seen_at=? WHERE room_id=? AND user_id=?"
    ).bind(now, roomId, userId)
  ]);
  const inserted = Number(batch?.[0]?.meta?.changes || 0);
  const written = Number(batch?.[1]?.meta?.changes || 0);
  if (!written) {
    const receipt = await readReceipt(db, roomId, userId, actionId);
    if (receipt && !inserted) return { ...parseObject(receipt.result_json, {}), duplicate: true };
    await db.prepare(
      "DELETE FROM game_daifugo_action_receipts WHERE room_id=? AND user_id=? AND action_id=? AND created_at=?"
    ).bind(roomId, userId, actionId, now).run();
    throw new DaifugoD1Error("DAIFUGO_STATE_CONFLICT", 409);
  }
  return result;
}

export async function runKuroD1DaifugoGameAction(db, userId, action, body = {}) {
  if (!db || typeof db.prepare !== "function") throw new DaifugoD1Error("d1_unavailable", 503);
  const roomId = String(body.roomId || "").trim();
  if (!DAIFUGO_UUID_RE.test(roomId) || !DAIFUGO_UUID_RE.test(String(userId || ""))) {
    throw new DaifugoD1Error("invalid_room_id", 400);
  }
  if (action === "daifugo_ready_set") return setReady(db, roomId, userId, body.ready === true);
  if (action === "daifugo_ready_state") return readyState(db, roomId, userId);
  if (action === "daifugo_start") return startGame(db, roomId, userId, body);
  if (action === "daifugo_state") return readState(db, roomId, userId);
  if (action === "daifugo_action") return submitAction(db, roomId, userId, body);
  throw new DaifugoD1Error("unsupported_action", 400);
}
