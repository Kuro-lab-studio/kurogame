// Stable system account used by the server-side KURO AI opponent.
// It is intentionally not provisioned in Supabase Auth.
export const SEVENS_AI_PLAYER_ID = "00000000-0000-4000-8000-0000000000a1";

export function isPersistableSevensResultUserId(userId) {
  return typeof userId === "string" &&
    userId.length > 0 &&
    !userId.startsWith("00000000-0000-4000-8000-");
}
