import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createPostgresClient } from './postgresClient.js';
import { createSqliteClient, resolvePersistentDbPath } from './sqliteClient.js';

const require = createRequire(import.meta.url);

export { resolvePersistentDbPath };

/**
 * Opens a synchronous file-backed SQLite database connection (legacy helper for sync tests).
 * Never uses an in-memory database.
 */
export function createDatabaseConnection(dbFilePath) {
  const normalizedPath = resolvePersistentDbPath(dbFilePath);

  const dir = path.dirname(normalizedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const Database = require('better-sqlite3');
  const db = new Database(normalizedPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');

  return db;
}

/**
 * Opens the configured async database client:
 * - PostgreSQL (Neon / Supabase / any postgres:// URL) when databaseUrl is supplied
 * - Persistent file-backed SQLite fallback when dbPath is supplied
 */
export async function createDatabaseClient({ databaseUrl, dbPath } = {}) {
  const trimmedUrl = typeof databaseUrl === 'string' ? databaseUrl.trim() : '';
  if (trimmedUrl) {
    return createPostgresClient(trimmedUrl);
  }
  return createSqliteClient(dbPath);
}
