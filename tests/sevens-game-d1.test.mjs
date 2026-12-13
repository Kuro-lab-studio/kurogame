import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  applySevensAction,
  applySevensDeparture,
  findSevensActionReceipt,
  buildSevensInitialState
} from "../kuro-sevens-game-d1.js";

const users = [
  { userId: "11111111-1111-4111-8111-111111111111", displayName: "A" },
  { userId: "22222222-2222-4222-8222-222222222222", displayName: "B" },
  { userId: "33333333-3333-4333-8333-333333333333", displayName: "C" },
  { userId: "44444444-4444-4444-8444-444444444444", displayName: "D" }
];

function zeroRng(max) { return 0; }
function emptySession(playerCount = 2) {
  const players = users.slice(0, playerCount);
  const state = buildSevensInitialState(players, zeroRng);
  return state;
}

test("initial state builds the 48-card deck, exposes no opponents' hands, and places all sevens", () => {
  const state = buildSevensInitialState(users, zeroRng);
  assert.equal(Object.values(state.hands).flat().length, 48);
  assert.deepEqual(Object.values(state.hands).map(hand => hand.length), [12, 12, 12, 12]);
  assert.deepEqual(state.public.board.map(row => row[7]), [true, true, true, true]);
  assert.equal(state.public.currentUserId, users[0].userId);
  assert.equal(state.public.players[2].cardCount, 12);
  assert.equal(state.public.phase, "playing");
});

test("start state deals evenly for two and three players", () => {
  assert.deepEqual(Object.values(buildSevensInitialState(users.slice(0, 2), zeroRng).hands).map(x => x.length), [24, 24]);
  assert.deepEqual(Object.values(buildSevensInitialState(users.slice(0, 3), zeroRng).hands).map(x => x.length), [16, 16, 16]);
});

test("invalid player counts and duplicate player IDs are rejected", () => {
  assert.throws(() => buildSevensInitialState(users.slice(0, 1)), /SEVENS_REQUIRES_TWO_TO_FOUR_PLAYERS/);
  assert.throws(() => buildSevensInitialState([users[0], users[0]]), /ROOM_MEMBERSHIP_REQUIRED/);
});

test("a playable adjacent card updates the board, hand count, versioned delta, and next turn", () => {
  const state = emptySession(2);
  const actor = users[0].userId;
  state.hands[actor] = [{ s: 0, r: 6 }, { s: 1, r: 9 }];
  state.hands[users[1].userId] = [];
  state.public.players[0].cardCount = 2;
  state.public.players[1].cardCount = 0;
  const result = applySevensAction(state, actor, "play", 0, 6, 2);
  assert.equal(result.state.public.board[0][6], true);
  assert.equal(result.state.public.players[0].cardCount, 1);
  assert.equal(result.delta.version, 2);
  assert.equal(result.delta.currentUserId, users[1].userId);
  assert.deepEqual(result.delta.boardChanges, [{ s: 0, r: 6, value: true }]);
});

test("the server rejects cards not in hand, non-adjacent cards, and playing out of turn", () => {
  const state = emptySession(2);
  state.hands[users[0].userId] = [{ s: 0, r: 5 }];
  assert.throws(() => applySevensAction(state, users[0].userId, "play", 0, 6, 2), /SEVENS_CARD_NOT_IN_HAND/);
  assert.throws(() => applySevensAction(state, users[0].userId, "play", 0, 5, 2), /SEVENS_CARD_NOT_PLAYABLE/);
  assert.throws(() => applySevensAction(state, users[1].userId, "pass", null, null, 2), /SEVENS_NOT_YOUR_TURN/);
});

test("players cannot pass while holding any playable card", () => {
  const state = emptySession(2);
  state.hands[users[0].userId] = [{ s: 2, r: 6 }];
  assert.throws(() => applySevensAction(state, users[0].userId, "pass", null, null, 2), /SEVENS_PASS_WHEN_PLAYABLE/);
});

test("action receipts allow the server to recognize retried actions without mutating game state twice", () => {
  const state = emptySession(2);
  const actor = users[0].userId;
  state.hands[actor] = [{ s: 0, r: 6 }, { s: 1, r: 9 }];
  const actionId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const first = applySevensAction(state, actor, "play", 0, 6, 2, actionId);
  const receipt = findSevensActionReceipt(first.state, actionId);
  assert.equal(receipt.version, 2);
  assert.deepEqual(receipt.delta, first.delta);
  assert.equal(findSevensActionReceipt(first.state, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"), null);
});

test("the fourth pass busts the player and moves every remaining card onto the board", () => {
  const state = emptySession(2);
  state.hands[users[0].userId] = [{ s: 0, r: 1 }, { s: 2, r: 13 }];
  state.public.players[0].passes = 3;
  state.public.board[0][2] = false;
  state.public.board[2][12] = false;
  const result = applySevensAction(state, users[0].userId, "pass", null, null, 2);
  assert.equal(result.state.public.players[0].status, "bust");
  assert.equal(result.state.public.players[0].cardCount, 0);
  assert.equal(result.state.hands[users[0].userId].length, 0);
  assert.equal(result.state.public.board[0][1], true);
  assert.equal(result.state.public.board[2][13], true);
  assert.equal(result.delta.clearHand, true);
});

test("a completed match returns the original placement-based rating deltas", () => {
  const state = emptySession(4);
  const actor = users[0].userId;
  state.hands[actor] = [{ s: 0, r: 6 }];
  state.public.players[1].status = "done";
  state.public.players[2].status = "bust";
  state.public.players[3].status = "done";
  state.public.finishUserIds = [users[1].userId, users[3].userId];
  state.public.bustUserIds = [users[2].userId];
  const result = applySevensAction(state, actor, "play", 0, 6, 2);
  assert.equal(result.finished, true);
  assert.equal(result.state.public.phase, "finished");
  assert.deepEqual(result.state.public.rankingUserIds, [
    users[1].userId, users[3].userId, users[0].userId, users[2].userId
  ]);
  assert.deepEqual(result.completedResults.map(x => [x.placement, x.ratingDelta]), [
    [1, 24], [2, 8], [3, -8], [4, -24]
  ]);
});

test("leaving player is marked as bust and their hand is exposed on the board", () => {
  const state = emptySession(3);
  const departed = users[1].userId;
  state.hands[departed] = [{ s: 1, r: 6 }, { s: 3, r: 8 }];
  state.public.players[1].cardCount = 2;
  const result = applySevensDeparture(state, departed, 2);
  assert.ok(result);
  assert.equal(result.state.public.players[1].status, "bust");
  assert.equal(result.state.public.board[1][6], true);
  assert.equal(result.state.public.board[3][8], true);
  assert.equal(result.delta.action, "leave");
});

test("when the active player leaves, the next turn follows the original circular player order", () => {
  const state = emptySession(4);
  state.public.currentUserId = users[1].userId;
  const result = applySevensDeparture(state, users[1].userId, 2);
  assert.equal(result.state.public.currentUserId, users[2].userId);
  assert.equal(result.state.public.players[1].status, "bust");
});

test("finished result set maps the first place to 24 and second place to -24 in a two-player game", () => {
  const state = emptySession(2);
  state.hands[users[0].userId] = [{ s: 0, r: 6 }];
  state.public.players[1].status = "bust";
  state.public.finishUserIds = [];
  state.public.bustUserIds = [users[1].userId];
  const result = applySevensAction(state, users[0].userId, "play", 0, 6, 2);
  assert.deepEqual(result.completedResults.map(x => x.ratingDelta), [24, -24]);
});

test("Worker and Edge Function route Seven gameplay and verified results through D1", () => {
  const worker = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
  const edge = fs.readFileSync(new URL("../supabase/functions/kurogames-online/index.ts", import.meta.url), "utf8");
  const sync = fs.readFileSync(new URL("../kuro-data-sync.js", import.meta.url), "utf8");

  assert.match(worker, /runKuroD1SevensGameAction\(onlineDb, userId, action, body\)/);
  assert.match(worker, /ensureKuroD1SevensMatchRoom\(queue, queueRoomId, playerIds, queueNow\)/);
  assert.match(worker, /const isSevensGameAction/);
  assert.match(edge, /requestSevensD1Action\(req, game.id, action/);
  assert.match(edge, /isPersistableSevensResultUserId\(row\.user_id\)/);
  assert.match(edge, /requestD1GameResult\("record_event"/);
  assert.match(edge, /source: "sevens-server"/);
  assert.doesNotMatch(edge, /admin\.from\("game_sevens_results"\)/);
  assert.match(sync, /"game_sevens_private_sessions", "game_sevens_room_votes"/);

  const gameStart = edge.indexOf('if (\n    action === "sevens_game_start"');
  const gameEnd = edge.indexOf('if (action === "sevens_leaderboard")', gameStart);
  assert.ok(gameStart >= 0 && gameEnd > gameStart);
  const gameRoute = edge.slice(gameStart, gameEnd);
  assert.match(gameRoute, /requestSevensD1Action/);
  assert.doesNotMatch(gameRoute, /admin\.rpc\("kuro_sevens_game_(?:start|sync|state|action)"/);

  const roomStart = edge.indexOf('if (action === "room_list"');
  const roomEnd = edge.indexOf('if (action === "room_list")', roomStart + 10);
  assert.ok(roomStart >= 0 && roomEnd > roomStart);
  const roomRoute = edge.slice(roomStart, roomEnd);
  assert.match(roomRoute, /game\.id === SEVENS_GAME_ID/);
  assert.match(roomRoute, /requestSevensD1Action/);
});

test("Sevens manual and heartbeat departures release queue tickets and close undersized lobbies", () => {
  const source = fs.readFileSync(new URL("../kuro-sevens-game-d1.js", import.meta.url), "utf8");
  assert.match(source, /DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=\? AND user_id=\? AND room_id=\?/);
  assert.match(source, /Number\(remaining\.member_count \|\| 0\) < 2/);
  assert.match(source, /DELETE FROM kuro_d1_matchmaking_queue WHERE game_id=\? AND room_id=\? AND status='matched'/);
});
