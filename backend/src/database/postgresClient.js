import pg from 'pg';

const { Pool } = pg;

function validatePostgresUrl(databaseUrl) {
  const normalized = typeof databaseUrl === 'string' ? databaseUrl.trim() : '';
  if (!normalized || (!normalized.startsWith('postgres://') && !normalized.startsWith('postgresql://'))) {
    throw new Error('Invalid DATABASE_URL: a postgres:// or postgresql:// connection URL is required.');
  }
  return normalized;
}

/** Determine whether SSL should be enabled for remote PostgreSQL hosts (e.g. Neon, Supabase). */
export function resolvePostgresSsl(connectionString) {
  const normalized = validatePostgresUrl(connectionString);
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Invalid DATABASE_URL format.');
  }

  const host = parsed.hostname.toLowerCase();
  const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();

  if (sslMode === 'disable' || host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return false;
  }

  return { rejectUnauthorized: false };
}

function createRunner(executor) {
  return {
    dialect: 'postgres',
    async query(sql, params = []) {
      const result = await executor.query(sql, params);
      return {
        rows: result.rows || [],
        rowCount: result.rowCount ?? (result.rows ? result.rows.length : 0),
      };
    },
    async get(sql, params = []) {
      const result = await executor.query(sql, params);
      return result.rows?.[0] || null;
    },
    async all(sql, params = []) {
      const result = await executor.query(sql, params);
      return result.rows || [];
    },
  };
}

/** Create an async PostgreSQL client backed by pg.Pool. */
export function createPostgresClient(databaseUrl, { PoolClass = Pool } = {}) {
  const connectionString = validatePostgresUrl(databaseUrl);
  const pool = new PoolClass({
    connectionString,
    ssl: resolvePostgresSsl(connectionString),
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });

  const runner = createRunner(pool);

  return {
    ...runner,
    raw: pool,

    async exec(sql) {
      await pool.query(sql);
    },

    async withTransaction(fn) {
      const client = await pool.connect();
      const txRunner = createRunner(client);
      try {
        await client.query('BEGIN');
        const value = await fn(txRunner);
        await client.query('COMMIT');
        return value;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Preserve original transaction failure
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async close() {
      await pool.end();
    },
  };
}
