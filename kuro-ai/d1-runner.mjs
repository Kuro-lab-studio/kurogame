import { GAME_IDS, adaptSevensSnapshot, adaptDaifugoSnapshot, chooseSevensAction, chooseDaifugoAction, createSeededRandom, normalizeStrategyVersion } from "./index.mjs";

const SUPPORTED = new Set([GAME_IDS.sevens, GAME_IDS.daifugo]);

function text(value, name, max = 128) {
  const result = String(value ?? "").trim();
  if (!result || result.length > max) throw new TypeError("Invalid " + name);
  return result;
}

/**
 * Run only consecutive turns that belong to the registered AI participant.
 * The caller supplies authenticated server-side state/action functions; no
 * client-provided player identity or authorization is accepted here.
 */
export async function runKuroAiD1TurnLoop(options = {}) {
  const gameId = text(options.gameId, "gameId", 64);
  if (!SUPPORTED.has(gameId)) throw new TypeError("Unsupported D1 AI game");
  const roomId = text(options.roomId, "roomId");
  const playerId = text(options.playerId, "playerId", 64);
  const difficulty = ["easy", "normal", "hard", "expert"].includes(options.difficulty)
    ? options.difficulty : "normal";
  const version = normalizeStrategyVersion(options.version);
  if (typeof options.loadState !== "function" || typeof options.submitAction !== "function") {
    throw new TypeError("Server state and action callbacks are required");
  }
  const maxActions = Math.max(1, Math.min(8, Math.floor(Number(options.maxActions) || 4)));
  const actions = [];
  let lastVersion = -1;
  let lastActionResult = null;
  for (let step = 0; step < maxActions; step++) {
    const snapshot = await options.loadState({ roomId, playerId });
    if (!snapshot || snapshot.ok !== true) {
      return { status: "state_unavailable", actions, lastActionResult, error: snapshot?.error || null };
    }
    const state = gameId === GAME_IDS.sevens
      ? adaptSevensSnapshot(snapshot, playerId)
      : adaptDaifugoSnapshot(snapshot, playerId);
    if (state.phase !== "playing") return { status: "finished", actions, version: state.version, lastActionResult };
    const currentUserId = gameId === GAME_IDS.sevens ? state.currentUserId : state.currentUserId;
    if (currentUserId !== playerId) return { status: "not_ai_turn", actions, version: state.version, lastActionResult };
    if (Number.isSafeInteger(state.version) && state.version <= lastVersion) {
      return { status: "stale_state", actions, version: state.version, lastActionResult };
    }
    lastVersion = Number.isSafeInteger(state.version) ? state.version : lastVersion;
    const random = createSeededRandom(roomId + ":" + state.version + ":" + step);
    const decision = gameId === GAME_IDS.sevens
      ? chooseSevensAction(state, { difficulty, version, random })
      : chooseDaifugoAction(state, { difficulty, version, random });
    if (!decision?.action || ["wait", "none"].includes(decision.action.type)) {
      return { status: "no_action", actions, version: state.version, lastActionResult, reason: decision?.reason || "no_action" };
    }
    const result = await options.submitAction({ roomId, playerId, gameId, action: decision.action });
    if (!result || result.ok !== true) {
      return { status: "action_rejected", actions, version: state.version, lastActionResult, error: result?.error || result?.code || "AI_ACTION_REJECTED" };
    }
    lastActionResult = {
      version: Number(result.version) || state.version + 1,
      completedResults: Array.isArray(result.completedResults) ? result.completedResults : [],
    };
    actions.push({ action: decision.action, reason: decision.reason, version: lastActionResult.version });
    // A server-verified final result is authoritative even when maxActions is 1.
    if (lastActionResult.completedResults.length) {
      return { status: "finished", actions, version: lastActionResult.version, lastActionResult };
    }
  }
  return { status: "action_limit", actions, lastActionResult };
}

export const KURO_AI_PLAYER_ID = "00000000-0000-4000-8000-0000000000a1";
