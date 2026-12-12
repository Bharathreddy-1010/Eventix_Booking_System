import { getConfig } from './config/env.js';
import { createDatabaseClient } from './database/connection.js';
import { runMigrations } from './database/migrations.js';
import { seedDatabase } from './database/seed.js';
import { buildEventixApp } from './createEventixApp.js';

export async function bootstrapServer() {
  const config = getConfig();
  const db = await createDatabaseClient({
    databaseUrl: config.databaseUrl,
    dbPath: config.dbPath,
  });

  await runMigrations(db);
  if (config.nodeEnv !== 'test') {
    await seedDatabase(db, config);
  }

  const app = buildEventixApp({ db, config });

  const server = app.listen(config.port, () => {
    console.log(
      `Eventix API listening on http://localhost:${config.port} (dialect=${db.dialect})`
    );
  });

  const shutdown = () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return { app, server, db };
}

if (process.env.VERCEL !== '1') {
  bootstrapServer().catch((err) => {
    console.error('Failed to start Eventix API:', err);
    process.exit(1);
  });
}
