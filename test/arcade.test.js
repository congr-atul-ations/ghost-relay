import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { createGame } from '../src/game.js';
import { createArcadeServer } from '../server/http.js';

async function start(dbPath) {
  const server = createArcadeServer({ dbPath, staticDir: null });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    request(path, body) {
      return fetch(origin + path, body === undefined ? undefined : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
    },
    close() { return new Promise((resolve) => server.close(resolve)); },
  };
}

function matchDeck(deck) {
  return [...new Set(deck)].flatMap((signal) => [deck.indexOf(signal), deck.lastIndexOf(signal)]);
}

describe('Arcade API and SQLite', () => {
  test('ranked API validates a replay, accepts a safe retry and isolates grid scores', async (t) => {
    const folder = mkdtempSync(join(tmpdir(), 'ghost-relay-api-'));
    const api = await start(join(folder, 'arcade.db'));
    t.after(async () => { await api.close(); rmSync(folder, { recursive: true, force: true }); });

    assert.equal((await api.request('/api/rounds', { mode: 'missing' })).status, 400);
    assert.equal((await api.request('/api/rounds', { mode: 't'.repeat(9000) })).status, 413);
    const started = await api.request('/api/rounds', { mode: 'quick' });
    assert.equal(started.status, 201);
    const { id, deck } = await started.json();
    assert.equal(deck.length, 12);
    const path = `/api/rounds/${id}/score`;
    const player = 'Test Player';
    const flips = matchDeck(deck);
    assert.equal((await api.request(path, { player: '!', flips })).status, 400);
    assert.equal((await api.request(path, { player, flips: [] })).status, 422);
    assert.equal((await api.request(path, { player, flips: [0, 0, ...flips] })).status, 422);

    const other = deck.findIndex((signal) => signal !== deck[0]);
    const payload = { player, flips: [0, other, ...flips], moves: 1 };
    const submitted = await api.request(path, payload);
    assert.equal(submitted.status, 201);
    assert.deepEqual((await submitted.json()).score, { player, moves: 7 });
    assert.equal((await api.request(path, payload)).status, 200);
    assert.equal((await api.request(path, { ...payload, player: 'Other Player' })).status, 409);

    const board = await api.request('/api/leaderboard?mode=quick');
    assert.deepEqual((await board.json()).scores, [{ player, moves: 7 }]);
    const classic = await api.request('/api/leaderboard?mode=classic');
    assert.deepEqual((await classic.json()).scores, []);
  });

  test('startup upgrades a v1 SQLite database with an in-flight round and keeps scores across restart', async (t) => {
    const folder = mkdtempSync(join(tmpdir(), 'ghost-relay-upgrade-'));
    const dbPath = join(folder, 'arcade.db');
    let api;
    t.after(async () => { if (api) await api.close(); rmSync(folder, { recursive: true, force: true }); });
    const deck = createGame(() => 0.5, 'extended').deck;
    const id = '7c2b5dc2-2866-46ae-83bc-e0c0b48bfbed';

    const legacy = new DatabaseSync(dbPath);
    legacy.exec(readFileSync(new URL('../server/migrations/001-rounds.sql', import.meta.url), 'utf8'));
    legacy.exec('PRAGMA user_version = 1');
    legacy.prepare('INSERT INTO rounds VALUES (?, ?, ?, ?)').run(id, 'extended', JSON.stringify(deck), Date.now());
    legacy.close();

    api = await start(dbPath);
    const ready = await api.request('/health/ready');
    assert.equal(ready.status, 200);
    assert.ok((await ready.json()).schema >= 2);
    const request = { player: 'Returning Player', flips: matchDeck(deck) };
    assert.equal((await api.request(`/api/rounds/${id}/score`, request)).status, 201);
    await api.close();
    api = await start(dbPath);
    const board = await api.request('/api/leaderboard?mode=extended');
    assert.deepEqual((await board.json()).scores, [{ player: 'Returning Player', moves: 10 }]);
    assert.equal((await api.request(`/api/rounds/${id}/score`, request)).status, 200);
  });

  test('startup rejects a database created by a newer schema', (t) => {
    const folder = mkdtempSync(join(tmpdir(), 'ghost-relay-version-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const dbPath = join(folder, 'arcade.db');
    const newer = new DatabaseSync(dbPath);
    newer.exec('PRAGMA user_version = 999');
    newer.close();
    assert.throws(() => createArcadeServer({ dbPath }), /Unsupported database schema 999/);
  });
});
