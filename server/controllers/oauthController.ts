import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';
import {
  createAuthorizationCode,
  exchangeAuthorizationCode,
  getJwksDocument,
  getOpenIdConfiguration,
  revokeToken,
  rotateRefreshToken,
} from '../services/oidcTokenService.ts';

function resolveRequestOrigin(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`;
}

export function openIdDiscovery(req: Request, res: Response): void {
  res.json(getOpenIdConfiguration(resolveRequestOrigin(req)));
}

export async function jwksEndpoint(_req: Request, res: Response): Promise<void> {
  const jwks = await getJwksDocument();
  res.json(jwks);
}

export async function getOAuthClientMetadata(req: Request, res: Response): Promise<void> {
  const clientId = String(req.params.clientId || '');
  const app = await dataStore.findApplicationByClientId(clientId);
  if (!app || app.status !== 'active') {
    res.status(404).json({ error: 'Client application not found or revoked.', code: 'invalid_client' });
    return;
  }

  res.json({
    appId: app.appId,
    ownerUid: app.ownerUid,
    clientId: app.clientId,
    name: app.name,
    description: app.description,
    websiteUrl: app.websiteUrl,
    redirectUris: app.redirectUris,
    allowAnyRedirectUri: Boolean(app.allowAnyRedirectUri),
    scopes: app.scopes,
    authProviders: app.authProviders,
  });
}

export async function authorizeOAuth(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required before consent.', code: 'unauthorized' });
    return;
  }

  const {
    client_id,
    redirect_uri,
    response_type,
    scope,
    state,
    nonce,
    code_challenge,
    code_challenge_method,
  } = req.body as {
    client_id: string;
    redirect_uri: string;
    response_type: string;
    scope?: string;
    state?: string;
    nonce?: string;
    code_challenge?: string;
    code_challenge_method?: 'S256' | 'plain' | '';
  };

  if (response_type !== 'code') {
    res.status(400).json({ error: 'Only response_type=code is supported.', code: 'unsupported_response_type' });
    return;
  }

  const app = await dataStore.findApplicationByClientId(client_id);
  if (!app || app.status !== 'active') {
    res.status(400).json({ error: 'Invalid or revoked client_id.', code: 'invalid_client' });
    return;
  }

  try {
    const code = await createAuthorizationCode({
      app,
      user: req.authUser,
      redirectUri: redirect_uri,
      scope: scope || 'openid profile email',
      state,
      nonce,
      codeChallenge: code_challenge,
      codeChallengeMethod: code_challenge_method || (code_challenge ? 'S256' : ''),
    });

    const callbackUrl = new URL(redirect_uri);
    callbackUrl.searchParams.set('code', code);
    if (state) callbackUrl.searchParams.set('state', state);

    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: app.appId,
      eventType: 'oauth.authorize',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { clientId: app.clientId, scope: scope || 'openid profile email' },
    });

    res.json({
      code,
      state: state || '',
      redirectUrl: callbackUrl.toString(),
    });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Authorization failed.',
      code: 'authorize_failed',
    });
  }
}

export async function tokenEndpoint(req: Request, res: Response): Promise<void> {
  const {
    grant_type,
    code,
    client_id,
    client_secret,
    redirect_uri,
    code_verifier,
    refresh_token,
  } = req.body as {
    grant_type: string;
    code?: string;
    client_id?: string;
    client_secret?: string;
    redirect_uri?: string;
    code_verifier?: string;
    refresh_token?: string;
  };

  const issuerUrl = resolveRequestOrigin(req);

  try {
    if (grant_type === 'authorization_code') {
      if (!code || !client_id || !redirect_uri) {
        res.status(400).json({
          error: 'code, client_id, and redirect_uri are required for authorization_code grant.',
          code: 'invalid_request',
        });
        return;
      }

      const bundle = await exchangeAuthorizationCode({
        code,
        clientId: client_id,
        redirectUri: redirect_uri,
        codeVerifier: code_verifier,
        clientSecret: client_secret,
        issuerUrl,
      });

      await recordAuditEvent({
        actorUid: client_id,
        eventType: 'oauth.token_exchange',
        outcome: 'success',
        ipAddress: req.ip || '',
        details: { grant_type, clientId: client_id },
      });

      res.json(bundle);
      return;
    }

    if (grant_type === 'refresh_token') {
      if (!refresh_token) {
        res.status(400).json({ error: 'refresh_token is required.', code: 'invalid_request' });
        return;
      }
      const bundle = await rotateRefreshToken({
        refreshToken: refresh_token,
        clientId: client_id,
        issuerUrl,
      });

      await recordAuditEvent({
        actorUid: client_id || 'refresh_client',
        eventType: 'oauth.token_refresh',
        outcome: 'success',
        ipAddress: req.ip || '',
      });

      res.json(bundle);
      return;
    }

    res.status(400).json({
      error: 'Unsupported grant_type. Use authorization_code or refresh_token.',
      code: 'unsupported_grant_type',
    });
  } catch (err: any) {
    await recordAuditEvent({
      actorUid: client_id || 'anonymous',
      eventType: 'oauth.token_error',
      outcome: 'failure',
      ipAddress: req.ip || '',
      details: { grant_type, reason: err?.message },
    });
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Token exchange failed.',
      code: 'invalid_grant',
    });
  }
}

export async function refreshAliasEndpoint(req: Request, res: Response): Promise<void> {
  req.body = { ...req.body, grant_type: 'refresh_token' };
  await tokenEndpoint(req, res);
}

export async function revokeTokenEndpoint(req: Request, res: Response): Promise<void> {
  const { token } = (req.body || {}) as { token?: string };
  if (!token) {
    res.status(400).json({ error: 'token is required.', code: 'invalid_request' });
    return;
  }
  await revokeToken(token);
  await recordAuditEvent({
    actorUid: 'oauth_client',
    eventType: 'oauth.token_revoked',
    outcome: 'success',
    ipAddress: req.ip || '',
  });
  res.json({ ok: true, revoked: true });
}

export async function userInfoEndpoint(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  res.json({
    sub: req.authUser.uid,
    email: req.authUser.email,
    email_verified: req.authUser.emailVerified,
    name: req.authUser.displayName,
    picture: req.authUser.photoURL || undefined,
    role: req.authUser.role,
    updated_at: Math.floor(new Date(req.authUser.updatedAt).getTime() / 1000),
  });
}
