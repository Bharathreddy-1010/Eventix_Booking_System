import { getConfig } from '../config/env.js';
import { createDatabaseConnection } from './connection.js';
import { runMigrations } from './migrations.js';
import { seedDatabase } from './seed.js';

const config = getConfig();
const db = createDatabaseConnection(config.dbPath);
runMigrations(db);
seedDatabase(db, config);
db.close();

console.log(`Database migrated and seeded at ${config.dbPath}`);
