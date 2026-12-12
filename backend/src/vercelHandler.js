import { getConfig } from './config/env.js';
import { createPostgresClient } from './database/postgresClient.js';
import { runMigrations } from './database/migrations.js';
import { seedDatabase } from './database/seed.js';
import { buildEventixApp } from './createEventixApp.js';

/**
 * Create a lazy-initializing Express request handler for Vercel Serverless Functions.
 * Connects to PostgreSQL via DATABASE_URL and caches migrations/seed per warm instance.
 */
export function createVercelHandler({
  getConfigFn = getConfig,
  createClientFn = createPostgresClient,
  runMigrationsFn = runMigrations,
  seedDatabaseFn = seedDatabase,
} = {}) {
  let cachedApp = null;
  let cachedConfig = null;
  let cachedDb = null;
  let initPromise = null;

  async function ensureDatabaseReady() {
    if (!initPromise) {
      initPromise = (async () => {
        await runMigrationsFn(cachedDb);
        await seedDatabaseFn(cachedDb, cachedConfig);
      })().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  }

  return async function vercelHandler(req, res) {
    try {
      if (!cachedApp) {
        cachedConfig = getConfigFn();
        if (!cachedConfig.databaseUrl) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: {
                code: 'CONFIGURATION_ERROR',
                message:
                  'DATABASE_URL environment variable is required for Vercel PostgreSQL deployment',
              },
            })
          );
          return;
        }

        // Same-origin Vercel /api requests don't need cross-origin restrictions unless configured
        const vercelOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';
        const effectiveConfig = {
          ...cachedConfig,
          corsOrigin:
            process.env.CORS_ORIGIN ||
            (vercelOrigin ? `${cachedConfig.corsOrigin},${vercelOrigin}` : '*'),
        };
        cachedConfig = effectiveConfig;

        cachedDb = createClientFn(cachedConfig.databaseUrl);
        cachedApp = buildEventixApp({
          db: cachedDb,
          config: cachedConfig,
          beforeRequest: ensureDatabaseReady,
        });
      }

      return cachedApp(req, res);
    } catch (err) {
      console.error('[Vercel Handler Error]', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: {
            code: 'INTERNAL_ERROR',
            message: err?.message || 'Serverless initialization failed',
          },
        })
      );
    }
  };
}

export default createVercelHandler();
