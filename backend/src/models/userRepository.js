export function createUserRepository(db) {
  const insertStmt = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (@name, @email, @passwordHash, @role)
  `);

  const findByEmailStmt = db.prepare(`
    SELECT id, name, email, password_hash, role, created_at
    FROM users
    WHERE email = ? COLLATE NOCASE
  `);

  const findByIdStmt = db.prepare(`
    SELECT id, name, email, role, created_at
    FROM users
    WHERE id = ?
  `);

  return {
    create({ name, email, passwordHash, role = 'user' }) {
      const result = insertStmt.run({ name, email, passwordHash, role });
      return findByIdStmt.get(result.lastInsertRowid);
    },

    findByEmail(email) {
      return findByEmailStmt.get(email) || null;
    },

    findPublicById(id) {
      return findByIdStmt.get(id) || null;
    },
  };
}
