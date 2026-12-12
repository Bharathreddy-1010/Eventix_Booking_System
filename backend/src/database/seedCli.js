import { getConfig } from '../config/env.js';
import { createDatabaseClient } from './connection.js';
import { runMigrations } from './migrations.js';
import { seedDatabase } from './seed.js';

const config = getConfig();
const db = await createDatabaseClient({
  databaseUrl: config.databaseUrl,
  dbPath: config.dbPath,
});

try {
  await runMigrations(db);
  await seedDatabase(db, config);
  const target = config.databaseUrl ? 'PostgreSQL (DATABASE_URL)' : config.dbPath;
  console.log(`Database migrated and seeded at ${target}`);
} finally {
  await db.close();
}
