import crypto from 'node:crypto';
import { dataStore, type ApplicationRecord } from '../repositories/dataStore.ts';
import { hashSecret } from './oidcTokenService.ts';

export function isValidHttpUrl(input: string): boolean {
  try {
    const url = new URL(input);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeApplicationForClient(app: ApplicationRecord) {
  return {
    appId: app.appId,
    ownerUid: app.ownerUid,
    name: app.name,
    description: app.description,
    websiteUrl: app.websiteUrl,
    managerPortalUrl: app.managerPortalUrl || '',
    allowedManagerEmails: Array.isArray(app.allowedManagerEmails) ? app.allowedManagerEmails : [],
    clientId: app.clientId,
    clientSecretPrefix: app.clientSecretPrefix,
    redirectUris: app.redirectUris,
    allowAnyRedirectUri: Boolean(app.allowAnyRedirectUri),
    corsOrigins: app.corsOrigins,
    scopes: app.scopes,
    authProviders: app.authProviders,
    tokenTtlSeconds: app.tokenTtlSeconds,
    status: app.status,
    isSystemSandbox: app.ownerUid === 'platform_system',
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

function normalizeManagerEmails(emails: string[] = []): string[] {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const set = new Set<string>();
  for (const raw of emails) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) continue;
    if (!emailRegex.test(clean) || clean.length > 254) {
      throw Object.assign(new Error(`Invalid manager email address: ${clean}`), { statusCode: 400 });
    }
    set.add(clean);
  }
  return Array.from(set).slice(0, 50);
}

function deriveCorsOrigins(
  websiteUrl: string,
  managerPortalUrl: string,
  redirectUris: string[],
  explicitCors: string[] = []
): string[] {
  const origins = new Set<string>();
  const addOrigin = (raw: string) => {
    try {
      const u = new URL(raw);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        origins.add(u.origin);
      }
    } catch {
      // ignore invalid URL
    }
  };
  addOrigin(websiteUrl);
  addOrigin(managerPortalUrl);
  redirectUris.forEach(addOrigin);
  explicitCors.forEach(addOrigin);
  return Array.from(origins);
}

export async function createDeveloperApplication(input: {
  ownerUid: string;
  name: string;
  description?: string;
  websiteUrl?: string;
  managerPortalUrl?: string;
  allowedManagerEmails?: string[];
  redirectUris?: string[];
  allowAnyRedirectUri?: boolean;
  corsOrigins?: string[];
  authProviders?: { emailPassword: boolean; google: boolean };
}) {
  const cleanWebsiteUrl = (input.websiteUrl || '').trim();
  if (cleanWebsiteUrl && !isValidHttpUrl(cleanWebsiteUrl)) {
    throw Object.assign(new Error('websiteUrl must be a valid http or https URL.'), { statusCode: 400 });
  }
  const cleanManagerPortalUrl = (input.managerPortalUrl || '').trim();
  if (cleanManagerPortalUrl && !isValidHttpUrl(cleanManagerPortalUrl)) {
    throw Object.assign(new Error('managerPortalUrl must be a valid http or https URL.'), { statusCode: 400 });
  }
  const cleanRedirectUris = (input.redirectUris || []).map((u) => u.trim()).filter(Boolean);
  for (const uri of cleanRedirectUris) {
    if (!isValidHttpUrl(uri)) {
      throw Object.assign(new Error(`Invalid redirect URI: ${uri}`), { statusCode: 400 });
    }
  }

  const allowedManagerEmails = normalizeManagerEmails(input.allowedManagerEmails);

  const allowAnyRedirectUri =
    input.allowAnyRedirectUri !== undefined
      ? Boolean(input.allowAnyRedirectUri)
      : cleanRedirectUris.length === 0;

  const appId = `app_${crypto.randomBytes(8).toString('hex')}`;
  const clientId = `cid_${crypto.randomBytes(12).toString('hex')}`;
  const rawSecret = `cs_live_${crypto.randomBytes(24).toString('base64url')}`;
  const now = new Date().toISOString();

  const corsOrigins = deriveCorsOrigins(
    cleanWebsiteUrl,
    cleanManagerPortalUrl,
    cleanRedirectUris,
    input.corsOrigins
  );

  const app: ApplicationRecord = {
    appId,
    ownerUid: input.ownerUid,
    name: input.name.trim(),
    description: (input.description || '').trim(),
    websiteUrl: cleanWebsiteUrl,
    managerPortalUrl: cleanManagerPortalUrl,
    allowedManagerEmails,
    clientId,
    clientSecretHash: hashSecret(rawSecret),
    clientSecretPrefix: rawSecret.slice(0, 14) + '...',
    redirectUris: cleanRedirectUris,
    allowAnyRedirectUri,
    corsOrigins,
    scopes: ['openid', 'profile', 'email'],
    authProviders: input.authProviders || { emailPassword: true, google: true },
    tokenTtlSeconds: 3600,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  await dataStore.saveApplication(app);

  return {
    application: sanitizeApplicationForClient(app),
    clientSecret: rawSecret,
  };
}

export async function updateDeveloperApplication(
  appId: string,
  ownerUid: string,
  updates: {
    name?: string;
    description?: string;
    websiteUrl?: string;
    managerPortalUrl?: string;
    allowedManagerEmails?: string[];
    redirectUris?: string[];
    allowAnyRedirectUri?: boolean;
    corsOrigins?: string[];
    authProviders?: { emailPassword: boolean; google: boolean };
  }
) {
  const app = await dataStore.findApplicationById(appId);
  if (!app) throw Object.assign(new Error('Application not found.'), { statusCode: 404 });
  if (app.ownerUid !== ownerUid) {
    throw Object.assign(new Error('You do not own this application.'), { statusCode: 403 });
  }
  if (app.status === 'revoked') {
    throw Object.assign(new Error('Revoked applications cannot be modified.'), { statusCode: 400 });
  }

  if (updates.websiteUrl && !isValidHttpUrl(updates.websiteUrl)) {
    throw Object.assign(new Error('Invalid websiteUrl.'), { statusCode: 400 });
  }
  if (updates.managerPortalUrl && !isValidHttpUrl(updates.managerPortalUrl)) {
    throw Object.assign(new Error('Invalid managerPortalUrl.'), { statusCode: 400 });
  }
  if (updates.redirectUris) {
    for (const uri of updates.redirectUris) {
      if (!isValidHttpUrl(uri)) {
        throw Object.assign(new Error(`Invalid redirect URI: ${uri}`), { statusCode: 400 });
      }
    }
  }
  if (updates.corsOrigins) {
    for (const origin of updates.corsOrigins) {
      if (!isValidHttpUrl(origin)) {
        throw Object.assign(new Error(`Invalid CORS origin: ${origin}`), { statusCode: 400 });
      }
    }
  }

  const nextWebsiteUrl = updates.websiteUrl !== undefined ? updates.websiteUrl.trim() : app.websiteUrl;
  const nextManagerPortalUrl =
    updates.managerPortalUrl !== undefined ? updates.managerPortalUrl.trim() : app.managerPortalUrl || '';
  const nextManagerEmails =
    updates.allowedManagerEmails !== undefined
      ? normalizeManagerEmails(updates.allowedManagerEmails)
      : app.allowedManagerEmails || [];

  const nextAllowAny =
    updates.allowAnyRedirectUri !== undefined
      ? updates.allowAnyRedirectUri
      : updates.redirectUris && updates.redirectUris.length > 0
        ? false
        : Boolean(app.allowAnyRedirectUri);

  let nextRedirectUris = updates.redirectUris || app.redirectUris;
  if (!nextAllowAny && nextManagerPortalUrl && !nextRedirectUris.includes(nextManagerPortalUrl)) {
    nextRedirectUris = [...nextRedirectUris, nextManagerPortalUrl];
  }

  const nextCorsOrigins = deriveCorsOrigins(
    nextWebsiteUrl,
    nextManagerPortalUrl,
    nextRedirectUris,
    updates.corsOrigins !== undefined ? updates.corsOrigins : app.corsOrigins
  );

  const updated: ApplicationRecord = {
    ...app,
    name: updates.name?.trim() || app.name,
    description: updates.description !== undefined ? updates.description.trim() : app.description,
    websiteUrl: nextWebsiteUrl,
    managerPortalUrl: nextManagerPortalUrl,
    allowedManagerEmails: nextManagerEmails,
    redirectUris: nextRedirectUris,
    allowAnyRedirectUri: nextAllowAny,
    corsOrigins: nextCorsOrigins,
    authProviders: updates.authProviders || app.authProviders,
    updatedAt: new Date().toISOString(),
  };

  await dataStore.saveApplication(updated);
  return sanitizeApplicationForClient(updated);
}

export async function rotateApplicationSecret(appId: string, ownerUid: string) {
  const app = await dataStore.findApplicationById(appId);
  if (!app) throw Object.assign(new Error('Application not found.'), { statusCode: 404 });
  if (app.ownerUid !== ownerUid) {
    throw Object.assign(new Error('You do not own this application.'), { statusCode: 403 });
  }

  const rawSecret = `cs_live_${crypto.randomBytes(24).toString('base64url')}`;
  app.clientSecretHash = hashSecret(rawSecret);
  app.clientSecretPrefix = rawSecret.slice(0, 14) + '...';
  app.status = 'active';
  app.updatedAt = new Date().toISOString();
  await dataStore.saveApplication(app);

  return {
    application: sanitizeApplicationForClient(app),
    clientSecret: rawSecret,
  };
}

export async function revokeDeveloperApplication(appId: string, ownerUid: string) {
  const app = await dataStore.findApplicationById(appId);
  if (!app) throw Object.assign(new Error('Application not found.'), { statusCode: 404 });
  if (app.ownerUid !== ownerUid) {
    throw Object.assign(new Error('You do not own this application.'), { statusCode: 403 });
  }

  app.status = 'revoked';
  app.updatedAt = new Date().toISOString();
  await dataStore.saveApplication(app);
  return sanitizeApplicationForClient(app);
}

export async function activateDeveloperApplication(appId: string, ownerUid: string) {
  const app = await dataStore.findApplicationById(appId);
  if (!app) throw Object.assign(new Error('Application not found.'), { statusCode: 404 });
  if (app.ownerUid !== ownerUid) {
    throw Object.assign(new Error('You do not own this application.'), { statusCode: 403 });
  }

  app.status = 'active';
  app.updatedAt = new Date().toISOString();
  await dataStore.saveApplication(app);
  return sanitizeApplicationForClient(app);
}
