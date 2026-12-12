import { createIsolatedTestDatabase } from './testDb.js';
import { createApp } from '../../src/app.js';

export async function buildIsolatedTestContext(routesFactory) {
  const { db, dbPath, reopen, cleanup } = await createIsolatedTestDatabase();
  const config = {
    port: 0,
    nodeEnv: 'test',
    jwtSecret: 'test-jwt-secret-eventix-2026',
    jwtExpiresIn: '1h',
    databaseUrl: process.env.TEST_DATABASE_URL?.trim() || '',
    dbPath,
    corsOrigin: 'http://localhost:5173',
  };

  const routes = routesFactory ? routesFactory(db, config) : {};
  const app = createApp({ db, config, routes });

  return { app, db, dbPath, config, reopen, cleanup };
}
