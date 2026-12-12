import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseConnection } from '../../src/database/connection.js';
import { runMigrations } from '../../src/database/migrations.js';

/**
 * Provisions a real, isolated temporary file-backed SQLite database for tests.
 * Uses WAL mode, foreign keys, and CHECK constraints via migrations (never :memory:).
 */
export function createIsolatedTestDatabase(prefix = 'eventix-tdd-') {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(tempDir, 'eventix-test.sqlite');
  const db = createDatabaseConnection(dbPath);
  runMigrations(db);

  return {
    db,
    dbPath,
    reopen() {
      const reopenedDb = createDatabaseConnection(dbPath);
      runMigrations(reopenedDb);
      return reopenedDb;
    },
    cleanup() {
      try {
        db.close();
      } catch {
        // Ignore if already closed
      }
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}
