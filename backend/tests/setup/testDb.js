import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabaseClient } from '../../src/database/connection.js';
import { runMigrations } from '../../src/database/migrations.js';

/**
 * Provisions an isolated async database for tests:
 * - Connects to PostgreSQL when TEST_DATABASE_URL is configured (truncating tables cleanly)
 * - Otherwise creates an isolated temporary file-backed SQLite database (never :memory:)
 */
export async function createIsolatedTestDatabase(prefix = 'eventix-tdd-') {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

  if (testDatabaseUrl) {
    const db = await createDatabaseClient({ databaseUrl: testDatabaseUrl });
    await runMigrations(db);
    await db.exec('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');

    return {
      db,
      dbPath: testDatabaseUrl,
      async reopen() {
        const reopened = await createDatabaseClient({ databaseUrl: testDatabaseUrl });
        await runMigrations(reopened);
        return reopened;
      },
      async cleanup() {
        try {
          await db.close();
        } catch {
          // Ignore if already closed
        }
      },
    };
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(tempDir, 'eventix-test.sqlite');
  const db = await createDatabaseClient({ dbPath });
  await runMigrations(db);

  return {
    db,
    dbPath,
    async reopen() {
      const reopenedDb = await createDatabaseClient({ dbPath });
      await runMigrations(reopenedDb);
      return reopenedDb;
    },
    async cleanup() {
      try {
        await db.close();
      } catch {
        // Ignore if already closed
      }
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}
