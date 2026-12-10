import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseConnection } from '../../src/database/connection.js';
import { runMigrations } from '../../src/database/migrations.js';

/**
 * Provisions a real, temporary file-backed SQLite database for an isolated test suite.
 */
export function createTestDatabase(prefix = 'eventix-test-') {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(tempDir, 'test.sqlite');
  const db = createDatabaseConnection(dbPath);
  runMigrations(db);

  return {
    db,
    dbPath,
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
