import type { NextFunction, Request, Response } from 'express';
import { dataStore, type ApiKeyRecord, type UserProfileRecord } from '../repositories/dataStore.ts';
import { verifyDeveloperApiKey } from '../services/apiKeyService.ts';
import { verifyFirebaseIdToken } from '../services/firebaseAuthService.ts';
import { verifyOidcAccessToken } from '../services/oidcTokenService.ts';

export interface AuthenticatedRequest extends Request {
  authUser?: UserProfileRecord;
  authTokenType?: 'firebase' | 'oidc';
  oidcClientId?: string;
  apiKeyRecord?: ApiKeyRecord;
  apiKeyAppId?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Missing or malformed Authorization: Bearer token.',
      code: 'unauthorized',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty bearer token.', code: 'unauthorized' });
    return;
  }

  try {
    // 1. Try Firebase ID token first
    try {
      const decoded = await verifyFirebaseIdToken(token);
      let profile = await dataStore.findUserByUid(decoded.uid);
      const now = new Date().toISOString();
      if (!profile) {
        profile = {
          uid: decoded.uid,
          email: (decoded.email || `${decoded.uid}@users.local`).toLowerCase(),
          displayName: decoded.name || decoded.email?.split('@')[0] || 'Platform User',
          photoURL: decoded.picture || '',
          role: 'developer',
          emailVerified: Boolean(decoded.email_verified),
          preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
          createdAt: now,
          updatedAt: now,
        };
        await dataStore.upsertUser(profile);
      } else if (profile.emailVerified !== Boolean(decoded.email_verified)) {
        profile.emailVerified = Boolean(decoded.email_verified);
        profile.updatedAt = now;
        await dataStore.upsertUser(profile);
      }
      req.authUser = profile;
      req.authTokenType = 'firebase';
      next();
      return;
    } catch {
      // 2. Try VanguardAuth RS256 OIDC Access Token
      const payload = await verifyOidcAccessToken(token);
      const uid = typeof payload.sub === 'string' ? payload.sub : '';
      if (!uid) {
        res.status(401).json({ error: 'Token subject is invalid.', code: 'invalid_token' });
        return;
      }
      const profile = await dataStore.findUserByUid(uid);
      if (!profile) {
        res.status(401).json({ error: 'User profile not found.', code: 'user_not_found' });
        return;
      }
      req.authUser = profile;
      req.authTokenType = 'oidc';
      req.oidcClientId = typeof payload.client_id === 'string' ? payload.client_id : undefined;
      next();
      return;
    }
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token.', code: 'invalid_token' });
  }
}

export async function optionalApiKey(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const apiKey = req.headers['x-api-key'];
  if (typeof apiKey === 'string' && apiKey.trim()) {
    const record = await verifyDeveloperApiKey(apiKey.trim());
    if (!record) {
      res.status(401).json({ error: 'Invalid or revoked x-api-key.', code: 'invalid_api_key' });
      return;
    }
    req.apiKeyRecord = record;
    req.apiKeyAppId = record.appId;
  }
  next();
}

export async function requireAuthOrApiKey(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const apiKey = req.headers['x-api-key'];
  if (typeof apiKey === 'string' && apiKey.trim() && !req.headers.authorization) {
    const record = await verifyDeveloperApiKey(apiKey.trim());
    if (!record) {
      res.status(401).json({ error: 'Invalid or revoked x-api-key.', code: 'invalid_api_key' });
      return;
    }
    const app = await dataStore.findApplicationById(record.appId);
    if (!app || app.status !== 'active') {
      res.status(403).json({ error: 'Parent application for this API key is revoked.', code: 'app_revoked' });
      return;
    }
    const ownerProfile = (await dataStore.findUserByUid(record.ownerUid)) || {
      uid: record.ownerUid,
      email: '',
      displayName: 'API Key Client',
      photoURL: '',
      role: 'developer' as const,
      emailVerified: true,
      preferences: { theme: 'light' as const, securityAlerts: true, mfaEnforced: false },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    req.authUser = ownerProfile;
    req.apiKeyRecord = record;
    req.apiKeyAppId = record.appId;
    next();
    return;
  }

  return requireAuth(req, res, next);
}

export function requireDeveloperRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'unauthorized' });
    return;
  }
  if (req.authUser.role !== 'developer' && req.authUser.role !== 'admin') {
    res.status(403).json({
      error: 'Developer role required. Upgrade your profile to developer in Account Settings.',
      code: 'developer_role_required',
    });
    return;
  }
  next();
}
