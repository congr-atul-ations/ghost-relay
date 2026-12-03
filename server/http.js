import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArcade, isGameMode } from './arcade.js';
import { openDatabase, schemaVersion } from './db.js';

const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
const assetPath = /^\/assets\/[a-zA-Z0-9_.-]+$/;
const scorePath = /^\/api\/rounds\/([0-9a-f-]{36})\/score$/;

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw Object.assign(new Error('Use application/json.'), { status: 415 });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 8192) {
      request.resume();
      throw Object.assign(new Error('Request is too large.'), { status: 413 });
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw Object.assign(new Error('Invalid JSON.'), { status: 400 });
  }
}

export function createArcadeServer({
  dbPath = 'data/ghost-relay.db',
  staticDir = fileURLToPath(new URL('../dist/', import.meta.url)),
} = {}) {
  const db = openDatabase(dbPath);
  const arcade = createArcade(db);
  const currentSchema = db.prepare('PRAGMA user_version');
  const server = createServer({ requestTimeout: 15_000 }, async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://localhost');
      const { method } = request;
      if (method === 'GET' && pathname === '/health/live') return json(response, 200, { status: 'ok' });
      if (method === 'GET' && pathname === '/health/ready') {
        const schema = currentSchema.get().user_version;
        return json(response, schema === schemaVersion ? 200 : 503, { schema });
      }
      if (method === 'GET' && pathname === '/api/leaderboard') {
        const mode = searchParams.get('mode');
        if (!isGameMode(mode)) return json(response, 400, { error: 'Choose a valid grid.' });
        return json(response, 200, { scores: arcade.list(mode) });
      }
      if (method === 'POST' && pathname === '/api/rounds') {
        const body = await readJson(request);
        if (!isGameMode(body?.mode)) return json(response, 400, { error: 'Choose a valid grid.' });
        return json(response, 201, arcade.start(body.mode));
      }
      const round = scorePath.exec(pathname);
      if (method === 'POST' && round) {
        const body = await readJson(request);
        const player = typeof body?.player === 'string' ? body.player.trim() : '';
        if (!/^[a-zA-Z0-9 _-]{2,20}$/.test(player)) {
          return json(response, 400, { error: 'Use 2–20 characters: letters, numbers, spaces, hyphens or underscores.' });
        }
        const { status, ...result } = arcade.submit(round[1], player, body.flips);
        return json(response, status, result);
      }

      const asset = assetPath.test(pathname) && contentTypes[extname(pathname)] && extname(pathname) !== '.html';
      const page = pathname === '/' || pathname === '/index.html';
      if (staticDir && (method === 'GET' || method === 'HEAD') && (page || asset)) {
        const filename = page ? 'index.html' : pathname.slice(1);
        const data = await readFile(join(staticDir, filename));
        response.writeHead(200, {
          'Content-Type': contentTypes[extname(filename)],
          'Content-Length': data.length,
          'Cache-Control': asset ? 'public, max-age=31536000, immutable' : 'no-cache',
        });
        return response.end(method === 'HEAD' ? undefined : data);
      }
      return json(response, 404, { error: 'Not found.' });
    } catch (error) {
      if (error.code === 'ENOENT') return json(response, 404, { error: 'Not found.' });
      if (error.status) return json(response, error.status, { error: error.message });
      console.error(error);
      return json(response, request.url === '/health/ready' ? 503 : 500, { error: 'Service unavailable.' });
    }
  });
  server.once('close', () => db.close());
  return server;
}
