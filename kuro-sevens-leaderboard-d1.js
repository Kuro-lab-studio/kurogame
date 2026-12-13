// Read-only projection for Seven's online win leaderboard.
// Keep this query aligned with the legacy sevens_leaderboard Edge Function filter/order.
export async function readKuroD1SevensLeaderboard(database, gameId, limit = 100) {
  if (!database || typeof database.prepare !== "function") {
    throw new TypeError("GAME DATA D1 is unavailable");
  }
  if (typeof gameId !== "string" || !/^[0-9a-f-]{36}$/i.test(gameId)) {
    throw new TypeError("Invalid Seven game ID");
  }
  const safeLimit = Number.isFinite(Number(limit))
    ? Math.max(1, Math.min(100, Math.floor(Number(limit))))
    : 100;
  const query = [
    "SELECT s.user_id, s.wins AS score, s.updated_at AS created_at,",
    "p.kuro_id, COALESCE(NULLIF(p.display_name, ''), NULLIF(p.username, ''), 'プレイヤー') AS username, p.avatar_url",
    "FROM kuro_game_user_stats s LEFT JOIN profiles p ON p.id = s.user_id",
    "WHERE s.game_id = ? AND s.mode = 'online' AND s.metric = 'wins' AND s.wins > 0 AND s.user_id <> '00000000-0000-4000-8000-0000000000a1'",
    "ORDER BY s.wins DESC, s.updated_at ASC LIMIT ?"
  ].join(" ");
  const result = await database.prepare(query).bind(gameId, safeLimit).all();
  const rows = Array.isArray(result?.results) ? result.results : [];
  return {
    mode: "online",
    metric: "wins",
    scores: rows.map((row, index) => {
      const displayName = String(row.username || "プレイヤー");
      return {
        rank: index + 1,
        userId: String(row.user_id),
        score: Math.max(0, Number(row.score) || 0),
        mode: "online",
        metric: "wins",
        createdAt: row.created_at || null,
        user: {
          kuroId: row.kuro_id == null ? null : String(row.kuro_id),
          username: displayName,
          display_name: displayName,
          avatar_url: row.avatar_url == null ? null : String(row.avatar_url)
        }
      };
    }),
    source: "cloudflare-d1"
  };
}
