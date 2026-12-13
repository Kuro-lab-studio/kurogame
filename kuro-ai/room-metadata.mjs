import { KURO_AI_PLAYER_ID } from "./d1-runner.mjs";

const KURO_AI_ID = "kuro-ai-main";

/**
 * Preserve the server-owned AI opponent descriptor when a client updates
 * public lobby state. Clients may update phase/readiness/rules, but cannot
 * create, remove, or replace the server's AI registration.
 */
export function preserveKuroAiRoomMetadata(currentState, requestedState) {
  if (!requestedState || typeof requestedState !== "object" || Array.isArray(requestedState)) {
    throw new TypeError("A public room state object is required");
  }

  const nextState = { ...requestedState };
  const currentAi = currentState && typeof currentState === "object" && !Array.isArray(currentState)
    ? currentState.kuroAi
    : null;
  const isRegisteredSystemAi = currentAi &&
    typeof currentAi === "object" &&
    !Array.isArray(currentAi) &&
    currentAi.enabled === true &&
    currentAi.aiId === KURO_AI_ID &&
    currentAi.playerId === KURO_AI_PLAYER_ID;

  if (isRegisteredSystemAi) {
    nextState.kuroAi = { ...currentAi };
  } else {
    delete nextState.kuroAi;
  }

  const currentAiPlayers = currentState && typeof currentState === "object" && !Array.isArray(currentState)
    ? currentState.kuroAiPlayers
    : null;
  if (Array.isArray(currentAiPlayers) && currentAiPlayers.length > 0 &&
      currentAiPlayers.every(item => item && typeof item.playerId === "string" &&
        item.playerId.startsWith("00000000-0000-4000-8000-"))) {
    nextState.kuroAiPlayers = currentAiPlayers.map(item => ({ ...item }));
    nextState.kuroAiTestMode = currentState.kuroAiTestMode === true;
  } else {
    delete nextState.kuroAiPlayers;
    delete nextState.kuroAiTestMode;
  }

  return nextState;
}
