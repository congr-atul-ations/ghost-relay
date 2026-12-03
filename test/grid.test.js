import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createGame, flipTile, gameModes, hideMismatch } from '../src/game.js';

describe('Ghost Relay grids', () => {
  for (const [mode, { pairs }] of Object.entries(gameModes)) {
    test(`grid ${mode}`, () => {
      const initial = createGame(() => 0.5, mode);
      assert.equal(initial.deck.length, pairs * 2);

      const other = initial.deck.findIndex((signal) => signal !== initial.deck[0]);
      let game = flipTile(flipTile(initial, 0), other);
      assert.equal(game.open.length, 2);
      assert.equal(game.matched.length, 0);
      game = hideMismatch(game);

      for (const signal of new Set(game.deck)) {
        game = flipTile(flipTile(game, game.deck.indexOf(signal)), game.deck.lastIndexOf(signal));
      }
      assert.equal(game.matched.length, pairs * 2);
      assert.equal(game.moves, pairs + 1);
      assert.equal(game.mode, mode);
      assert.equal(createGame(() => 0.5, mode).moves, 0);
    });
  }
});
