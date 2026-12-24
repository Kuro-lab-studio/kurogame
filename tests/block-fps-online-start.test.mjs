import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const sdk = readFileSync(new URL("../game-studio/kurog-online.js", import.meta.url), "utf8");
const fps = readFileSync(new URL("../game-source/published/fps-v23--804a2b62-28e5-4e4a-a60e-f6c0386e819b/shared.js", import.meta.url), "utf8");
const launcher = readFileSync(new URL("../games/play/launcher.js", import.meta.url), "utf8");
const workerTests = readFileSync(new URL("./online-room-worker.test.mjs", import.meta.url), "utf8");

function block(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, "missing start marker: " + startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, "missing end marker: " + endMarker);
  return source.slice(start, end);
}

test("Durable Objects host-start update runs without an out-of-scope options variable", async () => {
  const durableStart = sdk.indexOf("async function connectRoomDurable(");
  assert.notEqual(durableStart, -1);
  const method = block(
    sdk.slice(durableStart),
    "    async updateHostState(state, expectedUpdatedAt) {",
    "    async sendHostGamePatch(patch) {"
  ).trim().replace(/,$/, "");

  const requests = [];
  const notifications = [];
  const context = {
    session: { user: { id: "fps-host" } },
    sendRequest: async (type, payload) => {
      requests.push({ type, payload });
      return { conflict: false, updatedAt: 1234 };
    },
    emitMessage: message => notifications.push(message)
  };
  // Intentionally do not define options: updateHostState must not depend on it.
  vm.runInNewContext("globalThis.connection = { " + method + " };", context);

  const nextState = {
    phase: "playing",
    matchId: "fps-test-match",
    startedAt: 1234,
    players: [{ id: "fps-host", name: "Host" }, { id: "fps-peer", name: "Peer" }]
  };
  const result = await context.connection.updateHostState(nextState, null);

  assert.equal(requests.length, 1);
  assert.equal(requests[0].type, "host-state-update");
  assert.equal(requests[0].payload.hostOnly, true);
  assert.equal(JSON.stringify(requests[0].payload.state), JSON.stringify(nextState));
  assert.equal(result.conflict, false);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].type, "room-state-updated");
  assert.equal(notifications[0].from, "fps-host");
  assert.equal(notifications[0].data.state.phase, "playing");
});

test("Block FPS host start persists a playing state only after two players join", () => {
  const hostStart = block(fps, "async function netHostStartGame() {", "function netSpawn() {");
  assert.ok(hostStart.includes("NET.room.host !== NET.id"));
  assert.ok(hostStart.includes("NET.room.players.length < 2"));
  assert.ok(hostStart.includes("await NET.connection.getDurableState()"));
  assert.ok(hostStart.includes("phase: 'playing'"));
  assert.ok(hostStart.includes("await NET.connection.updateHostState(next"));
  assert.ok(hostStart.includes("netStart()"));
});

test("Block FPS clients start when the room durable state changes to playing", () => {
  const handler = block(fps, "function netHandleMessage(message) {", "function netAttachRoom(connection) {");
  assert.ok(handler.includes("message.type === 'room-state-updated'"));
  assert.ok(handler.includes("nextState.phase === 'playing') netStart()"));
  assert.ok(handler.includes("message.type === 'fps-state'"));
});

test("Block FPS launcher loads the refreshed online SDK cache key", () => {
  assert.ok(launcher.includes('/game-studio/kurog-online.js?v=20261224-fps-online-start-fix1'));
});

test("online room worker tests cover host-only state persistence and peer broadcast", () => {
  assert.ok(workerTests.includes("host state updates persist in the room DO before broadcasting to peers"));
  assert.ok(workerTests.includes("Durable Object rejects stale state updates instead of overwriting newer turns"));
  assert.ok(workerTests.includes("Block FPS position events are validated and broadcast to peers"));
});
