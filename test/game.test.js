import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createGame, flipTile, gameModes, hideMismatch, totalPairs } from '../src/game.js';

describe('Ghost Relay game', () => {
  test('each grid contains exactly two of each signal', () => {
    assert.equal(createGame().mode, 'classic');
    for (const [mode, { pairs }] of Object.entries(gameModes)) {
      const { deck } = createGame(() => 0.5, mode);
      const names = new Set(deck);
      assert.equal(deck.length, pairs * 2);
      assert.equal(names.size, pairs);
      for (const name of names) {
        assert.equal(deck.filter((tile) => tile === name).length, 2);
      }
    }
  });

  test('the extended grid adds Antenna and Comet to the classic set', () => {
    const classic = new Set(createGame(() => 0.5).deck);
    const extended = new Set(createGame(() => 0.5, 'extended').deck);
    assert.deepEqual([...extended].filter((name) => !classic.has(name)).sort(), ['Antenna', 'Comet']);
  });

  test('a pair counts as one move and stays matched', () => {
    const game = createGame();
    const partner = game.deck.lastIndexOf(game.deck[0]);
    const opened = flipTile(game, 0);
    assert.equal(opened.moves, 0);
    assert.strictEqual(flipTile(opened, 0), opened);
    const matched = flipTile(opened, partner);
    assert.equal(matched.moves, 1);
    assert.deepEqual(matched.open, []);
    assert.deepEqual(matched.matched, [0, partner]);
    assert.strictEqual(flipTile(matched, partner), matched);
  });

  test('a mismatch blocks a third flip until the tiles are hidden', () => {
    const game = createGame();
    const other = game.deck.findIndex((tile) => tile !== game.deck[0]);
    const mismatch = flipTile(flipTile(game, 0), other);
    const third = game.deck.findIndex((_, index) => index !== 0 && index !== other);
    assert.equal(mismatch.moves, 1);
    assert.deepEqual(mismatch.open, [0, other]);
    assert.deepEqual(mismatch.matched, []);
    assert.strictEqual(flipTile(mismatch, third), mismatch);
    assert.deepEqual(flipTile(hideMismatch(mismatch), third).open, [third]);
  });

  test('matching all eight pairs completes the board in eight moves', () => {
    let game = createGame();
    for (const signal of new Set(game.deck)) {
      game = flipTile(game, game.deck.indexOf(signal));
      game = flipTile(game, game.deck.lastIndexOf(signal));
    }
    assert.equal(game.matched.length, 16);
    assert.equal(game.moves, totalPairs);
    assert.equal(createGame().moves, 0);
  });

  test('the extended grid can match ten pairs in ten moves', () => {
    let game = createGame(() => 0.5, 'extended');
    for (const signal of new Set(game.deck)) {
      game = flipTile(flipTile(game, game.deck.indexOf(signal)), game.deck.lastIndexOf(signal));
    }
    assert.equal(game.matched.length, 20);
    assert.equal(game.moves, gameModes.extended.pairs);
    assert.equal(game.mode, 'extended');
  });
});
