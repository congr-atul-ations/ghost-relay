import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const migrations = ['001-rounds.sql', '002-leaderboard.sql'];
export const schemaVersion = migrations.length;

export function openDatabase(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout = 3000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    db.exec('BEGIN IMMEDIATE');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > schemaVersion) throw new Error(`Unsupported database schema ${version}`);
    for (const [i, migration] of migrations.entries()) {
      if (i < version) continue;
      db.exec(readFileSync(new URL(`./migrations/${migration}`, import.meta.url), 'utf8'));
      db.exec(`PRAGMA user_version = ${i + 1}`);
    }
    db.exec('COMMIT');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
