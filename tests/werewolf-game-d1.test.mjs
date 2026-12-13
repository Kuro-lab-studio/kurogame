import test from "node:test";
import assert from "node:assert/strict";
import {
  personalizedState,
  roleListFromConfig,
  countFaction
} from "../kuro-werewolf-game-d1.js";

const players = [
  { uid: "wolf-a", name: "Wolf A", isAlive: true },
  { uid: "wolf-b", name: "Wolf B", isAlive: true },
  { uid: "seer-a", name: "Seer A", isAlive: true },
  { uid: "guard-a", name: "Guard A", isAlive: true },
  { uid: "villager-a", name: "Villager A", isAlive: true }
];
const privateState = {
  roles: {
    "wolf-a": "werewolf",
    "wolf-b": "werewolf",
    "seer-a": "seer",
    "guard-a": "guard",
    "villager-a": "villager"
  },
  votes: {
    "wolf-a": "villager-a",
    "seer-a": "guard-a",
    "villager-a": "wolf-a"
  },
  confirmedPlayers: ["wolf-a", "seer-a"],
  isTieVote: false,
  nightActions: {
    werewolf: { "wolf-a": "villager-a", "wolf-b": "guard-a" },
    seer: { "seer-a": "wolf-b" },
    guard: { "guard-a": "villager-a" }
  },
  seerLogs: [
    { seerUid: "seer-a", day: 1, targetName: "Wolf B", isWerewolf: true },
    { seerUid: "seer-b", day: 1, targetName: "Villager A", isWerewolf: false }
  ],
  mediumLogs: [
    { day: 1, targetName: "Villager A", isWerewolf: false }
  ]
};
const baseData = {
  status: "playing",
  rolesConfig: { werewolf: 2, seer: 1, guard: 1, medium: 0, madman: 0 },
  players,
  gameState: { roundId: "round-1", day: 1, phase: "night", votedCount: 3 }
};

test("Werewolf personal state exposes only the viewer's own role to a villager", () => {
  const result = personalizedState(baseData, privateState, "villager-a");
  const roles = Object.fromEntries(result.players.map(player => [player.uid, player.role]));
  assert.deepEqual(roles, {
    "wolf-a": null,
    "wolf-b": null,
    "seer-a": null,
    "guard-a": null,
    "villager-a": "villager"
  });
  assert.deepEqual(result.gameState.votes, { "villager-a": "wolf-a" });
  assert.deepEqual(result.gameState.nightActions.werewolf, {});
  assert.deepEqual(result.gameState.nightActions.seer, {});
  assert.deepEqual(result.gameState.nightActions.guard, {});
  assert.deepEqual(result.gameState.seerLogs, []);
  assert.deepEqual(result.gameState.mediumLogs, []);
});

test("Werewolf sees teammates and shared wolf choices, but not seer or medium secrets", () => {
  const result = personalizedState(baseData, privateState, "wolf-a");
  const roles = Object.fromEntries(result.players.map(player => [player.uid, player.role]));
  assert.equal(roles["wolf-a"], "werewolf");
  assert.equal(roles["wolf-b"], "werewolf");
  assert.equal(roles["seer-a"], null);
  assert.deepEqual(result.gameState.nightActions.werewolf, privateState.nightActions.werewolf);
  assert.deepEqual(result.gameState.nightActions.seer, {});
  assert.deepEqual(result.gameState.nightActions.guard, {});
  assert.deepEqual(result.gameState.seerLogs, []);
  assert.deepEqual(result.gameState.mediumLogs, []);
});

test("Seer receives their own investigation result only", () => {
  const result = personalizedState(baseData, privateState, "seer-a");
  assert.equal(result.players.find(player => player.uid === "seer-a").role, "seer");
  assert.equal(result.players.find(player => player.uid === "wolf-b").role, null);
  assert.deepEqual(result.gameState.nightActions.seer, {
    "seer-a": { targetUid: "wolf-b", isWerewolf: true }
  });
  assert.deepEqual(result.gameState.seerLogs, [privateState.seerLogs[0]]);
  assert.deepEqual(result.gameState.nightActions.werewolf, {});
  assert.deepEqual(result.gameState.mediumLogs, []);
});

test("Guard receives only their own guard target", () => {
  const result = personalizedState(baseData, privateState, "guard-a");
  assert.equal(result.players.find(player => player.uid === "guard-a").role, "guard");
  assert.deepEqual(result.gameState.nightActions.guard, {
    "guard-a": "villager-a"
  });
  assert.deepEqual(result.gameState.nightActions.werewolf, {});
  assert.deepEqual(result.gameState.nightActions.seer, {});
});

test("Medium logs are private to the medium role", () => {
  const withMedium = { ...baseData, players: [...players, { uid: "medium-a", name: "Medium", isAlive: true }] };
  const withMediumPrivate = {
    ...privateState,
    roles: { ...privateState.roles, "medium-a": "medium" }
  };
  const medium = personalizedState(withMedium, withMediumPrivate, "medium-a");
  const villager = personalizedState(withMedium, withMediumPrivate, "villager-a");
  assert.deepEqual(medium.gameState.mediumLogs, privateState.mediumLogs);
  assert.deepEqual(villager.gameState.mediumLogs, []);
});

test("Gameover reveals final roles to every participant", () => {
  const result = personalizedState({ ...baseData, status: "gameover" }, privateState, "villager-a");
  const roles = Object.fromEntries(result.players.map(player => [player.uid, player.role]));
  assert.equal(roles["wolf-a"], "werewolf");
  assert.equal(roles["wolf-b"], "werewolf");
  assert.equal(roles["seer-a"], "seer");
  assert.equal(roles["guard-a"], "guard");
  assert.equal(roles["villager-a"], "villager");
});

test("Werewolf role assignment creates the configured distribution and fills villagers", () => {
  const roles = roleListFromConfig({ werewolf: 2, seer: 1, guard: 1, medium: 0, madman: 1 }, 7);
  assert.equal(roles.length, 7);
  assert.equal(roles.filter(role => role === "werewolf").length, 2);
  assert.equal(roles.filter(role => role === "seer").length, 1);
  assert.equal(roles.filter(role => role === "guard").length, 1);
  assert.equal(roles.filter(role => role === "madman").length, 1);
  assert.equal(roles.filter(role => role === "villager").length, 2);
  assert.throws(
    () => roleListFromConfig({ werewolf: 2, seer: 2, guard: 1, medium: 0, madman: 0 }, 4),
    /ROLE_COUNT_EXCEEDS_PLAYERS/
  );
});

test("Werewolf faction win detection uses living players only", () => {
  assert.deepEqual(countFaction([
    { uid: "w1", isAlive: false },
    { uid: "w2", isAlive: true },
    { uid: "h1", isAlive: true },
    { uid: "h2", isAlive: false }
  ], { w1: "werewolf", w2: "werewolf", h1: "villager", h2: "seer" }), {
    winner: "werewolves",
    reason: "生存している人狼の数が人間と同数以上になり、村は制圧されました！"
  });
  assert.equal(countFaction(
    [{ uid: "w1", isAlive: false }, { uid: "h1", isAlive: true }],
    { w1: "werewolf", h1: "villager" }
  ).winner, "villagers");
});
