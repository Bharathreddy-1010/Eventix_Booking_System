import fs from 'node:fs';
import path from 'node:path';

/** Validate that dbFilePath points to a persistent file-backed SQLite database. */
export function resolvePersistentDbPath(dbFilePath) {
  const normalizedPath = typeof dbFilePath === 'string' ? dbFilePath.trim() : '';
  const isMemoryTarget =
    !normalizedPath ||
    normalizedPath === ':memory:' ||
    normalizedPath.includes(':memory:') ||
    normalizedPath.includes('mode=memory');

  if (isMemoryTarget) {
    throw new Error('A persistent file-backed SQLite database path is required.');
  }

  return normalizedPath;
}

/** Translate PostgreSQL $1..$N placeholders into SQLite @p1..@pN named parameters. */
function buildSqliteQuery(sql, params = []) {
  let adaptedSql = '';
  let inSingleQuote = false;
  const boundParams = {};

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      adaptedSql += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        adaptedSql += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (!inSingleQuote && ch === '$' && /\d/.test(sql[i + 1] || '')) {
      let digits = '';
      let j = i + 1;
      while (j < sql.length && /\d/.test(sql[j])) {
        digits += sql[j];
        j += 1;
      }
      const index = Number(digits);
      const paramKey = `p${index}`;
      adaptedSql += `@${paramKey}`;
      boundParams[paramKey] = params[index - 1];
      i = j - 1;
      continue;
    }

    adaptedSql += ch;
  }

  return { adaptedSql, boundParams };
}

function expectsResultRows(sql) {
  return /^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(sql) || /\bRETURNING\b/i.test(sql);
}

function createSqliteRunner(rawDb) {
  return {
    dialect: 'sqlite',
    async query(sql, params = []) {
      const { adaptedSql, boundParams } = buildSqliteQuery(sql, params);
      const stmt = rawDb.prepare(adaptedSql);
      if (expectsResultRows(sql)) {
        const rows = stmt.all(boundParams);
        return { rows, rowCount: rows.length };
      }
      const info = stmt.run(boundParams);
      return { rows: [], rowCount: info.changes };
    },
    async get(sql, params = []) {
      const { adaptedSql, boundParams } = buildSqliteQuery(sql, params);
      const stmt = rawDb.prepare(adaptedSql);
      return stmt.get(boundParams) || null;
    },
    async all(sql, params = []) {
      const { adaptedSql, boundParams } = buildSqliteQuery(sql, params);
      const stmt = rawDb.prepare(adaptedSql);
      return stmt.all(boundParams);
    },
  };
}

/**
 * Create an async wrapper around a file-backed better-sqlite3 database.
 * Uses dynamic import so serverless PostgreSQL environments never require loading SQLite binaries.
 */
export async function createSqliteClient(dbFilePath) {
  const normalizedPath = resolvePersistentDbPath(dbFilePath);
  const dir = path.dirname(normalizedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const { default: Database } = await import('better-sqlite3');
  const rawDb = new Database(normalizedPath);
  rawDb.pragma('journal_mode = WAL');
  rawDb.pragma('foreign_keys = ON');
  rawDb.pragma('busy_timeout = 5000');
  rawDb.pragma('synchronous = NORMAL');

  const runner = createSqliteRunner(rawDb);
  let txQueue = Promise.resolve();

  return {
    ...runner,
    raw: rawDb,

    async exec(sql) {
      rawDb.exec(sql);
    },

    withTransaction(fn) {
      const runSerialized = async () => {
        rawDb.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(runner);
          rawDb.exec('COMMIT');
          return result;
        } catch (err) {
          try {
            rawDb.exec('ROLLBACK');
          } catch {
            // Preserve original transaction failure
          }
          throw err;
        }
      };

      const next = txQueue.then(runSerialized, runSerialized);
      txQueue = next.catch(() => {});
      return next;
    },

    async close() {
      rawDb.close();
    },
  };
}
