import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(backendRoot, '.env') });

export function getConfig() {
  return {
    port: Number(process.env.PORT || 5001),
    nodeEnv: process.env.NODE_ENV || 'development',
    jwtSecret: process.env.JWT_SECRET || 'eventix-dev-secret-change-in-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    databaseUrl: process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : '',
    dbPath: process.env.DB_PATH
      ? path.resolve(backendRoot, process.env.DB_PATH)
      : path.join(backendRoot, 'data', 'eventix.sqlite'),
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    adminName: process.env.ADMIN_NAME || 'Eventix Admin',
    adminEmail: process.env.ADMIN_EMAIL || 'admin@eventix.com',
    adminPassword: process.env.ADMIN_PASSWORD || 'Admin@Eventix2026',
    groqApiKey: process.env.GROQ_API_KEY
      ? process.env.GROQ_API_KEY.trim().replace(/^['"]|['"]$/g, '').trim()
      : '',
    groqModel: (process.env.GROQ_MODEL || 'openai/gpt-oss-120b')
      .trim()
      .replace(/^['"]|['"]$/g, '')
      .trim(),
  };
}
