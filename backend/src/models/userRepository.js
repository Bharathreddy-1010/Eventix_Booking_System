import { toIsoTimestamp } from '../database/sqlHelpers.js';

function mapUserRow(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    created_at: toIsoTimestamp(row.created_at),
  };
}

export function createUserRepository(db) {
  return {
    async create({ name, email, passwordHash, role = 'user' }) {
      const row = await db.get(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, role, created_at`,
        [name, email, passwordHash, role]
      );
      return mapUserRow(row);
    },

    async findByEmail(email) {
      const row = await db.get(
        `SELECT id, name, email, password_hash, role, created_at
         FROM users
         WHERE LOWER(email) = LOWER($1)`,
        [email]
      );
      return mapUserRow(row);
    },

    async findPublicById(id) {
      const row = await db.get(
        `SELECT id, name, email, role, created_at
         FROM users
         WHERE id = $1`,
        [id]
      );
      return mapUserRow(row);
    },
  };
}
