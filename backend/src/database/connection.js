import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Opens a file-backed SQLite database connection configured for concurrency and data integrity.
 * Never uses an in-memory database.
 */
export function createDatabaseConnection(dbFilePath) {
  if (!dbFilePath || dbFilePath === ':memory:') {
    throw new Error('A persistent file-backed SQLite database path is required.');
  }

  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbFilePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');

  return db;
}
