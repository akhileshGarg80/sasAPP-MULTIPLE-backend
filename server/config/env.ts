import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
  oAuthClientId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json is missing. Run Firebase setup first.');
  }
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
  if (!raw.projectId || raw.projectId === 'remixed-project-id') {
    throw new Error('Firebase configuration contains placeholder projectId.');
  }
  return raw;
}

export const firebaseConfig = loadFirebaseConfig();

const resolvedPublicUrl =
  process.env.APP_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  `http://localhost:${process.env.PORT || 3000}`;

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: resolvedPublicUrl,
  oidcIssuer: process.env.OIDC_ISSUER || resolvedPublicUrl,
  mongodbUri: process.env.MONGODB_URI || '',
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 120),
  imgbbApiKey: (process.env.IMGBB_API_KEY || '').trim(),
  supabaseUrl: (process.env.SUPABASE_URL || 'https://bqqhyogshdbgwnoovvwh.supabase.co').trim().replace(/\/+$/, ''),
  supabaseProjectId: (process.env.SUPABASE_PROJECT_ID || 'bqqhyogshdbgwnoovvwh').trim(),
  supabasePublishableKey: (
    process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_m5U6-X0UQwrui6iEQMZP8g_B-ugR2YF'
  ).trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  customBaseDomain: (process.env.CUSTOM_BASE_DOMAIN || '').trim().toLowerCase(),
};
