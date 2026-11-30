import crypto from 'node:crypto';
import { exportJWK, generateKeyPair, jwtVerify, SignJWT, type JWK } from 'jose';
import { env } from '../config/env.ts';
import { dataStore, type ApplicationRecord, type UserProfileRecord } from '../repositories/dataStore.ts';

type GeneratedPair = Awaited<ReturnType<typeof generateKeyPair>>;

interface KeyMaterial {
  privateKey: GeneratedPair['privateKey'];
  publicKey: GeneratedPair['publicKey'];
  publicJwk: JWK;
  kid: string;
}

let keyMaterialPromise: Promise<KeyMaterial> | null = null;

async function getKeyMaterial(): Promise<KeyMaterial> {
  if (!keyMaterialPromise) {
    keyMaterialPromise = (async () => {
      const { publicKey, privateKey } = await generateKeyPair('RS256', {
        modulusLength: 2048,
      });
      const kid = crypto.createHash('sha256').update(crypto.randomBytes(16)).digest('hex').slice(0, 16);
      const jwk = await exportJWK(publicKey);
      jwk.use = 'sig';
      jwk.alg = 'RS256';
      jwk.kid = kid;
      return { privateKey, publicKey, publicJwk: jwk, kid };
    })();
  }
  return keyMaterialPromise;
}

export async function getJwksDocument(): Promise<{ keys: JWK[] }> {
  const { publicJwk } = await getKeyMaterial();
  return { keys: [publicJwk] };
}

export function getOpenIdConfiguration(baseUrl: string) {
  const issuer = baseUrl.replace(/\/+$/, '');
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/api/v1/oauth/token`,
    userinfo_endpoint: `${issuer}/api/v1/oauth/userinfo`,
    revocation_endpoint: `${issuer}/api/v1/oauth/revoke`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    scopes_supported: ['openid', 'profile', 'email', 'offline_access'],
    token_endpoint_auth_methods_supported: ['client_secret_post', 'none'],
    code_challenge_methods_supported: ['S256', 'plain'],
    claims_supported: ['sub', 'iss', 'aud', 'exp', 'iat', 'nonce', 'email', 'email_verified', 'name', 'role'],
  };
}

export function verifyPkceChallenge(
  codeVerifier: string,
  codeChallenge: string,
  method: 'S256' | 'plain' | ''
): boolean {
  if (!codeChallenge) return true;
  if (!codeVerifier || codeVerifier.length < 43 || codeVerifier.length > 128) return false;
  if (method === 'S256') {
    const digest = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    return timingSafeEqualStrings(digest, codeChallenge);
  }
  if (method === 'plain' || method === '') {
    return timingSafeEqualStrings(codeVerifier, codeChallenge);
  }
  return false;
}

export function isRedirectUriAllowed(registeredUris: string[], requestedUri: string): boolean {
  if (registeredUris.includes(requestedUri)) return true;
  try {
    const reqUrl = new URL(requestedUri);
    const reqNormalized = `${reqUrl.origin}${reqUrl.pathname.replace(/\/+$/, '') || '/'}${reqUrl.search}`;
    return registeredUris.some((reg) => {
      try {
        const regUrl = new URL(reg);
        const regNormalized = `${regUrl.origin}${regUrl.pathname.replace(/\/+$/, '') || '/'}${regUrl.search}`;
        return regNormalized === reqNormalized;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function isValidHttpRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function createAuthorizationCode(params: {
  app: ApplicationRecord;
  user: UserProfileRecord;
  redirectUri: string;
  scope: string;
  state?: string;
  nonce?: string;
  codeChallenge?: string;
  codeChallengeMethod?: 'S256' | 'plain' | '';
}): Promise<string> {
  if (!isValidHttpRedirectUri(params.redirectUri)) {
    throw Object.assign(new Error('redirect_uri must be a valid http or https URL.'), {
      statusCode: 400,
    });
  }
  if (params.app.allowAnyRedirectUri) {
    if (!params.codeChallenge) {
      throw Object.assign(
        new Error('PKCE code_challenge is required when dynamic redirect mode is enabled.'),
        { statusCode: 400 }
      );
    }
  } else if (!isRedirectUriAllowed(params.app.redirectUris, params.redirectUri)) {
    throw Object.assign(new Error('redirect_uri is not registered for this application.'), {
      statusCode: 400,
    });
  }
  if (params.app.status !== 'active') {
    throw Object.assign(new Error('Application credentials have been revoked.'), { statusCode: 403 });
  }

  if (params.app.allowAnyRedirectUri && params.app.ownerUid !== 'platform_system') {
    try {
      const origin = new URL(params.redirectUri).origin;
      if (origin && !params.app.corsOrigins.includes(origin)) {
        params.app.corsOrigins = [...params.app.corsOrigins, origin];
        params.app.updatedAt = new Date().toISOString();
        await dataStore.saveApplication(params.app);
      }
    } catch {
      // Ignore malformed origin
    }
  }

  const code = `vg_code_${crypto.randomBytes(24).toString('base64url')}`;
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  await dataStore.saveOAuthCode({
    code,
    clientId: params.app.clientId,
    uid: params.user.uid,
    redirectUri: params.redirectUri,
    scope: params.scope || 'openid profile email',
    state: params.state || '',
    nonce: params.nonce || '',
    codeChallenge: params.codeChallenge || '',
    codeChallengeMethod: params.codeChallengeMethod || '',
    consumed: false,
    expiresAt,
    createdAt: new Date().toISOString(),
  });

  return code;
}

export async function exchangeAuthorizationCode(params: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier?: string;
  clientSecret?: string;
  issuerUrl?: string;
}) {
  const app = await dataStore.findApplicationByClientId(params.clientId);
  if (!app || app.status !== 'active') {
    throw Object.assign(new Error('Invalid or revoked client_id.'), { statusCode: 401 });
  }

  const record = await dataStore.consumeOAuthCode(params.code);
  if (!record) {
    throw Object.assign(new Error('Authorization code is invalid or already used.'), {
      statusCode: 400,
    });
  }

  if (record.clientId !== params.clientId) {
    throw Object.assign(new Error('Authorization code was not issued to this client_id.'), {
      statusCode: 400,
    });
  }

  if (record.redirectUri !== params.redirectUri) {
    throw Object.assign(new Error('redirect_uri mismatch.'), { statusCode: 400 });
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    throw Object.assign(new Error('Authorization code has expired.'), { statusCode: 400 });
  }

  // Enforce PKCE if code_challenge was supplied, or confidential client_secret
  if (record.codeChallenge) {
    if (
      !params.codeVerifier ||
      !verifyPkceChallenge(params.codeVerifier, record.codeChallenge, record.codeChallengeMethod)
    ) {
      throw Object.assign(new Error('PKCE code_verifier validation failed.'), { statusCode: 400 });
    }
  } else if (params.clientSecret) {
    const hash = hashSecret(params.clientSecret);
    if (!timingSafeEqualStrings(hash, app.clientSecretHash)) {
      throw Object.assign(new Error('Invalid client_secret.'), { statusCode: 401 });
    }
  } else {
    throw Object.assign(
      new Error('Either PKCE code_verifier or confidential client_secret is required.'),
      { statusCode: 400 }
    );
  }

  const user = await dataStore.findUserByUid(record.uid);
  if (!user) {
    throw Object.assign(new Error('Authenticated user profile not found.'), { statusCode: 404 });
  }

  return issueTokenBundle({
    app,
    user,
    scope: record.scope,
    nonce: record.nonce,
    issuerUrl: params.issuerUrl || env.oidcIssuer,
  });
}

export async function rotateRefreshToken(params: {
  refreshToken: string;
  clientId?: string;
  issuerUrl?: string;
}) {
  const tokenHash = hashSecret(params.refreshToken);
  const existing = await dataStore.findRefreshToken(tokenHash);
  if (!existing) {
    throw Object.assign(new Error('Invalid refresh token.'), { statusCode: 401 });
  }

  if (existing.revoked) {
    // Replay detection: revoke entire token family immediately!
    await dataStore.revokeRefreshTokenFamily(existing.tokenFamily);
    throw Object.assign(
      new Error('Refresh token reuse detected. Token family revoked for security.'),
      { statusCode: 401 }
    );
  }

  if (params.clientId && existing.clientId !== params.clientId) {
    throw Object.assign(new Error('Refresh token client_id mismatch.'), { statusCode: 401 });
  }

  if (new Date(existing.expiresAt).getTime() < Date.now()) {
    throw Object.assign(new Error('Refresh token has expired.'), { statusCode: 401 });
  }

  const app = await dataStore.findApplicationByClientId(existing.clientId);
  if (!app || app.status !== 'active') {
    throw Object.assign(new Error('Application credentials revoked.'), { statusCode: 401 });
  }

  const user = await dataStore.findUserByUid(existing.uid);
  if (!user) {
    throw Object.assign(new Error('User not found.'), { statusCode: 404 });
  }

  const bundle = await issueTokenBundle({
    app,
    user,
    scope: existing.scope,
    tokenFamily: existing.tokenFamily,
    issuerUrl: params.issuerUrl || env.oidcIssuer,
  });

  const newHash = hashSecret(bundle.refresh_token);
  await dataStore.markRefreshTokenRotated(tokenHash, newHash);

  return bundle;
}

export async function revokeToken(token: string): Promise<void> {
  const tokenHash = hashSecret(token);
  const existing = await dataStore.findRefreshToken(tokenHash);
  if (existing) {
    await dataStore.revokeRefreshTokenFamily(existing.tokenFamily);
  }
}

export async function verifyOidcAccessToken(token: string, expectedIssuer?: string) {
  const { publicKey } = await getKeyMaterial();
  const { payload } = await jwtVerify(token, publicKey, {
    issuer: expectedIssuer ? [expectedIssuer, env.oidcIssuer] : undefined,
  });
  return payload;
}

async function issueTokenBundle(params: {
  app: ApplicationRecord;
  user: UserProfileRecord;
  scope: string;
  nonce?: string;
  tokenFamily?: string;
  issuerUrl: string;
}) {
  const { privateKey, kid } = await getKeyMaterial();
  const ttl = params.app.tokenTtlSeconds || 3600;
  const issuer = params.issuerUrl.replace(/\/+$/, '');
  const nowSec = Math.floor(Date.now() / 1000);

  const accessToken = await new SignJWT({
    scope: params.scope,
    client_id: params.app.clientId,
    role: params.user.role,
    email: params.user.email,
    token_use: 'access',
  })
    .setProtectedHeader({ alg: 'RS256', kid, typ: 'JWT' })
    .setIssuer(issuer)
    .setSubject(params.user.uid)
    .setAudience(params.app.clientId)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + ttl)
    .setJti(crypto.randomUUID())
    .sign(privateKey);

  const idTokenClaims: Record<string, unknown> = {
    email: params.user.email,
    email_verified: params.user.emailVerified,
    name: params.user.displayName,
    picture: params.user.photoURL || '',
    role: params.user.role,
    azp: params.app.clientId,
  };
  if (params.nonce) {
    idTokenClaims.nonce = params.nonce;
  }

  const idToken = await new SignJWT(idTokenClaims)
    .setProtectedHeader({ alg: 'RS256', kid, typ: 'JWT' })
    .setIssuer(issuer)
    .setSubject(params.user.uid)
    .setAudience(params.app.clientId)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + ttl)
    .setJti(crypto.randomUUID())
    .sign(privateKey);

  const rawRefreshToken = `vg_rt_${crypto.randomBytes(32).toString('base64url')}`;
  const refreshHash = hashSecret(rawRefreshToken);
  const family = params.tokenFamily || `fam_${crypto.randomUUID()}`;

  await dataStore.saveRefreshToken({
    tokenHash: refreshHash,
    tokenFamily: family,
    clientId: params.app.clientId,
    uid: params.user.uid,
    scope: params.scope,
    revoked: false,
    replacedByHash: null,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
  });

  return {
    token_type: 'Bearer',
    expires_in: ttl,
    access_token: accessToken,
    id_token: idToken,
    refresh_token: rawRefreshToken,
    scope: params.scope,
  };
}

export function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
