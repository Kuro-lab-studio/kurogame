export const GAME_IDS = Object.freeze({
  uno: "faa155cb-2143-4361-9a96-dc759d334e46",
  unon: "faa155cb-2143-4361-9a96-dc759d334e46",
  sevens: "4ccccb72-d5db-4098-a7d4-1c28a0755e7b",
  daifugo: "2eb37847-1b7e-43e4-ad98-901d5b830ac4",
});

export const DIFFICULTIES = Object.freeze(["easy", "normal", "hard", "expert"]);
export const AI_STRATEGY_VERSIONS = Object.freeze([
  "baseline-v1",
  "tempo-v2",
  "control-v2",
]);

export function normalizeStrategyVersion(value) {
  const version = String(value || "baseline-v1").trim();
  if (version === "default" || version === "v1") return "baseline-v1";
  return AI_STRATEGY_VERSIONS.includes(version) ? version : "baseline-v1";
}

const GAME_SET = new Set([GAME_IDS.uno, GAME_IDS.sevens, GAME_IDS.daifugo]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asText(value, field, maxLength = 128) {
  const text = String(value ?? "").trim();
  if (!text || text.length > maxLength) throw new TypeError("Invalid " + field);
  return text;
}

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function normalizeDifficulty(value) {
  return DIFFICULTIES.includes(value) ? value : "normal";
}

export function createSeededRandom(seed) {
  const text = String(seed ?? "kuro-ai");
  let state = 2166136261;
  for (let i = 0; i < text.length; i++) {
    state ^= text.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  return function random() {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createAiSessionContext(input = {}) {
  const gameId = asText(input.gameId, "gameId", 64);
  if (!GAME_SET.has(gameId)) throw new TypeError("Unsupported KURO GAMES gameId");
  const sessionId = asText(input.sessionId, "sessionId", 63);
  if (!/^[A-Za-z0-9_-]+$/.test(sessionId)) throw new TypeError("Invalid sessionId");
  const difficulty = normalizeDifficulty(input.difficulty);
  return Object.freeze({
    aiId: "kuro-ai-main",
    displayName: "KURO AI",
    gameId,
    sessionId,
    matchId: asText(input.matchId, "matchId"),
    roomId: asText(input.roomId, "roomId"),
    playerId: asText(input.playerId, "playerId"),
    difficulty,
  });
}

export function createAiActionId(session, stateVersion = 0) {
  if (!session || typeof session.sessionId !== "string" || session.sessionId.length > 63) {
    throw new TypeError("Invalid AI session");
  }
  const version = Number(stateVersion);
  if (!Number.isSafeInteger(version) || version < 0) throw new TypeError("Invalid state version");
  const id = session.sessionId + ":" + String(version);
  if (id.length > 80) throw new RangeError("AI action id exceeds the UNON receipt limit");
  return id;
}

function privateFor(snapshot, playerId) {
  const root = snapshot.private ?? snapshot.priv ?? snapshot.privateState ?? {};
  if (!root || typeof root !== "object") return {};
  const own = root[String(playerId)];
  if (own && typeof own === "object") return own;
  if (Array.isArray(root.hand)) return root;
  return {};
}

function requireHand(hand) {
  if (!Array.isArray(hand)) throw new TypeError("Snapshot does not contain the acting player's private hand");
  return clone(hand);
}

export function adaptUnoSnapshot(snapshot, playerId) {
  if (!snapshot || typeof snapshot !== "object") throw new TypeError("Invalid UNO snapshot");
  const pub = snapshot.public ?? snapshot.publicState;
  if (!pub || typeof pub !== "object") throw new TypeError("UNO public state is missing");
  const own = privateFor(snapshot, playerId);
  const hand = requireHand(own.hand);
  return Object.freeze({
    gameId: GAME_IDS.uno,
    playerId: asText(playerId, "playerId"),
    version: Number(snapshot.version ?? pub.version ?? 0) || 0,
    phase: String(pub.phase || "playing"),
    ruleMode: pub.ruleMode === "local" ? "local" : "official",
    players: clone(Array.isArray(pub.players) ? pub.players : []),
    turnUserId: String(pub.turn ?? pub.currentUserId ?? ""),
    activeColor: String(pub.activeColor || ""),
    top: clone(pub.top || null),
    pendingDraw: Math.max(0, Number(pub.pendingDraw) || 0),
    drawnCardId: own.drawn == null ? null : String(own.drawn),
    unoPending: pub.unoPending == null ? null : String(pub.unoPending),
    hand,
  });
}

export function adaptSevensSnapshot(snapshot, playerId) {
  if (!snapshot || typeof snapshot !== "object") throw new TypeError("Invalid Sevens snapshot");
  const pub = snapshot.publicState ?? snapshot.public;
  if (!pub || typeof pub !== "object") throw new TypeError("Sevens public state is missing");
  return Object.freeze({
    gameId: GAME_IDS.sevens,
    playerId: asText(playerId, "playerId"),
    version: Number(snapshot.version ?? 0) || 0,
    phase: String(pub.phase || "playing"),
    currentUserId: String(pub.currentUserId ?? ""),
    board: clone(Array.isArray(pub.board) ? pub.board : []),
    players: clone(Array.isArray(pub.players) ? pub.players : []),
    hand: requireHand(snapshot.hand),
  });
}

export function adaptDaifugoSnapshot(snapshot, playerId) {
  if (!snapshot || typeof snapshot !== "object") throw new TypeError("Invalid Daifugo snapshot");
  const pub = snapshot.publicState ?? snapshot.public;
  if (!pub || typeof pub !== "object") throw new TypeError("Daifugo public state is missing");
  return Object.freeze({
    gameId: GAME_IDS.daifugo,
    playerId: asText(playerId, "playerId"),
    version: Number(snapshot.version ?? 0) || 0,
    phase: String(pub.phase || "playing"),
    currentUserId: String(pub.currentUserId ?? ""),
    rules: clone(pub.rules || {}),
    lastPlay: clone(pub.lastPlay || null),
    passedUserIds: clone(Array.isArray(pub.passedUserIds) ? pub.passedUserIds : []),
    revolution: pub.revolution === true,
    firstMove: pub.firstMove === true,
    players: clone(Array.isArray(pub.players) ? pub.players : []),
    hand: requireHand(snapshot.hand),
  });
}

function randomValue(options) {
  const value = typeof options.random === "function" ? Number(options.random()) : 0.5;
  return Number.isFinite(value) ? Math.max(0, Math.min(0.999999999, value)) : 0.5;
}

function chooseRanked(candidates, options = {}) {
  if (!candidates.length) return null;
  const difficulty = normalizeDifficulty(options.difficulty);
  const random = randomValue(options);
  const sorted = candidates.slice().sort((a, b) => b.score - a.score);
  if (difficulty === "easy") return sorted[Math.floor(random * sorted.length)];
  if (difficulty === "normal" && random < 0.18) {
    return sorted[Math.min(sorted.length - 1, 1 + Math.floor(random * Math.min(3, sorted.length)))];
  }
  if (difficulty === "hard" && random < 0.08) return sorted[Math.min(1, sorted.length - 1)];
  return sorted[0];
}

function unoPlus(card) {
  return !!card && (card.value === "D2" || card.value === "W4");
}

function unoCanPlay(state, card) {
  if (state.ruleMode === "local" && state.pendingDraw > 0) return unoPlus(card);
  return card.color === "wild" || card.color === state.activeColor ||
    (!!state.top && card.value === state.top.value);
}

function chooseUnoColor(hand, removingIds) {
  const colors = ["red", "blue", "yellow", "green"];
  const counts = Object.fromEntries(colors.map(color => [color, 0]));
  for (const card of hand) {
    if (!removingIds.has(String(card.id)) && counts[card.color] !== undefined) counts[card.color]++;
  }
  return colors.slice().sort((a, b) => counts[b] - counts[a] || colors.indexOf(a) - colors.indexOf(b))[0];
}

function unoCardCost(card) {
  if (card.value === "W4") return 22;
  if (card.value === "W") return 18;
  if (["SKIP", "REV", "D2"].includes(card.value)) return 14;
  const value = Number(card.value);
  return Number.isFinite(value) ? value + 1 : 5;
}

function unoCandidates(state, options = {}) {
  const playable = state.hand.filter(card => unoCanPlay(state, card));
  const candidates = [];
  const opponents = state.players.filter(player => String(player.userId) !== state.playerId);
  const urgent = opponents.some(player => Number(player.handCount ?? player.cardCount) <= 2);
  const add = cards => {
    if (!cards.length) return;
    const ids = new Set(cards.map(card => String(card.id)));
    if (state.drawnCardId != null && !ids.has(state.drawnCardId)) {
      if (state.ruleMode !== "local") return;
      const drawn = state.hand.find(card => String(card.id) === state.drawnCardId);
      if (!drawn || cards.some(card => card.value !== drawn.value)) return;
    }
    const hasWild = cards.some(card => card.color === "wild");
    const version = normalizeStrategyVersion(options.version);
    let score = cards.reduce((sum, card) => sum + unoCardCost(card), 0) +
      cards.length * 3 + (urgent && cards.some(card => ["SKIP", "REV", "D2", "W4"].includes(card.value)) ? 12 : 0) -
      (!urgent ? cards.filter(card => card.value === "W" || card.value === "W4").length * 13 : 0);
    if (version === "tempo-v2") {
      // Tempo prioritizes shedding groups and reducing hand size quickly.
      score += Math.max(0, cards.length - 1) * 12 + (state.hand.length <= 3 ? cards.length * 4 : 0);
    } else if (version === "control-v2") {
      // Control saves wild cards until needed, while denying an opponent who is close to UNO.
      score += urgent && cards.some(card => ["SKIP", "REV", "D2", "W4"].includes(card.value)) ? 12 : 0;
      if (!urgent) score -= cards.filter(card => card.value === "W" || card.value === "W4").length * 9;
    }
    candidates.push({
      action: {
        type: "play",
        cardIds: cards.map(card => card.id),
        ...(hasWild ? { color: chooseUnoColor(state.hand, ids) } : {}),
      },
      score,
      cards,
      reason: cards.length > 1 ? "shed_matching_group" : "play_legal_card",
    });
  };

  if (state.ruleMode !== "local") {
    for (const card of playable) add([card]);
    return candidates;
  }

  const allByValue = new Map();
  for (const card of state.hand) {
    const key = String(card.value);
    if (!allByValue.has(key)) allByValue.set(key, []);
    allByValue.get(key).push(card);
  }
  for (const firstCard of playable) {
    add([firstCard]);
    const matching = allByValue.get(String(firstCard.value)) || [];
    if (matching.length > 1) {
      add([firstCard, ...matching.filter(card => String(card.id) !== String(firstCard.id))]);
    }
  }
  if (state.pendingDraw > 0) {
    for (const firstCard of playable.filter(unoPlus)) {
      const stack = [firstCard, ...state.hand.filter(card =>
        String(card.id) !== String(firstCard.id) && unoPlus(card))];
      if (stack.length > 1) add(stack);
    }
  }
  return candidates;
}

export function chooseUnoAction(state, options = {}) {
  if (!state || state.gameId !== GAME_IDS.uno) throw new TypeError("Invalid UNO state");
  if (state.phase !== "playing") return { action: { type: "none" }, reason: "game_not_playing", score: null, meta: {} };
  if (state.unoPending === state.playerId) return { action: { type: "uno" }, reason: "declare_uno", score: null, meta: {} };
  if (state.turnUserId !== state.playerId) return { action: { type: "wait" }, reason: "not_your_turn", score: null, meta: {} };
  const version = normalizeStrategyVersion(options.version);
  const candidates = unoCandidates(state, options);
  const selected = chooseRanked(candidates, options);
  if (selected) return { action: selected.action, reason: selected.reason, score: selected.score, meta: { legalActionCount: candidates.length, strategyVersion: version } };
  if (state.drawnCardId != null) {
    if (state.ruleMode === "official") return { action: { type: "pass" }, reason: "drawn_card_not_playable", score: null, meta: {} };
    return { action: { type: "wait" }, reason: "local_draw_already_resolved", score: null, meta: {} };
  }
  return {
    action: { type: "draw" },
    reason: state.pendingDraw > 0 && state.ruleMode === "local" ? "accept_unstacked_draw_penalty" : "no_legal_card",
    score: null,
    meta: { legalActionCount: 0, strategyVersion: version },
  };
}

function sevensLegalCards(state) {
  if (!Array.isArray(state.board) || state.board.length !== 4) return [];
  return state.hand.filter(card => {
    const suit = Number(card.s), rank = Number(card.r);
    if (!Number.isInteger(suit) || suit < 0 || suit > 3 ||
        !Number.isInteger(rank) || rank < 1 || rank > 13 || rank === 7) return false;
    if (state.board[suit]?.[rank] === true) return false;
    return rank < 7 ? state.board[suit]?.[rank + 1] === true : state.board[suit]?.[rank - 1] === true;
  });
}

function sevensChainLength(hand, firstCard) {
  const suit = Number(firstCard.s);
  const rank = Number(firstCard.r);
  const keys = new Set(hand.filter(card => Number(card.s) === suit).map(card => Number(card.r)));
  let count = 0;
  if (rank < 7) {
    for (let next = rank - 1; next >= 1 && keys.has(next); next--) count++;
  } else {
    for (let next = rank + 1; next <= 13 && keys.has(next); next++) count++;
  }
  return count;
}

export function chooseSevensAction(state, options = {}) {
  if (!state || state.gameId !== GAME_IDS.sevens) throw new TypeError("Invalid Sevens state");
  if (state.phase !== "playing") return { action: { type: "none" }, reason: "game_not_playing", score: null, meta: {} };
  if (state.currentUserId !== state.playerId) return { action: { type: "wait" }, reason: "not_your_turn", score: null, meta: {} };
  const legal = sevensLegalCards(state);
  if (!legal.length) return { action: { type: "pass" }, reason: "no_playable_card", score: null, meta: { legalActionCount: 0 } };
  const candidates = legal.map(card => {
    const chain = sevensChainLength(state.hand.filter(item => item !== card), card);
    const suitCount = state.hand.filter(item => Number(item.s) === Number(card.s)).length;
    const version = normalizeStrategyVersion(options.version);
    let score = (chain * 10) + (suitCount * 2) + (state.hand.length === 1 ? 1000 : 0) +
      (Number(card.r) === 1 || Number(card.r) === 13 ? 0.5 : 0);
    if (version === "tempo-v2") score = (chain * 14) + suitCount + (state.hand.length <= 2 ? 160 : 0);
    else if (version === "control-v2") score = (chain * 8) + (suitCount * 5) +
      (Number(card.r) === 1 || Number(card.r) === 13 ? 2 : 0) + (state.hand.length === 1 ? 1000 : 0);
    return { action: { type: "play", suit: Number(card.s), rank: Number(card.r) }, score, card };
  });
  const selected = chooseRanked(candidates, options);
  return { action: selected.action, reason: "extend_own_suit_run", score: selected.score, meta: { legalActionCount: legal.length, strategyVersion: normalizeStrategyVersion(options.version) } };
}

function isJoker(card) {
  return card?.joker === true;
}

export function createDaifugoCombination(cards) {
  if (!Array.isArray(cards) || cards.length < 1 || cards.length > 4) return null;
  const jokers = cards.filter(isJoker).length;
  const natural = cards.filter(card => !isJoker(card));
  const ranks = natural.map(card => Number(card.rank));
  if (cards.length > 1 && (!natural.length || jokers > 1 || new Set(ranks).size !== 1)) return null;
  if (cards.length === 1) {
    const card = cards[0];
    return { count: 1, comboRank: isJoker(card) ? 16 : Number(card.rank), hasJoker: isJoker(card), cards };
  }
  return { count: cards.length, comboRank: ranks[0] + (jokers ? 0.01 : 0), hasJoker: jokers > 0, cards };
}

export function daifugoBeats(current, previous, revolution, spade3) {
  if (!previous) return true;
  if (Number(previous.count) !== Number(current.count)) return false;
  const previousCard = previous.cards?.[0] || null;
  const previousJoker = previous.count === 1 && (isJoker(previousCard) || previous.hasJoker === true);
  if (current.count === 1 && previousJoker && spade3 &&
      current.cards?.some(card => card.suit === "♠" && Number(card.rank) === 3)) return true;
  if (current.count === 1 && current.hasJoker) return !previousJoker;
  if (previousJoker) return false;
  return revolution
    ? Number(current.comboRank) < Number(previous.comboRank)
    : Number(current.comboRank) > Number(previous.comboRank);
}

function combinations(items, count, start = 0, prefix = [], output = []) {
  if (prefix.length === count) {
    output.push(prefix.slice());
    return output;
  }
  for (let i = start; i <= items.length - (count - prefix.length); i++) {
    prefix.push(items[i]);
    combinations(items, count, i + 1, prefix, output);
    prefix.pop();
  }
  return output;
}

function daifugoLegalPlays(state) {
  const hand = state.hand;
  const byRank = new Map();
  for (const card of hand) {
    if (isJoker(card)) continue;
    const rank = Number(card.rank);
    if (!Number.isFinite(rank)) continue;
    if (!byRank.has(rank)) byRank.set(rank, []);
    byRank.get(rank).push(card);
  }
  const groups = [];
  for (const cards of byRank.values()) groups.push(cards);
  const joker = hand.find(isJoker);
  const plays = [];
  const add = cards => {
    const combination = createDaifugoCombination(cards);
    if (!combination) return;
    if (state.lastPlay && !daifugoBeats(combination, state.lastPlay, state.revolution,
      state.rules?.spade3 === true)) return;
    plays.push({ cards, combination });
  };

  for (const card of hand) {
    if (isJoker(card)) add([card]);
    else add([card]);
  }
  for (const group of groups) {
    for (let count = 2; count <= Math.min(4, group.length); count++) {
      for (const picked of combinations(group, count)) add(picked);
    }
    if (joker) {
      for (let naturalCount = 1; naturalCount <= Math.min(3, group.length); naturalCount++) {
        for (const picked of combinations(group, naturalCount)) add(picked.concat(joker));
      }
    }
  }
  return plays;
}

function daifugoCardStrength(card, revolution) {
  const rank = isJoker(card) ? 16 : Number(card.rank);
  return revolution ? 16 - rank : rank;
}

export function chooseDaifugoAction(state, options = {}) {
  if (!state || state.gameId !== GAME_IDS.daifugo) throw new TypeError("Invalid Daifugo state");
  if (state.phase !== "playing") return { action: { type: "none" }, reason: "game_not_playing", score: null, meta: {} };
  if (state.currentUserId !== state.playerId) return { action: { type: "wait" }, reason: "not_your_turn", score: null, meta: {} };
  const legal = daifugoLegalPlays(state);
  if (!legal.length) {
    return {
      action: state.lastPlay ? { type: "pass" } : { type: "wait" },
      reason: state.lastPlay ? "no_beating_combination" : "no_legal_opening",
      score: null,
      meta: { legalActionCount: 0 },
    };
  }
  const opponents = state.players.filter(player => String(player.userId) !== state.playerId);
  const urgent = opponents.some(player => Number(player.cardCount) <= 2);
  const candidates = legal.map(play => {
    const remaining = state.hand.length - play.cards.length;
    const rankStrength = play.cards.reduce((sum, card) => sum + daifugoCardStrength(card, state.revolution), 0) / play.cards.length;
    const jokerCost = play.cards.filter(isJoker).length;
    const finishes = remaining === 0;
    const version = normalizeStrategyVersion(options.version);
    let score = (play.cards.length * 14) - (rankStrength * 1.4) - (jokerCost * 11);
    if (version === "tempo-v2") score = (play.cards.length * 20) - (rankStrength * 0.9) - (jokerCost * 8);
    else if (version === "control-v2") score = (play.cards.length * 12) - (rankStrength * 1.1) - (jokerCost * 19);
    if (finishes) score += 10000;
    if (state.lastPlay && urgent) score += (version === "control-v2" ? rankStrength * 3.4 + 18 : rankStrength * 2.2 + 10);
    if (!state.lastPlay && play.cards.length > 1) score += 5;
    if (options.difficulty === "expert" && remaining > 0) {
      const leftByRank = new Map();
      for (const card of state.hand) {
        if (!isJoker(card) && !play.cards.some(used => used.id === card.id)) {
          leftByRank.set(Number(card.rank), (leftByRank.get(Number(card.rank)) || 0) + 1);
        }
      }
      score += Math.max(0, ...leftByRank.values()) * 1.8;
    }
    return {
      action: { type: "play", cardIds: play.cards.map(card => Number(card.id)) },
      score,
      cards: play.cards,
    };
  });
  const selected = chooseRanked(candidates, options);
  return {
    action: selected.action,
    reason: selected.cards.length === state.hand.length ? "finish_hand" : state.lastPlay ? "beat_current_play" : "shed_card_group",
    score: selected.score,
    meta: { legalActionCount: legal.length, strategyVersion: normalizeStrategyVersion(options.version) },
  };
}

export function chooseAction(input, options = {}) {
  if (!input || typeof input !== "object") throw new TypeError("A game state is required");
  const gameId = input.gameId ?? input.state?.gameId;
  const state = input.state ?? input;
  if (gameId === GAME_IDS.uno) return chooseUnoAction(state, options);
  if (gameId === GAME_IDS.sevens) return chooseSevensAction(state, options);
  if (gameId === GAME_IDS.daifugo) return chooseDaifugoAction(state, options);
  throw new TypeError("Unsupported KURO GAMES gameId");
}

export function buildGameSubmission(gameId, decision, context = {}) {
  if (!GAME_SET.has(String(gameId))) throw new TypeError("Unsupported KURO GAMES gameId");
  if (!decision || !decision.action || typeof decision.action.type !== "string") throw new TypeError("Invalid AI decision");
  const action = clone(decision.action);
  const roomId = asText(context.roomId, "roomId");
  const actionId = context.actionId == null ? null : asText(context.actionId, "actionId", 80);
  if (action.type === "wait" || action.type === "none") {
    return { gameId, roomId, action, actionId, submit: false };
  }
  if (gameId === GAME_IDS.uno) return { gameId, roomId, action, actionId, submit: true };
  if (gameId === GAME_IDS.sevens) {
    return {
      gameId, roomId, actionId, submit: true,
      gameAction: action.type,
      ...(action.type === "play" ? { suit: action.suit, rank: action.rank } : {}),
    };
  }
  return {
    gameId, roomId, actionId, submit: true,
    gameAction: action.type,
    cardIds: Array.isArray(action.cardIds) ? action.cardIds.slice() : [],
  };
}
