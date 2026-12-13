// The Daifugo system opponent is a server-side participant, not a Supabase Auth user.
export const DAIFUGO_AI_PLAYER_ID = "00000000-0000-4000-8000-0000000000a1";

export function isPersistableDaifugoResultUserId(userId) {
  return typeof userId === "string" &&
    userId.length > 0 &&
    !userId.startsWith("00000000-0000-4000-8000-");
}


export function hasDaifugoAiParticipant(playerIds, winnerId, loserId) {
  const candidates = [
    ...(Array.isArray(playerIds) ? playerIds : []),
    winnerId,
    loserId
  ];
  return candidates.some(userId =>
    typeof userId === "string" && userId.startsWith("00000000-0000-4000-8000-")
  );
}
