import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const fpsRoot = "../game-source/published/fps-v23--804a2b62-28e5-4e4a-a60e-f6c0386e819b/";
const html = readFileSync(new URL(fpsRoot + "index.html", import.meta.url), "utf8");
const js = readFileSync(new URL(fpsRoot + "shared.js", import.meta.url), "utf8");

function sourceBlock(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, "start marker missing: " + startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, "end marker missing: " + endMarker);
  return source.slice(start, end);
}

test("Block FPS menu has one online lobby and no obsolete screens or duplicate IDs", () => {
  const ids = [...html.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, "HTML IDs must be unique");

  for (const id of [
    "go", "goNet", "soloSettings", "lobby", "scrMain", "scrRoom",
    "connectBadge", "connectText", "onlineActions", "lbConnect",
    "btnQuick", "roomList", "jcCode", "btnJoin", "btnCreate",
    "crPanel", "crMax", "crOk", "btnRefresh", "rmStart", "rmLeave"
  ]) {
    assert.ok(ids.includes(id), "required menu element missing: " + id);
  }

  assert.ok(!ids.includes("scrConnect"), "the separate connection screen should be removed");
  assert.ok(!ids.includes("scrCreate"), "room creation should stay in the lobby");
  assert.ok(!ids.includes("lbBack"), "duplicate back button should be removed");
  assert.match(js, /var MENU_TEXT = \$('ovText'\)\.textContent, SCRS = \['scrMain', 'scrRoom'\]/);
  assert.doesNotMatch(js, /\\$\\('lbBack'\\)/);
});

test("online account state toggles the authenticated lobby actions", () => {
  const block = sourceBlock(js, "function setLobbyConnected(connected) {", "function lobbyScr(n) {");
  const elements = {
    connectBadge: {}, connectText: {}, mainName: {}, lbConnect: {}, onlineActions: {}
  };
  const context = {
    NET: { name: "Player One" },
    $: id => elements[id]
  };
  vm.runInNewContext(block + "\\nglobalThis.setLobbyConnected = setLobbyConnected;", context);

  context.setLobbyConnected(false);
  assert.equal(elements.connectBadge.textContent, "未接続");
  assert.equal(elements.onlineActions.hidden, true);
  assert.equal(elements.mainName.textContent, "KUROアカウント未接続");

  context.setLobbyConnected(true);
  assert.equal(elements.connectBadge.textContent, "接続済み");
  assert.equal(elements.onlineActions.hidden, false);
  assert.equal(elements.mainName.textContent, "Player One");
  assert.equal(elements.lbConnect.textContent, "アカウントを再確認");
});

test("lobby actions are serialized and their buttons are restored", async () => {
  const block = sourceBlock(js, "var lobbyActionBusy = false;", "function setLobbyConnected(connected) {");
  const ids = ["btnQuick", "btnJoin", "btnCreate", "crOk", "btnRefresh", "roomRow"];
  const elements = Object.fromEntries(ids.map(id => [id, { disabled: false }]));
  const messages = [];
  const context = {
    $: id => elements[id],
    setMsg: (id, message) => messages.push([id, message])
  };
  vm.runInNewContext(block + "\\nglobalThis.runLobbyAction = runLobbyAction;", context);

  let finishFirst;
  const first = context.runLobbyAction(
    () => new Promise(resolve => { finishFirst = resolve; }),
    elements.roomRow
  );
  await Promise.resolve();

  for (const id of ["btnQuick", "btnJoin", "btnCreate", "crOk", "btnRefresh", "roomRow"]) {
    assert.equal(elements[id].disabled, true, id + " should be disabled while a room action is active");
  }

  let duplicateRan = false;
  const duplicate = await context.runLobbyAction(() => { duplicateRan = true; });
  assert.equal(duplicate, false);
  assert.equal(duplicateRan, false, "a second click must not start another room action");

  finishFirst();
  assert.equal(await first, true);
  for (const id of ids) assert.equal(elements[id].disabled, false, id + " should be enabled again");
});

test("reopening the online lobby refreshes room availability and join errors remain visible", () => {
  assert.match(js, /showLobby\\('scrMain'\\);\\s*if \\(NET\\.id\\) void netRefreshRooms\\(\\);/);
  assert.match(
    js,
    /var joinErrorText = error && error\\.message \\|\\| 'ルームに参加できませんでした。';[\\s\\S]*?await netRefreshRooms\\(\\);[\\s\\S]*?setMsg\\('mainMsg', joinErrorText\\);/
  );
  assert.match(js, /function \\(\\) \\{ void runLobbyAction\\(function \\(\\) \\{ return netQuickMatch\\(\\); \}/);
  assert.match(js, /return netCreateRoom\\(\\+\\$\\('crMax'\\)\\.value\\)/);
});
