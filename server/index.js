import { createArcadeServer } from './http.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8080);
const server = createArcadeServer({ dbPath: process.env.DB_PATH });

server.listen(port, host, () => console.log(`Ghost Relay listening on ${host}:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close());
}
