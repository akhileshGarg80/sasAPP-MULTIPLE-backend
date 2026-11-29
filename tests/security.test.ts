import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { dataStore } from '../server/repositories/dataStore.ts';
import { createAuthorizationCode, isRedirectUriAllowed } from '../server/services/oidcTokenService.ts';
import {
  checkBruteForceLockout,
  clearFailedLoginAttempts,
  recordFailedLoginAttempt,
} from '../server/services/rateLimitService.ts';

describe('Platform Security & Validation Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await dataStore.init();
    await dataStore.upsertUser({
      uid: 'sec_test_user',
      email: 'sec@example.com',
      displayName: 'Security User',
      photoURL: '',
      role: 'user',
      emailVerified: true,
      preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  it('blocks unauthenticated access to protected routes', async () => {
    const appsRes = await request(app).get('/api/v1/applications');
    expect(appsRes.status).toBe(401);

    const keysRes = await request(app).get('/api/v1/api-keys');
    expect(keysRes.status).toBe(401);

    const meRes = await request(app).get('/api/v1/users/me');
    expect(meRes.status).toBe(401);
  });

  it('blocks NoSQL operator injection payloads', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $gt: '' }, password: 'password123' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_payload_keys');
  });

  it('rejects unregistered redirect_uri in OAuth authorization code generation', async () => {
    const clientApp = await dataStore.findApplicationByClientId('app_mywebsite_sandbox');
    const user = await dataStore.findUserByUid('sec_test_user');
    expect(clientApp).not.toBeNull();
    expect(user).not.toBeNull();

    await expect(
      createAuthorizationCode({
        app: clientApp!,
        user: user!,
        redirectUri: 'https://evil-phishing.example.com/callback',
        scope: 'openid',
      })
    ).rejects.toThrow('redirect_uri is not registered');
  });

  it('normalizes root trailing slashes for redirect_uri while strictly rejecting mismatched paths or origins', () => {
    const registered = ['https://my-demo.vercel.app', 'https://app.example.com/auth/callback'];
    expect(isRedirectUriAllowed(registered, 'https://my-demo.vercel.app/')).toBe(true);
    expect(isRedirectUriAllowed(registered, 'https://my-demo.vercel.app')).toBe(true);
    expect(isRedirectUriAllowed(registered, 'https://app.example.com/auth/callback/')).toBe(true);
    expect(isRedirectUriAllowed(registered, 'https://my-demo.vercel.app/evil')).toBe(false);
    expect(isRedirectUriAllowed(registered, 'https://evil.vercel.app/')).toBe(false);
  });

  it('enforces brute-force lockout after 5 consecutive failed attempts', () => {
    const id = 'locked.user@example.com';
    clearFailedLoginAttempts(id);

    for (let i = 0; i < 4; i++) {
      const attempt = recordFailedLoginAttempt(id);
      expect(attempt.locked).toBe(false);
    }

    const fifth = recordFailedLoginAttempt(id);
    expect(fifth.locked).toBe(true);
    expect(checkBruteForceLockout(id).locked).toBe(true);

    clearFailedLoginAttempts(id);
    expect(checkBruteForceLockout(id).locked).toBe(false);
  });

  it('includes rate-limit headers and serves OpenAPI 3.1.0 schema', async () => {
    const healthRes = await request(app).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-ratelimit-limit']).toBeTruthy();
    expect(healthRes.headers['x-ratelimit-remaining']).toBeTruthy();

    const openapiRes = await request(app).get('/api/v1/openapi.json');
    expect(openapiRes.status).toBe(200);
    expect(openapiRes.body.openapi).toBe('3.1.0');
    expect(openapiRes.body.paths['/api/v1/oauth/token']).toBeDefined();
  });

  it('allows same-origin Render requests and registered external application origins via CORS', async () => {
    const sameOriginRes = await request(app)
      .get('/api/v1/health')
      .set('Host', 'sasapp-multiple-backend.onrender.com')
      .set('Origin', 'https://sasapp-multiple-backend.onrender.com');
    expect(sameOriginRes.status).toBe(200);
    expect(sameOriginRes.headers['access-control-allow-origin']).toBe(
      'https://sasapp-multiple-backend.onrender.com'
    );

    const externalRes = await request(app)
      .options('/api/v1/oauth/token')
      .set('Origin', 'https://mywebsite.example.com');
    expect(externalRes.status).toBe(204);
    expect(externalRes.headers['access-control-allow-origin']).toBe('https://mywebsite.example.com');

    const blockedMgmtCors = await request(app)
      .get('/api/v1/applications')
      .set('Origin', 'https://untrusted-site.example.com');
    expect(blockedMgmtCors.status).toBe(500);
    expect(blockedMgmtCors.headers['access-control-allow-origin']).toBeUndefined();
  });
});
