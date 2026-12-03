import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const [origin, action = 'create'] = process.argv.slice(2);
const player = 'CI Smoke';
const request = (path, body) => fetch(new URL(path, origin), {
  signal: AbortSignal.timeout(2500),
  ...(body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }),
});

let ready;
for (let attempt = 0; attempt < 20; attempt++) {
  ready = await request('/health/ready').catch(() => null);
  if (ready?.ok) break;
  await delay(500);
}
assert.ok(ready?.ok, 'Arcade did not become ready');
assert.ok((await ready.json()).schema >= 2, 'Leaderboard migration is missing');

if (action === 'create') {
  const started = await request('/api/rounds', { mode: 'quick' });
  assert.equal(started.status, 201);
  const { id, deck } = await started.json();
  const flips = [...new Set(deck)].flatMap((symbol) => [deck.indexOf(symbol), deck.lastIndexOf(symbol)]);
  const path = `/api/rounds/${id}/score`;
  const payload = { player, flips };
  const submitted = await request(path, payload);
  assert.equal(submitted.status, 201);
  assert.equal((await submitted.json()).score.moves, 6);
  assert.equal((await request(path, payload)).status, 200);
} else {
  assert.equal(action, 'persisted');
}

const board = await request('/api/leaderboard?mode=quick');
assert.equal(board.status, 200);
assert.deepEqual((await board.json()).scores, [{ player, moves: 6 }]);
console.log(`Arcade contract passed (${action}).`);
