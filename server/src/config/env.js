import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const required = ['MONGODB_URI', 'JWT_SECRET'];

function optional(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

const aiProvider = optional('AI_PROVIDER', 'gemini').toLowerCase();
const defaultAiModel = aiProvider === 'gemini' ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini';

export const config = {
  port: Number(optional('PORT', 4000)),
  nodeEnv: optional('NODE_ENV', 'development'),
  clientUrl: optional('CLIENT_URL', 'http://localhost:5173'),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: optional('JWT_EXPIRES_IN', '7d'),
  adminName: optional('ADMIN_NAME', ''),
  adminEmail: optional('ADMIN_EMAIL', ''),
  adminPassword: optional('ADMIN_PASSWORD', ''),
  aiProvider,
  geminiApiKey: optional('GEMINI_API_KEY', ''),
  aiApiKey: optional('AI_API_KEY', ''),
  aiModel: optional('AI_MODEL', defaultAiModel),
  aiBaseUrl: optional('AI_BASE_URL', 'https://api.openai.com/v1'),
  aiTimeoutMs: Number(optional('AI_TIMEOUT_MS', 45000)),
  timezone: 'Africa/Kigali',
  timezoneOffsetHours: 2
};

export function validateConfig() {
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy server/.env.example to server/.env and configure it.`);
  }
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 24) {
    throw new Error('JWT_SECRET must be at least 24 characters long.');
  }
  if (Number.isNaN(config.port)) {
    throw new Error('PORT must be a number.');
  }
}
