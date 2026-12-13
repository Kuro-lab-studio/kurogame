import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { preserveKuroAiRoomMetadata } from "../kuro-ai/room-metadata.mjs";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const worker = read("../worker.js");
const edge = read("../supabase/functions/kurogames-online/index.ts");
const sdk = read("../game-studio/kurog-online.js");
const sync = read("../kuro-data-sync.js");
const werewolfEngine = read("../kuro-werewolf-game-d1.js");
const werewolfClient = read("../game-source/published/kuro-game-mwndyotf--903a4c45-37bb-4a4b-a259-a5a8245de998/shared.js");
const daifugoClient = read("../game-source/published/kuro-game-mwq79r56--2eb37847-1b7e-43e4-ad98-901d5b830ac4/extra.js");
const daifugoEngine = read("../kuro-daifugo-game-d1.js");
const daifugoHtml = read("../game-source/published/kuro-game-mwq79r56--2eb37847-1b7e-43e4-ad98-901d5b830ac4/index.html");

const DAIFUGO_ID = "2eb37847-1b7e-43e4-ad98-901d5b830ac4";
const WEREWOLF_ID = "903a4c45-37bb-4a4b-a259-a5a8245de998";

test("D1 API UUID validation is defined and accepts canonical identifiers", () => {
  const declaration = worker.match(/const UUID_RE = \/(.+)\/([a-z]*);/);
  assert.ok(declaration, "worker must define the UUID validator before route use");
  const uuidPattern = new RegExp(declaration[1], declaration[2]);
  assert.equal(uuidPattern.test("faa155cb-2143-4361-9a96-dc759d334e46"), true);
  assert.equal(uuidPattern.test("not-a-uuid"), false);
  assert.match(worker, /handleKuroD1GameCatalogItem[\s\S]*?UUID_RE\.test\(gameId\)/);
});

test("game Worker suspension gates use Supabase while game service data stays in D1", () => {
  assert.match(worker, /readOwnAccountSuspension/);
  assert.match(worker, /checkActiveSuspension\(headers\)/);
  assert.match(worker, /game_scores/);
  assert.doesNotMatch(worker, /FROM account_suspensions/);
  const authority = read("../kuro-account-authority.js");
  assert.match(authority, /rest\/v1\/account_suspensions/);
  assert.match(authority, /Authorization.*Bearer/);
});

test("Worker routes Daifugo game actions to the dedicated D1 engine", () => {
  assert.match(worker, /runKuroD1DaifugoGameAction/);
  for (const action of ["daifugo_ready_set", "daifugo_ready_state", "daifugo_start", "daifugo_state", "daifugo_action"]) {
    assert.ok(worker.includes('"' + action + '"'), action);
  }
  assert.ok(worker.includes(DAIFUGO_ID));
});

test("Worker routes Werewolf actions and personalized state through D1", () => {
  assert.match(worker, /runKuroD1WerewolfAction/);
  assert.match(worker, /readKuroD1WerewolfState/);
  assert.match(worker, /initializeKuroD1WerewolfRoom/);
  assert.match(worker, /joinKuroD1WerewolfRoom/);
  assert.ok(worker.includes(WEREWOLF_ID));
});

test("Daifugo random-match reservations materialize in D1 rather than PostgreSQL", () => {
  assert.match(worker, /daifugo_matchmaking_materialize/);
  assert.match(worker, /INSERT INTO game_online_rooms/);
  assert.match(edge, /"materialize"/);
  assert.doesNotMatch(edge, /kuro_d1_daifugo_materialize_room/);
});

test("Edge Function sends native game actions to D1 and retains verified result sinks", () => {
  assert.match(edge, /requestNativeD1GameAction\(req, game\.id, action/);
  assert.match(edge, /persistDaifugoCompletedResults/);
  assert.match(edge, /persistWerewolfCompletedResults/);
  assert.doesNotMatch(edge, /admin\.rpc\("kuro_werewolf_action"/);
  assert.doesNotMatch(edge, /admin\.rpc\("kuro_daifugo_game_action"/);
});

test("SDK makes Daifugo actions idempotent and caps manual rooms at two players", () => {
  assert.match(sdk, /actionId:\s*createActionId\(\)/);
  assert.match(sdk, /2eb37847-1b7e-43e4-ad98-901d5b830ac4".*\? 2/);
});

test("Data sync does not overwrite D1-authoritative private game state", () => {
  for (const table of [
    "game_daifugo_private_sessions",
    "game_daifugo_room_ready",
    "werewolf_private_sessions",
    "werewolf_action_receipts"
  ]) assert.ok(sync.includes('"' + table + '"'), table);
});

test("Werewolf duplicate concurrent actions cannot overwrite newer private state", () => {
  assert.match(werewolfEngine, /game_data_updated_at IS \? AND changes\(\)=1/);
  assert.match(werewolfEngine, /SELECT \?,\?,\?,\?,\?,\? WHERE changes\(\)=1/);
  assert.match(werewolfEngine, /DELETE FROM werewolf_private_sessions WHERE room_id=\? AND changes\(\)=1/);
});

test("Manual Daifugo room creation and code joining enter the secure ready/start flow", () => {
  assert.match(daifugoClient, /createRoom\(\{maxPlayers:2\}\);\s*await enterDaifugoRandomReady\(room,rules,true\)/);
  assert.match(daifugoClient, /joinRoom\(code\);\s*await enterDaifugoRandomReady\(room,null,true\)/);
  assert.match(daifugoClient, /setDaifugoReady\(daifugoOnlineRoom\.room\.id/);
  assert.match(daifugoClient, /startDaifugoGame\(daifugoOnlineRoom\.room\.id/);
  assert.match(daifugoClient, /manualStart&&isHost&&!finished/);
  assert.match(daifugoClient, /startButton\.disabled=!bothReady/);
  assert.match(daifugoClient, /updateState\(startedState,[\s\S]*?\{hostOnly:true\}\)/);
  assert.ok(daifugoHtml.includes('id="onlineRoomCodeDisplay"'));
  assert.ok(daifugoHtml.includes('id="onlineCopyCode"'));
  assert.ok(daifugoHtml.includes("ルームを作成（2人対戦）"));
});


test("Daifugo and Werewolf win-count leaderboard reads prefer Cloudflare D1", () => {
  // Online settings are handled by the D1 Studio endpoint; win-count leaderboard
  // data is fetched from the D1 leaderboard route and passed through unchanged.
  assert.match(edge, /api\/kuro-d1\/game-settings/);
  assert.match(edge, /D1_WIN_COUNT_RANKING_GAME_IDS/);
  assert.match(edge, /api\/kuro-d1\/leaderboard/);
  assert.match(edge, /!d1Response\.ok \|\| !d1Payload \|\| !Array\.isArray\(d1Payload\.scores\)/);
  assert.match(edge, /\.\.\.d1Payload, source: "cloudflare-d1"/);
  assert.match(worker, /KURO_RANKING_WEREWOLF_ID/);
  assert.match(worker, /isWinCountRanking \? "wins"/);
  const retiredSyncTables = sync.match(/const RETIRED_SYNC_TABLES = new Set\(\[([\s\S]*?)\n\]\);/);
  assert.ok(retiredSyncTables, "retired Supabase table list must exist");
  assert.match(retiredSyncTables[1], /"kuro_game_user_stats"/);
  const syncTargets = sync.match(/const SYNC_TARGETS = Object\.freeze\(\{([\s\S]*?)\n\}\);/);
  assert.ok(syncTargets, "active Supabase sync routes must exist");
  assert.doesNotMatch(syncTargets[1], /"kuro_game_user_stats"/);
});

test("Werewolf client submits authoritative actions through the server action endpoint", () => {
  assert.match(werewolfClient, /invoke\("werewolf_action"/);
  assert.match(werewolfClient, /onlineRoom\.getState\(\)/);
  assert.match(worker, /readKuroD1WerewolfState/);
});


test("Daifugo AI and manual lobbies start automatically after all players are ready", () => {
  const addAiStart = worker.indexOf("async function addKuroD1AiOpponent");
  const addAiEnd = worker.indexOf("async function runKuroD1AiTurns", addAiStart);
  assert.ok(addAiStart >= 0 && addAiEnd > addAiStart);
  const addAiSource = worker.slice(addAiStart, addAiEnd);
  assert.match(addAiSource, /kind: "daifugo-random-match",\s*phase: "ready"/);
  assert.match(addAiSource, /game_daifugo_room_ready/);
  assert.match(daifugoClient, /const bothReady=secureReady\.bothReady===true/);
  assert.match(daifugoClient, /readyState\.manualStart!==true/);
  assert.match(daifugoClient, /readyState\.bothReady&&readyState\.manualStart!==true/);
  assert.match(daifugoClient, /phase:'started',[\s\S]{0,160}readyUserIds:readyState\.readyUserIds/);
  assert.match(daifugoClient, /if\(readyState\.phase==='started'\)/);
});

test("Daifugo AI result sink routes server-verified CPU wins to the dedicated bot ranking", () => {
  assert.match(edge, /const rankingMode = hasAiOpponent \? "wins-bot" : "wins-online"/);
  assert.match(edge, /mode: rankingMode/);
  assert.match(edge, /source: "daifugo-server", serverVerified: true/);
  assert.match(edge, /if \(game\.id === DAIFUGO_GAME_ID && mode === "wins-bot"\)/);
  assert.match(edge, /大富豪のCPU戦ランキングはサーバー検証方式への移行中です/);
  assert.match(worker, /json_extract\(s\.metadata, '\$\.source'\) = 'daifugo-server'/);
  assert.match(worker, /json_extract\(s\.metadata, '\$\.serverVerified'\) = 1/);
  assert.match(worker, /json_extract\(s\.metadata, '\$\.opponentMode'\) = 'ai'/);
  assert.match(worker, /\["wins-online", "wins-bot"\]\.includes\(mode\)/);
  assert.doesNotMatch(worker, /unavailableReason: "CPU戦のサーバー検証移行中です。"/);
});


test("Daifugo lobby updates preserve the server-owned AI registration", () => {
  const registered = {
    kind: "daifugo-random-match",
    phase: "ready",
    kuroAi: {
      enabled: true,
      aiId: "kuro-ai-main",
      playerId: "00000000-0000-4000-8000-0000000000a1",
      difficulty: "hard",
      addedBy: "human-host"
    }
  };
  const countdown = preserveKuroAiRoomMetadata(registered, {
    kind: "daifugo-random-match",
    phase: "countdown",
    startedAt: 123456,
    rules: { revolution: true }
  });
  assert.deepEqual(countdown.kuroAi, registered.kuroAi);
  assert.equal(countdown.phase, "countdown");
  assert.deepEqual(countdown.rules, { revolution: true });

  const started = preserveKuroAiRoomMetadata(countdown, {
    kind: "daifugo-random-match",
    phase: "started",
    startedAt: 123456,
    rules: { revolution: true }
  });
  assert.deepEqual(started.kuroAi, registered.kuroAi);
});

test("Clients cannot create or replace the server-owned AI registration", () => {
  const forged = {
    enabled: true,
    aiId: "kuro-ai-main",
    playerId: "attacker-controlled-id",
    difficulty: "expert"
  };
  const withoutAi = preserveKuroAiRoomMetadata({}, {
    kind: "daifugo-random-match",
    kuroAi: forged
  });
  assert.equal(Object.hasOwn(withoutAi, "kuroAi"), false);

  const registered = {
    kuroAi: {
      enabled: true,
      aiId: "kuro-ai-main",
      playerId: "00000000-0000-4000-8000-0000000000a1",
      difficulty: "normal"
    }
  };
  const attemptedReplacement = preserveKuroAiRoomMetadata(registered, {
    kind: "daifugo-random-match",
    kuroAi: forged
  });
  assert.deepEqual(attemptedReplacement.kuroAi, registered.kuroAi);
});



test("D1 Daifugo and Seven matchmaking allocate up to three AI seats inside four-player rooms", () => {
  assert.match(worker, /currentGame\.maxAiPerRoom/);
    assert.match(worker, /ORDER BY is_ai ASC,created_at ASC,user_id ASC LIMIT 4/);
  assert.match(worker, /gameId, roomCode, hostPlayerId, 4, playerIds\.length/);
  assert.match(worker, /if \(playerIds\.length < 2 \|\| playerIds\.length > 4/);
  assert.doesNotMatch(worker, /participant_type|ai_job_id|ai_test_mode|ai_difficulty/);
});

test("server-owned AI release descriptors survive client lobby updates", () => {
  const room = {
    kuroAiPlayers: [
      { playerId: "00000000-0000-4000-8000-123456789abc", difficulty: "hard", testMode: true },
      { playerId: "00000000-0000-4000-8000-123456789def", difficulty: "normal", testMode: true }
    ],
    kuroAiTestMode: true
  };
  const next = preserveKuroAiRoomMetadata(room, { phase: "started", rules: { revolution: true } });
  assert.deepEqual(next.kuroAiPlayers, room.kuroAiPlayers);
  assert.equal(next.kuroAiTestMode, true);
  const forged = preserveKuroAiRoomMetadata({}, {
    phase: "started",
    kuroAiPlayers: [{ playerId: "attacker-controlled-id" }]
  });
  assert.equal(Object.hasOwn(forged, "kuroAiPlayers"), false);
});

test("UNON matchmaking join and room materialization use Cloudflare D1", () => {
  assert.match(worker, /if \(queueAction === "materialize"\)/);
  assert.match(worker, /INSERT INTO game_online_rooms\(id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at,game_data\)/);
  assert.match(worker, /const maxAllowed = gameId === sevensGameId \|\| gameId === unonGameId \? 4/);
  assert.match(worker, /if \(queueAction === "materialize"\)/);
  assert.match(worker, /playerIds.length < 2 \|\| playerIds.length > 4/);
  assert.match(worker, /game_online_rooms\(id,game_id,room_code,host_user_id,max_players,player_count,status,created_at,expires_at,game_data\)/);
  assert.match(edge, /const D1_ROOM_SUPABASE_NATIVE_GAMES = new Set<string>\(\)/);
  assert.match(edge, /"materialize"/);
  assert.match(edge, /req, game\.id, "unon", "materialize"/);
  assert.match(edge, /if \(isCancel\)[\s\S]*?kuro_d1_native_match_materialize_room/);
});


test("Tic-tac-toe ranking reads verified HARD CPU events from D1", () => {
  assert.ok(worker.includes("game_tictactoe_verified_events e"));
  assert.ok(worker.includes("e.cpu_difficulty = 'HARD'"));
  assert.ok(worker.includes("current_streak"));
  assert.ok(edge.includes("api/kuro-d1/leaderboard"));
  assert.ok(edge.includes('rankingUrl.searchParams.set("viewerId", viewer.id)'));
  assert.equal(edge.includes('admin.from("game_tictactoe_verified_events")'), false);
  assert.equal(edge.includes('admin.from("kuro_game_user_stats")'), false);
});

test("Seven Narabe ranking has no fallback to retired Supabase game tables", () => {
  assert.ok(edge.includes('if (action === "sevens_leaderboard")'));
  assert.ok(edge.includes("api/kuro-d1/leaderboard"));
  assert.equal(edge.includes('admin.from("kuro_game_user_stats")'), false);
});


test("Seven verified placements are written to D1 instead of the retired Supabase result table", () => {
  assert.ok(edge.includes('requestD1GameResult("record_event"'));
  assert.ok(edge.includes('source: "sevens-server"'));
  assert.equal(edge.includes('admin.from("game_sevens_results")'), false);
});


test("UNON online rankings always use the wins metric instead of inferring it from existing rows", () => {
  const rankingStart = worker.indexOf("const isWinCountRanking =");
  const rankingEnd = worker.indexOf("const canonicalMetric", rankingStart);
  assert.ok(rankingStart >= 0 && rankingEnd > rankingStart);
  const metricSelection = worker.slice(rankingStart, rankingEnd);
  assert.match(metricSelection, /gameId === KURO_RANKING_UNON_ID && \["wins-online", "wins-solo"\]\.includes\(mode\)/);
});

test("Number Guess ranking excludes legacy rows explicitly marked rankingEligible false", () => {
  const numberStart = worker.indexOf('if (gameId === KURO_RANKING_NUMBER_ID)');
  const numberEnd = worker.indexOf('let metadataFilter = "";', numberStart);
  assert.ok(numberStart >= 0 && numberEnd > numberStart);
  const numberRankingSql = worker.slice(numberStart, numberEnd);
  assert.match(numberRankingSql, /json_extract\(s\.metadata, '\$\.verifiedRanking'\) = 'number-guess-v1'/);
  assert.match(numberRankingSql, /COALESCE\(json_extract\(s\.metadata, '\$\.rankingEligible'\), 1\) <> 0/);
  assert.match(numberRankingSql, /s\.best_time_us >= 400000/);
  assert.match(numberRankingSql, /ORDER BY s\.best_time_us ASC/);
});

test("Daifugo manual room creation and joining enter the secure ready/start flow", () => {
  assert.match(daifugoClient, /createRoom\(\{maxPlayers:2\}\);\s*await enterDaifugoRandomReady\(room,rules,true\)/);
  assert.match(daifugoClient, /joinRoom\(code\);\s*await enterDaifugoRandomReady\(room,null,true\)/);
  assert.match(daifugoClient, /setDaifugoReady\(daifugoOnlineRoom\.room\.id/);
  assert.match(daifugoClient, /startDaifugoGame\(daifugoOnlineRoom\.room\.id/);
  assert.match(daifugoClient, /manualStart&&isHost&&!finished/);
  assert.ok(daifugoClient.includes("startButton.disabled=!bothReady"));
  assert.match(daifugoClient, /updateState\(startedState,[\s\S]*?\{hostOnly:true\}\)/);
  assert.match(sdk, /hostOnly: !!\(options && options\.hostOnly\)/);
  assert.ok(daifugoHtml.includes('id="onlineStartGame"'));
  assert.ok(daifugoHtml.includes("ルームを作成（2人対戦）"));
});


test("Daifugo completion includes every seat for authoritative AI ranking classification", () => {
  assert.match(daifugoEngine, /playerIds:\s*Array\.isArray\(publicState\.players\)/);
  assert.match(edge, /const rawPlayerIds = item\.playerIds/);
  assert.match(edge, /hasDaifugoAiParticipant\(playerIds, winnerId, loserId\)/);
});
