import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDeck,
  createCombination,
  beatsCombination,
  validateDaifugoPlayers,
  nextDaifugoPlayer
} from "../kuro-daifugo-game-d1.js";

const suits = ["♠", "♥", "♦", "♣"];
function card(id, rank, suit = suits[0], joker = false) {
  return { id, rank, suit, joker };
}

test("Daifugo deck has 52 cards without Joker and 53 with Joker", () => {
  const withoutJoker = buildDeck(false);
  const withJoker = buildDeck(true);
  assert.equal(withoutJoker.length, 52);
  assert.equal(withJoker.length, 53);
  assert.equal(new Set(withJoker.map(value => value.id)).size, 53);
  assert.equal(withJoker.filter(value => value.joker).length, 1);
});

test("Daifugo accepts single cards and same-rank sets with at most one Joker", () => {
  assert.deepEqual(createCombination([card(0, 3)]), {
    count: 1, comboRank: 3, hasJoker: false
  });
  assert.deepEqual(createCombination([
    card(0, 7, "♠"), card(13, 7, "♥"), card(52, 16, "", true)
  ]), {
    count: 3, comboRank: 7.01, hasJoker: true
  });
});

test("Daifugo rejects mixed-rank sets, two Jokers, and invalid card counts", () => {
  assert.throws(
    () => createCombination([card(0, 4), card(1, 5)]),
    /DAIFUGO_INVALID_COMBINATION/
  );
  assert.throws(
    () => createCombination([card(0, 4), card(52, 16, "", true), card(53, 16, "", true)]),
    /DAIFUGO_INVALID_COMBINATION/
  );
  assert.throws(() => createCombination([]), /DAIFUGO_INVALID_CARD_COUNT/);
  assert.throws(() => createCombination([1, 2, 3, 4, 5].map((id) => card(id, 8))),
    /DAIFUGO_INVALID_CARD_COUNT/);
});

test("normal order and revolution reverse combo strength", () => {
  const previous = { count: 1, comboRank: 9, cards: [card(6, 9)] };
  const higher = { count: 1, comboRank: 10, hasJoker: false, cards: [card(7, 10)] };
  const lower = { count: 1, comboRank: 8, hasJoker: false, cards: [card(5, 8)] };
  assert.equal(beatsCombination(higher, previous, false, false), true);
  assert.equal(beatsCombination(lower, previous, false, false), false);
  assert.equal(beatsCombination(lower, previous, true, false), true);
  assert.equal(beatsCombination(higher, previous, true, false), false);
});

test("Joker single beats natural cards; spade-three can beat a Joker when enabled", () => {
  const natural = { count: 1, comboRank: 15, cards: [card(12, 15)] };
  const joker = { count: 1, comboRank: 16, hasJoker: true, cards: [card(52, 16, "", true)] };
  const spadeThree = { count: 1, comboRank: 3, hasJoker: false, cards: [card(0, 3, "♠")] };
  assert.equal(beatsCombination(joker, natural, false, false), true);
  assert.equal(beatsCombination(natural, joker, false, false), false);
  assert.equal(beatsCombination(spadeThree, joker, false, true), true);
  assert.equal(beatsCombination(spadeThree, joker, false, false), false);
});

test("Daifugo only allows a response with the same number of cards", () => {
  const previous = { count: 2, comboRank: 8, cards: [card(0, 8), card(13, 8)] };
  const oneCard = { count: 1, comboRank: 9, hasJoker: false, cards: [card(6, 9)] };
  assert.throws(
    () => beatsCombination(oneCard, previous, false, false),
    /DAIFUGO_WRONG_CARD_COUNT/
  );
});

test("Daifugo accepts two to four distinct players and rejects out-of-range rooms", () => {
  for (const count of [2, 3, 4]) {
    const ids = Array.from({ length: count }, (_, index) => "player-" + index);
    assert.doesNotThrow(() => validateDaifugoPlayers(ids, ids.map(user_id => ({ user_id }))));
  }
  const tooFew = ["only"];
  const tooMany = ["a", "b", "c", "d", "e"];
  assert.throws(() => validateDaifugoPlayers(tooFew, tooFew.map(user_id => ({ user_id }))), /DAIFUGO_REQUIRES_TWO_TO_FOUR_PLAYERS/);
  assert.throws(() => validateDaifugoPlayers(tooMany, tooMany.map(user_id => ({ user_id }))), /DAIFUGO_REQUIRES_TWO_TO_FOUR_PLAYERS/);
  assert.throws(() => validateDaifugoPlayers(["a", "a"], [{ user_id: "a" }]), /DAIFUGO_REQUIRES_TWO_TO_FOUR_PLAYERS/);
});

test("Daifugo four-player turns skip finished and passed players", () => {
  const order = ["p1", "p2", "p3", "p4"];
  const hands = { p1: [1], p2: [2], p3: [], p4: [4] };
  assert.equal(nextDaifugoPlayer(order, "p1", hands), "p2");
  assert.equal(nextDaifugoPlayer(order, "p1", hands, new Set(["p2"])), "p4");
});
