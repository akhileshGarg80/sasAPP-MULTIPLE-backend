import crypto from 'node:crypto';
import { createLocalJWKSet, jwtVerify } from 'jose';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { dataStore } from '../server/repositories/dataStore.ts';
import { createAuthorizationCode, verifyPkceChallenge } from '../server/services/oidcTokenService.ts';

describe('OAuth 2.0 / OpenID Connect Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await dataStore.init();
    await dataStore.upsertUser({
      uid: 'test_uid_oauth_01',
      email: 'oauth.tester@example.com',
      displayName: 'OAuth Tester',
      photoURL: '',
      role: 'developer',
      emailVerified: true,
      preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  it('exposes valid OpenID Discovery metadata and RS256 JWKS', async () => {
    const discoveryRes = await request(app).get('/.well-known/openid-configuration');
    expect(discoveryRes.status).toBe(200);
    expect(discoveryRes.body.response_types_supported).toContain('code');
    expect(discoveryRes.body.code_challenge_methods_supported).toContain('S256');
    expect(discoveryRes.body.id_token_signing_alg_values_supported).toContain('RS256');

    const jwksRes = await request(app).get('/.well-known/jwks.json');
    expect(jwksRes.status).toBe(200);
    expect(Array.isArray(jwksRes.body.keys)).toBe(true);
    expect(jwksRes.body.keys[0].alg).toBe('RS256');
    expect(jwksRes.body.keys[0].kty).toBe('RSA');
  });

  it('completes full Authorization Code + PKCE S256 -> Token Exchange -> UserInfo -> Refresh Rotation -> Replay Revocation', async () => {
    const clientApp = await dataStore.findApplicationByClientId('app_mywebsite_sandbox');
    const user = await dataStore.findUserByUid('test_uid_oauth_01');
    expect(clientApp).not.toBeNull();
    expect(user).not.toBeNull();

    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const nonce = 'nonce_integration_123';
    const redirectUri = clientApp!.redirectUris[0];

    expect(verifyPkceChallenge(codeVerifier, codeChallenge, 'S256')).toBe(true);
    expect(verifyPkceChallenge('wrong_verifier_string_that_is_long_enough_for_check', codeChallenge, 'S256')).toBe(false);

    const code = await createAuthorizationCode({
      app: clientApp!,
      user: user!,
      redirectUri,
      scope: 'openid profile email',
      state: 'state_xyz',
      nonce,
      codeChallenge,
      codeChallengeMethod: 'S256',
    });

    // Exchange code with valid PKCE verifier
    const tokenRes = await request(app).post('/api/v1/oauth/token').send({
      grant_type: 'authorization_code',
      code,
      client_id: clientApp!.clientId,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    });

    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.token_type).toBe('Bearer');
    expect(tokenRes.body.access_token).toBeTruthy();
    expect(tokenRes.body.id_token).toBeTruthy();
    expect(tokenRes.body.refresh_token).toBeTruthy();

    // Verify RS256 ID token against JWKS endpoint
    const jwksRes = await request(app).get('/.well-known/jwks.json');
    const jwks = createLocalJWKSet(jwksRes.body);
    const verifiedId = await jwtVerify(tokenRes.body.id_token, jwks, {
      audience: clientApp!.clientId,
    });
    expect(verifiedId.payload.sub).toBe('test_uid_oauth_01');
    expect(verifiedId.payload.nonce).toBe(nonce);
    expect(verifiedId.payload.email).toBe('oauth.tester@example.com');

    // Call OIDC UserInfo with issued access token
    const userInfoRes = await request(app)
      .get('/api/v1/oauth/userinfo')
      .set('Authorization', `Bearer ${tokenRes.body.access_token}`);
    expect(userInfoRes.status).toBe(200);
    expect(userInfoRes.body.sub).toBe('test_uid_oauth_01');
    expect(userInfoRes.body.email).toBe('oauth.tester@example.com');

    // Code replay must fail
    const replayCodeRes = await request(app).post('/api/v1/oauth/token').send({
      grant_type: 'authorization_code',
      code,
      client_id: clientApp!.clientId,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    });
    expect(replayCodeRes.status).toBe(400);

    // Refresh token rotation
    const refreshRes = await request(app).post('/api/v1/tokens/refresh').send({
      refresh_token: tokenRes.body.refresh_token,
      client_id: clientApp!.clientId,
    });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.refresh_token).not.toBe(tokenRes.body.refresh_token);

    // Reusing old refresh token triggers token-family revocation
    const reuseRes = await request(app).post('/api/v1/tokens/refresh').send({
      refresh_token: tokenRes.body.refresh_token,
      client_id: clientApp!.clientId,
    });
    expect(reuseRes.status).toBe(401);

    // Subsequent use of rotated child token must also be revoked
    const childAfterReuseRes = await request(app).post('/api/v1/tokens/refresh').send({
      refresh_token: refreshRes.body.refresh_token,
      client_id: clientApp!.clientId,
    });
    expect(childAfterReuseRes.status).toBe(401);
  });

  it('allows creating an app with only a name, then connecting a deployed Vercel URL later for OAuth PKCE', async () => {
    const { createDeveloperApplication, updateDeveloperApplication } = await import(
      '../server/services/applicationService.ts'
    );
    const created = await createDeveloperApplication({
      ownerUid: 'test_uid_oauth_01',
      name: 'Random Site App',
    });
    expect(created.application.websiteUrl).toBe('');
    expect(created.application.redirectUris).toEqual([]);

    const deployedUrl = 'https://sds-kappa-nine.vercel.app/';
    const updated = await updateDeveloperApplication(created.application.appId, 'test_uid_oauth_01', {
      websiteUrl: 'https://sds-kappa-nine.vercel.app',
      redirectUris: [deployedUrl],
    });
    expect(updated.redirectUris).toContain(deployedUrl);
    expect(updated.corsOrigins).toContain('https://sds-kappa-nine.vercel.app');

    const storedApp = await dataStore.findApplicationByClientId(created.application.clientId);
    const user = await dataStore.findUserByUid('test_uid_oauth_01');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const code = await createAuthorizationCode({
      app: storedApp!,
      user: user!,
      redirectUri: deployedUrl,
      scope: 'openid profile email',
      codeChallenge,
      codeChallengeMethod: 'S256',
    });

    const tokenRes = await request(app)
      .post('/api/v1/oauth/token')
      .set('Origin', 'https://sds-kappa-nine.vercel.app')
      .send({
        grant_type: 'authorization_code',
        code,
        client_id: created.application.clientId,
        redirect_uri: deployedUrl,
        code_verifier: codeVerifier,
      });

    expect(tokenRes.status).toBe(200);
    expect(tokenRes.headers['access-control-allow-origin']).toBe('https://sds-kappa-nine.vercel.app');
    expect(tokenRes.body.access_token).toBeTruthy();
  });

  it('supports immediate login and redirect back from any HTTP/HTTPS HTML URL when app is created with only a name (Dynamic PKCE Mode)', async () => {
    const { createDeveloperApplication } = await import('../server/services/applicationService.ts');
    const created = await createDeveloperApplication({
      ownerUid: 'test_uid_oauth_01',
      name: 'Zero Config HTML App',
    });
    expect(created.application.allowAnyRedirectUri).toBe(true);

    const storedApp = await dataStore.findApplicationByClientId(created.application.clientId);
    const user = await dataStore.findUserByUid('test_uid_oauth_01');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const dynamicVercelUrl = 'https://any-visitor-demo.vercel.app/';

    // Without PKCE code_challenge, dynamic redirect must fail
    await expect(
      createAuthorizationCode({
        app: storedApp!,
        user: user!,
        redirectUri: dynamicVercelUrl,
        scope: 'openid',
      })
    ).rejects.toThrow('PKCE code_challenge is required');

    // Non-HTTP schemes must always fail
    await expect(
      createAuthorizationCode({
        app: storedApp!,
        user: user!,
        redirectUri: 'javascript:alert(1)',
        scope: 'openid',
        codeChallenge,
        codeChallengeMethod: 'S256',
      })
    ).rejects.toThrow('valid http or https URL');

    // Valid PKCE request succeeds for any deployed HTML URL and exchanges tokens via CORS
    const code = await createAuthorizationCode({
      app: storedApp!,
      user: user!,
      redirectUri: dynamicVercelUrl,
      scope: 'openid profile email',
      codeChallenge,
      codeChallengeMethod: 'S256',
    });

    const tokenRes = await request(app)
      .post('/api/v1/oauth/token')
      .set('Origin', 'https://any-visitor-demo.vercel.app')
      .send({
        grant_type: 'authorization_code',
        code,
        client_id: created.application.clientId,
        redirect_uri: dynamicVercelUrl,
        code_verifier: codeVerifier,
      });

    expect(tokenRes.status).toBe(200);
    expect(tokenRes.headers['access-control-allow-origin']).toBe('https://any-visitor-demo.vercel.app');
    expect(tokenRes.body.id_token).toBeTruthy();
  });

  it('allows owners to revoke and reactivate applications and API keys, while blocking non-owners', async () => {
    const {
      activateDeveloperApplication,
      createDeveloperApplication,
      revokeDeveloperApplication,
    } = await import('../server/services/applicationService.ts');
    const {
      activateDeveloperApiKey,
      createDeveloperApiKey,
      revokeDeveloperApiKey,
    } = await import('../server/services/apiKeyService.ts');

    const created = await createDeveloperApplication({
      ownerUid: 'test_uid_oauth_01',
      name: 'Reactivate Test App',
    });

    const apiKeyRes = await createDeveloperApiKey({
      ownerUid: 'test_uid_oauth_01',
      appId: created.application.appId,
      name: 'Reactivate Test Key',
    });

    const revoked = await revokeDeveloperApplication(created.application.appId, 'test_uid_oauth_01');
    expect(revoked.status).toBe('revoked');

    const revokedKey = await revokeDeveloperApiKey(apiKeyRes.apiKey.keyId, 'test_uid_oauth_01');
    expect(revokedKey.status).toBe('revoked');

    // API key cannot be activated while parent app is revoked
    await expect(
      activateDeveloperApiKey(apiKeyRes.apiKey.keyId, 'test_uid_oauth_01')
    ).rejects.toThrow('Activate the parent application first');

    // Non-owner cannot reactivate another developer's app
    await expect(
      activateDeveloperApplication(created.application.appId, 'attacker_uid_999')
    ).rejects.toThrow('You do not own this application');

    // Owner reactivates app and API key
    const reactivated = await activateDeveloperApplication(created.application.appId, 'test_uid_oauth_01');
    expect(reactivated.status).toBe('active');

    const reactivatedKey = await activateDeveloperApiKey(apiKeyRes.apiKey.keyId, 'test_uid_oauth_01');
    expect(reactivatedKey.status).toBe('active');
  });
});
