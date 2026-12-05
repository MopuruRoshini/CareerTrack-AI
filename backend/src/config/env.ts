import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const BACKEND_ENV_PATH = path.resolve(__dirname, '../../.env');

export function loadBackendEnv(forceRefresh = false): void {
  if (!fs.existsSync(BACKEND_ENV_PATH)) {
    dotenv.config();
    return;
  }

  const result = dotenv.config({ path: BACKEND_ENV_PATH });
  if (result.parsed) {
    for (const [key, value] of Object.entries(result.parsed)) {
      const current = process.env[key];
      if (forceRefresh || current === undefined || current.trim() === '') {
        if (value !== undefined && value.trim() !== '') {
          process.env[key] = value;
        }
      }
    }
  }
}

loadBackendEnv(false);

export function getGeminiConfig(): { apiKey: string; model: string } {
  if (process.env.NODE_ENV !== 'test') {
    loadBackendEnv(true);
  }
  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_MODEL || '').trim() || 'gemini-2.5-flash',
  };
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 5000,
  DATABASE_URL: process.env.DATABASE_URL || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
  JWT_SECRET: process.env.JWT_SECRET || 'careertrack-dev-fallback-secret-change-in-prod',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  UPLOAD_DIR: path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads'),
  MAX_FILE_SIZE_MB: Number(process.env.MAX_FILE_SIZE_MB) || 10,
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  GOOGLE_CLIENT_SECRET: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  GOOGLE_REDIRECT_URI:
    (process.env.GOOGLE_REDIRECT_URI || '').trim() ||
    'http://localhost:5000/api/gmail/oauth/callback',
  FRONTEND_URL: (process.env.FRONTEND_URL || '').trim() || 'http://localhost:5173',
  GMAIL_TOKEN_ENCRYPTION_KEY: (process.env.GMAIL_TOKEN_ENCRYPTION_KEY || '').trim(),
  GMAIL_PUBSUB_TOPIC: (process.env.GMAIL_PUBSUB_TOPIC || '').trim(),
  GMAIL_SYNC_INTERVAL_MINUTES: Number(process.env.GMAIL_SYNC_INTERVAL_MINUTES) || 15,
};
