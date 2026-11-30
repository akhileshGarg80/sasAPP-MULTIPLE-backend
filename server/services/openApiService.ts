export function buildOpenApiSpec(serverUrl: string) {
  const baseUrl = serverUrl.replace(/\/+$/, '');
  return {
    openapi: '3.1.0',
    info: {
      title: 'VanguardAuth — Centralized Authentication & API Platform',
      version: '1.0.0',
      description:
        'Standards-based OAuth 2.0 / OpenID Connect identity provider and developer application management API powered by Firebase Auth and MongoDB Atlas schemas.',
    },
    servers: [{ url: baseUrl, description: 'Current Platform Environment' }],
    tags: [
      { name: 'Authentication', description: 'Registration, login, password reset, email verification, and session sync' },
      { name: 'OAuth 2.0 & OIDC', description: 'Authorization Code + PKCE, RS256 ID tokens, token rotation, JWKS, and revocation' },
      { name: 'Users', description: 'Authenticated user profile, preferences, and active session controls' },
      { name: 'Applications', description: 'Developer OAuth client registration, redirect URI allowlists, and secret rotation' },
      { name: 'API Keys', description: 'Scoped developer API key generation and revocation' },
      { name: 'Products & Gallery', description: 'Multi-image product management with ImgBB hosting and public storefront APIs' },
      { name: 'OpenStreetMap & Geo API', description: 'Store OpenStreetMap coordinates & flexible JSON with localStorage-first auto-sync and public GeoJSON feeds' },
      { name: 'HTML Hosting & Subdomains', description: 'Publish custom HTML directly for instant URLs and automatic subdomains' },
      { name: 'Analytics & Audit', description: 'API request telemetry and immutable security audit events' },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Firebase ID Token or VanguardAuth OIDC Access Token',
        },
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'Scoped developer API key (vg_live_...)',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            code: { type: 'string' },
          },
        },
        TokenBundle: {
          type: 'object',
          properties: {
            token_type: { type: 'string', example: 'Bearer' },
            expires_in: { type: 'integer', example: 3600 },
            access_token: { type: 'string' },
            id_token: { type: 'string' },
            refresh_token: { type: 'string' },
            scope: { type: 'string', example: 'openid profile email' },
          },
        },
        Application: {
          type: 'object',
          properties: {
            appId: { type: 'string' },
            name: { type: 'string' },
            websiteUrl: { type: 'string' },
            clientId: { type: 'string' },
            redirectUris: { type: 'array', items: { type: 'string' } },
            status: { type: 'string', enum: ['active', 'revoked'] },
          },
        },
      },
    },
    paths: {
      '/.well-known/openid-configuration': {
        get: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'OpenID Connect Discovery Metadata',
          responses: { '200': { description: 'OIDC Provider configuration document' } },
        },
      },
      '/.well-known/jwks.json': {
        get: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'JSON Web Key Set (RS256 Public Keys)',
          responses: { '200': { description: 'JWKS key array for verifying ID and Access tokens' } },
        },
      },
      '/api/v1/auth/register': {
        post: {
          tags: ['Authentication'],
          summary: 'Register user account via Firebase Auth',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password', 'displayName'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8 },
                    displayName: { type: 'string' },
                    role: { type: 'string', enum: ['user', 'developer'] },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Account registered and profile synced' },
            '409': { description: 'Email already exists' },
          },
        },
      },
      '/api/v1/auth/login': {
        post: {
          tags: ['Authentication'],
          summary: 'Authenticate with email and password',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Authenticated session and tokens' },
            '401': { description: 'Invalid credentials' },
            '429': { description: 'Account temporarily locked after repeated failures' },
          },
        },
      },
      '/api/v1/auth/session': {
        post: {
          tags: ['Authentication'],
          summary: 'Sync Firebase ID Token (Google or Email) with platform profile & session',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Synced user profile and active session' } },
        },
      },
      '/api/v1/auth/google': {
        get: {
          tags: ['Authentication'],
          summary: 'Retrieve Google Sign-In OAuth client configuration',
          responses: { '200': { description: 'Google provider configuration' } },
        },
      },
      '/api/v1/auth/logout': {
        post: {
          tags: ['Authentication'],
          summary: 'Terminate active session and revoke refresh tokens',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Session terminated' } },
        },
      },
      '/api/v1/auth/forgot-password': {
        post: {
          tags: ['Authentication'],
          summary: 'Send password reset email',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email'],
                  properties: { email: { type: 'string', format: 'email' } },
                },
              },
            },
          },
          responses: { '200': { description: 'Password reset instructions dispatched' } },
        },
      },
      '/api/v1/auth/reset-password': {
        post: {
          tags: ['Authentication'],
          summary: 'Confirm password reset with OOB code',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['oobCode', 'newPassword'],
                  properties: {
                    oobCode: { type: 'string' },
                    newPassword: { type: 'string', minLength: 8 },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Password updated' } },
        },
      },
      '/api/v1/auth/verify-email': {
        post: {
          tags: ['Authentication'],
          summary: 'Send or confirm email verification',
          responses: { '200': { description: 'Verification triggered or confirmed' } },
        },
      },
      '/api/v1/oauth/authorize': {
        post: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'Issue one-time Authorization Code after user consent',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['client_id', 'redirect_uri', 'response_type'],
                  properties: {
                    client_id: { type: 'string' },
                    redirect_uri: { type: 'string' },
                    response_type: { type: 'string', enum: ['code'] },
                    scope: { type: 'string', example: 'openid profile email' },
                    state: { type: 'string' },
                    nonce: { type: 'string' },
                    code_challenge: { type: 'string' },
                    code_challenge_method: { type: 'string', enum: ['S256', 'plain'] },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Authorization code and redirect URL returned' } },
        },
      },
      '/api/v1/oauth/token': {
        post: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'Exchange authorization code (+ PKCE verifier) or refresh token for OIDC tokens',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['grant_type'],
                  properties: {
                    grant_type: { type: 'string', enum: ['authorization_code', 'refresh_token'] },
                    code: { type: 'string' },
                    client_id: { type: 'string' },
                    client_secret: { type: 'string' },
                    redirect_uri: { type: 'string' },
                    code_verifier: { type: 'string' },
                    refresh_token: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'OIDC Token bundle',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/TokenBundle' } } },
            },
          },
        },
      },
      '/api/v1/tokens/refresh': {
        post: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'Rotate refresh token and issue fresh Access + ID tokens',
          responses: { '200': { description: 'Rotated token bundle' } },
        },
      },
      '/api/v1/oauth/revoke': {
        post: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'Revoke a refresh token family (RFC 7009)',
          responses: { '200': { description: 'Token revoked' } },
        },
      },
      '/api/v1/oauth/userinfo': {
        get: {
          tags: ['OAuth 2.0 & OIDC'],
          summary: 'Fetch OIDC claims for the authenticated access token',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'OIDC UserInfo claims' } },
        },
      },
      '/api/v1/users/me': {
        get: {
          tags: ['Users'],
          summary: 'Get current authenticated user profile',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'User profile record' } },
        },
        patch: {
          tags: ['Users'],
          summary: 'Update user profile preferences or upgrade to developer role',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Updated profile' } },
        },
      },
      '/api/v1/applications': {
        get: {
          tags: ['Applications'],
          summary: 'List developer OAuth applications',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'List of applications' } },
        },
        post: {
          tags: ['Applications'],
          summary: 'Register a new external client application',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Created application with one-time clientSecret' } },
        },
      },
      '/api/v1/api-keys': {
        get: {
          tags: ['API Keys'],
          summary: 'List developer API keys',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'List of masked API keys' } },
        },
        post: {
          tags: ['API Keys'],
          summary: 'Generate a scoped API key for an application',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Created API key (plaintext shown once)' } },
        },
      },
      '/api/v1/api-keys/{id}': {
        delete: {
          tags: ['API Keys'],
          summary: 'Revoke an API key immediately',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'API key revoked' } },
        },
      },
      '/api/v1/uploads/imgbb': {
        post: {
          tags: ['Products & Gallery'],
          summary: 'Upload a base64 product image to ImgBB server-side',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Image uploaded to ImgBB with public URL and thumbnail' } },
        },
      },
      '/api/v1/products': {
        get: {
          tags: ['Products & Gallery'],
          summary: 'List products and image galleries owned by developer',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Developer products list' } },
        },
        post: {
          tags: ['Products & Gallery'],
          summary: 'Create a product with details, specs, and multiple ImgBB images',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Created product' } },
        },
      },
      '/api/v1/public/products': {
        get: {
          tags: ['Products & Gallery'],
          summary: 'Fetch published products & multi-image galleries for external HTML websites (CORS enabled)',
          parameters: [
            { name: 'clientId', in: 'query', required: false, schema: { type: 'string' } },
            { name: 'category', in: 'query', required: false, schema: { type: 'string' } },
            { name: 'q', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Published products catalog with image galleries' } },
        },
      },
      '/api/v1/maps/locations': {
        get: {
          tags: ['OpenStreetMap & Geo API'],
          summary: 'List saved OpenStreetMap pins & flexible metadata for your application',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '200': { description: 'OpenStreetMap locations and migration stats' } },
        },
        post: {
          tags: ['OpenStreetMap & Geo API'],
          summary: 'Direct save/upsert OpenStreetMap pin + arbitrary custom JSON payload',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '201': { description: 'Location saved cleanly' } },
        },
      },
      '/api/v1/maps/locations/sync': {
        post: {
          tags: ['OpenStreetMap & Geo API'],
          summary: 'Smart conditional sync: imports existing localStorage items first if found, otherwise activates direct backend storage',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '200': { description: 'Sync summary and live locations array' } },
        },
      },
      '/api/v1/public/maps/locations': {
        get: {
          tags: ['OpenStreetMap & Geo API'],
          summary: 'Public read-only API returning published OpenStreetMap markers for any website (CORS enabled)',
          parameters: [
            { name: 'clientId', in: 'query', required: false, schema: { type: 'string' } },
            { name: 'category', in: 'query', required: false, schema: { type: 'string' } },
            { name: 'q', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Sanitized published locations + geographic bounds' } },
        },
      },
      '/api/v1/public/maps/geojson': {
        get: {
          tags: ['OpenStreetMap & Geo API'],
          summary: 'Public RFC 7946 GeoJSON FeatureCollection for Leaflet/OpenStreetMap viewers',
          parameters: [{ name: 'clientId', in: 'query', required: false, schema: { type: 'string' } }],
          responses: { '200': { description: 'GeoJSON FeatureCollection' } },
        },
      },
      '/api/v1/sites': {
        get: {
          tags: ['HTML Hosting & Subdomains'],
          summary: 'List published HTML sites and subdomain hosting metadata',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'List of published HTML sites' } },
        },
        post: {
          tags: ['HTML Hosting & Subdomains'],
          summary: 'Publish standalone HTML site for instant URL & automatic subdomain',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Published site summary and instant URLs' } },
        },
      },
      '/api/v1/analytics/usage': {
        get: {
          tags: ['Analytics & Audit'],
          summary: 'Retrieve API usage statistics and endpoint breakdown',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'API usage telemetry' } },
        },
      },
      '/api/v1/audit-logs': {
        get: {
          tags: ['Analytics & Audit'],
          summary: 'List security and authentication audit logs',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Audit log entries' } },
        },
      },
    },
  };
}
