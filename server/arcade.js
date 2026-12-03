import { randomInt, randomUUID } from 'node:crypto';
import { createGame, flipTile, gameModes, hideMismatch, maxRankedFlips } from '../src/game.js';

const roundLifetime = 24 * 60 * 60 * 1000;

export function isGameMode(mode) {
  return typeof mode === 'string' && Object.hasOwn(gameModes, mode);
}

export function replayMoves(mode, deck, flips) {
  if (!Array.isArray(flips) || flips.length > maxRankedFlips) return null;

  let game = { mode, deck, open: [], matched: [], moves: 0 };
  for (const index of flips) {
    if (!Number.isInteger(index) || game.matched.length === deck.length) return null;
    const next = flipTile(game, index);
    if (next === game) return null;
    game = hideMismatch(next);
  }
  return game.matched.length === deck.length ? game.moves : null;
}

export function createArcade(db) {
  const prune = db.prepare(`DELETE FROM rounds WHERE started_at < ?
    AND NOT EXISTS (SELECT 1 FROM scores WHERE round_id = rounds.id)`);
  const insertRound = db.prepare('INSERT INTO rounds VALUES (?, ?, ?, ?)');
  const getRound = db.prepare('SELECT * FROM rounds WHERE id = ?');
  const getScore = db.prepare('SELECT player, moves FROM scores WHERE round_id = ?');
  const insertScore = db.prepare(`INSERT INTO scores (round_id, player, moves, submitted_at)
    VALUES (?, ?, ?, ?) ON CONFLICT (round_id) DO NOTHING`);
  const leaderboard = db.prepare(`SELECT scores.player, scores.moves
    FROM scores JOIN rounds ON rounds.id = scores.round_id
    WHERE rounds.mode = ? ORDER BY scores.moves, scores.submitted_at, scores.round_id LIMIT 10`);

  return {
    start(mode) {
      const id = randomUUID();
      const { deck } = createGame(() => randomInt(2 ** 32) / 2 ** 32, mode);
      const now = Date.now();
      prune.run(now - roundLifetime);
      insertRound.run(id, mode, JSON.stringify(deck), now);
      return { id, mode, deck };
    },
    submit(id, player, flips) {
      const round = getRound.get(id);
      if (!round) return { status: 404, error: 'Round not found. Start a new ranked game.' };
      const previous = getScore.get(id);
      if (!previous && round.started_at < Date.now() - roundLifetime) {
        return { status: 410, error: 'This round has expired. Start a new ranked game.' };
      }
      const moves = replayMoves(round.mode, JSON.parse(round.deck), flips);
      if (moves === null) return { status: 422, error: 'This round could not be verified.' };

      const inserted = insertScore.run(id, player, moves, Date.now());
      const score = getScore.get(id);
      if (score.player !== player || score.moves !== moves) {
        return { status: 409, error: 'A score has already been saved for this round.' };
      }
      return { status: inserted.changes ? 201 : 200, score };
    },
    list: (mode) => leaderboard.all(mode),
  };
}
