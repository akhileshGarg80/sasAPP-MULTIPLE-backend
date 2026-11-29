import React from 'react';

const INDEPENDENT_SERVICES = [
  {
    name: '01. Authentication Service',
    location: 'server/controllers/authController.ts + firebaseAuthService.ts',
    responsibility:
      'Handles registration, password login, Google Sign-In session sync, password reset, email verification, and brute-force lockout protection.',
  },
  {
    name: '02. OAuth 2.0 / OIDC Service',
    location: 'server/controllers/oauthController.ts + oidcTokenService.ts',
    responsibility:
      'Implements Authorization Code + PKCE (S256), RS256 JWT ID/Access tokens, JWKS key publishing, refresh token family rotation, and RFC 7009 revocation.',
  },
  {
    name: '03. User Management Service',
    location: 'server/controllers/userController.ts',
    responsibility:
      'Manages user profiles, developer role transitions, security preferences, and per-device active session revocation.',
  },
  {
    name: '04. Application Management Service',
    location: 'server/controllers/applicationController.ts + applicationService.ts',
    responsibility:
      'Registers external applications, issues Client IDs, hashes Client Secrets with SHA-256, validates redirect URI allowlists, and supports secret rotation.',
  },
  {
    name: '05. API Key & Gateway Service',
    location: 'server/middleware/ + server/controllers/apiKeyController.ts',
    responsibility:
      'Enforces Helmet security headers, CORS origin allowlists, sliding-window rate limits, Zod validation, and NoSQL operator injection guards.',
  },
  {
    name: '06. Analytics & Audit Service',
    location: 'server/services/auditAndAnalyticsService.ts',
    responsibility:
      'Records immutable security audit events and aggregates real-time endpoint request volume, error rates, and latency telemetry.',
  },
  {
    name: '07. Documentation Service',
    location: 'server/services/openApiService.ts + /api/docs',
    responsibility:
      'Generates live OpenAPI 3.1.0 contracts and serves interactive Swagger UI plus multi-framework integration guides.',
  },
  {
    name: '08. Developer Console & Hosted Portal',
    location: 'src/components/*',
    responsibility:
      'Provides the central login/consent UI, user security portal, developer credential manager, and live external website OAuth simulator.',
  },
];

const COLLECTIONS = [
  {
    name: 'UserProfile',
    fields: 'uid, email, displayName, role (user|developer|admin), emailVerified, preferences, failedLoginAttempts, lockedUntil',
  },
  {
    name: 'Application',
    fields: 'appId, ownerUid, name, websiteUrl, clientId, clientSecretHash, redirectUris[], corsOrigins[], authProviders, status',
  },
  {
    name: 'ApiKey',
    fields: 'keyId, appId, ownerUid, name, prefix, keyHash, scopes[], status, lastUsedAt, expiresAt',
  },
  {
    name: 'OAuthCode',
    fields: 'code, clientId, uid, redirectUri, scope, state, nonce, codeChallenge, codeChallengeMethod, consumed, expiresAt',
  },
  {
    name: 'RefreshToken',
    fields: 'tokenHash, tokenFamily, clientId, uid, scope, revoked, replacedByHash, expiresAt',
  },
  {
    name: 'Session / AuditLog / ApiUsageMetric',
    fields: 'sessionId, logId, actorUid, eventType, outcome, endpoint, statusCode, latencyMs, timestamps',
  },
];

export const ArchitecturePage: React.FC<{ storageMode: 'mongodb' | 'memory' }> = ({ storageMode }) => {
  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-10">
      <div className="border-b border-slate-200 pb-5">
        <div className="text-xs text-slate-500">
          System Design · Active Store: {storageMode === 'mongodb' ? 'MongoDB Atlas (Mongoose)' : 'Runtime Local Store (Ready for MONGODB_URI)'}
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          Architecture, Database Schemas &amp; Deployment
        </h1>
      </div>

      {/* 8 Modular Services */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Modular Service Boundaries
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {INDEPENDENT_SERVICES.map((svc) => (
            <div key={svc.name} className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
              <div className="font-display text-base font-semibold text-slate-900">{svc.name}</div>
              <div className="font-mono text-xs text-blue-700">{svc.location}</div>
              <p className="text-sm text-slate-600 leading-relaxed">{svc.responsibility}</p>
            </div>
          ))}
        </div>
      </section>

      {/* MongoDB Atlas & Firestore Schemas */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            MongoDB Atlas Mongoose Schemas (Zero Plaintext Passwords)
          </h2>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-6 font-medium">Model</th>
              <th className="py-3 px-6 font-medium">Indexed Fields &amp; Attributes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {COLLECTIONS.map((col) => (
              <tr key={col.name}>
                <td className="py-3 px-6 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {col.name}
                </td>
                <td className="py-3 px-6 font-mono text-xs text-slate-600">{col.fields}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Deployment & Production Checklist */}
      <section className="bg-slate-900 text-slate-100 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold">Production Deployment Configuration</h2>
        <p className="text-sm text-slate-300 max-w-3xl">
          To connect MongoDB Atlas in production, set <code className="font-mono text-blue-300">MONGODB_URI</code> and{' '}
          <code className="font-mono text-blue-300">CORS_ALLOWED_ORIGINS</code> in your deployment Secrets, then
          build and start the Express + Vite production server:
        </p>
        <pre className="font-mono text-xs text-slate-200 bg-slate-950 rounded-lg p-4 overflow-x-auto">
{`npm install
npm run build
npm test
MONGODB_URI="mongodb+srv://<user>:<password>@cluster.mongodb.net/vanguard_auth" npm start`}
        </pre>
      </section>
    </main>
  );
};
