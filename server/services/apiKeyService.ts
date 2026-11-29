import crypto from 'node:crypto';
import { dataStore, type ApiKeyRecord } from '../repositories/dataStore.ts';
import { hashSecret } from './oidcTokenService.ts';

export function sanitizeApiKey(record: ApiKeyRecord) {
  return {
    keyId: record.keyId,
    appId: record.appId,
    name: record.name,
    prefix: record.prefix,
    scopes: record.scopes,
    status: record.status,
    lastUsedAt: record.lastUsedAt,
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
  };
}

export async function createDeveloperApiKey(input: {
  ownerUid: string;
  appId: string;
  name: string;
  scopes?: string[];
}) {
  const app = await dataStore.findApplicationById(input.appId);
  if (!app || app.ownerUid !== input.ownerUid) {
    throw Object.assign(new Error('Application not found or access denied.'), { statusCode: 404 });
  }
  if (app.status !== 'active') {
    throw Object.assign(new Error('Cannot create API keys for a revoked application.'), {
      statusCode: 400,
    });
  }

  const keyId = `key_${crypto.randomBytes(8).toString('hex')}`;
  const plaintextKey = `vg_live_${crypto.randomBytes(24).toString('base64url')}`;
  const prefix = plaintextKey.slice(0, 14) + '...';

  const record: ApiKeyRecord = {
    keyId,
    appId: input.appId,
    ownerUid: input.ownerUid,
    name: input.name.trim(),
    prefix,
    keyHash: hashSecret(plaintextKey),
    scopes: input.scopes?.length ? input.scopes : ['read:users', 'verify:tokens'],
    status: 'active',
    lastUsedAt: null,
    expiresAt: null,
    createdAt: new Date().toISOString(),
  };

  await dataStore.saveApiKey(record);

  return {
    apiKey: sanitizeApiKey(record),
    plaintextKey,
  };
}

export async function revokeDeveloperApiKey(keyId: string, ownerUid: string) {
  const existing = await dataStore.findApiKeyById(keyId);
  if (!existing || existing.ownerUid !== ownerUid) {
    throw Object.assign(new Error('API key not found or access denied.'), { statusCode: 404 });
  }

  existing.status = 'revoked';
  await dataStore.saveApiKey(existing);
  return sanitizeApiKey(existing);
}

export async function activateDeveloperApiKey(keyId: string, ownerUid: string) {
  const existing = await dataStore.findApiKeyById(keyId);
  if (!existing || existing.ownerUid !== ownerUid) {
    throw Object.assign(new Error('API key not found or access denied.'), { statusCode: 404 });
  }
  const app = await dataStore.findApplicationById(existing.appId);
  if (!app || app.status !== 'active') {
    throw Object.assign(new Error('Activate the parent application first before reactivating this API key.'), {
      statusCode: 400,
    });
  }

  existing.status = 'active';
  await dataStore.saveApiKey(existing);
  return sanitizeApiKey(existing);
}

export async function verifyDeveloperApiKey(plaintextKey: string): Promise<ApiKeyRecord | null> {
  const keyHash = hashSecret(plaintextKey);
  const record = await dataStore.findApiKeyByHash(keyHash);
  if (!record || record.status !== 'active') return null;
  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) return null;

  record.lastUsedAt = new Date().toISOString();
  await dataStore.saveApiKey(record);
  return record;
}
