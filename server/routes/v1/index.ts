import { Router } from 'express';
import { z } from 'zod';
import { getAuditLogs, getUsageAnalytics } from '../../controllers/analyticsController.ts';
import { activateApiKey, createApiKey, deleteApiKey, listApiKeys } from '../../controllers/apiKeyController.ts';
import {
  activateApplication,
  createApplication,
  listApplications,
  revokeApplication,
  rotateSecret,
  updateApplication,
} from '../../controllers/applicationController.ts';
import {
  forgotPassword,
  getGoogleAuthConfig,
  loginUser,
  logoutUser,
  registerUser,
  resetPassword,
  syncFirebaseSession,
  verifyEmail,
} from '../../controllers/authController.ts';
import {
  authorizeOAuth,
  getOAuthClientMetadata,
  refreshAliasEndpoint,
  revokeTokenEndpoint,
  tokenEndpoint,
  userInfoEndpoint,
} from '../../controllers/oauthController.ts';
import {
  createProduct,
  deleteProduct,
  getImgbbUploadStatus,
  getPublicCatalogProductHandler,
  listProducts,
  listPublicCatalogProductsHandler,
  updateProduct,
  uploadProductImageToImgbb,
} from '../../controllers/productController.ts';
import {
  createMapLocationHandler,
  deleteMapLocationHandler,
  getPublicMapGeoJsonHandler,
  getPublicMapLocationByIdHandler,
  listMapLocationsHandler,
  listPublicMapLocationsHandler,
  syncMapLocationsHandler,
  updateMapLocationHandler,
} from '../../controllers/mapController.ts';
import {
  checkSlugAvailability,
  deletePublishedSiteHandler,
  listPublishedSites,
  publishSiteHandler,
} from '../../controllers/siteController.ts';
import {
  getCurrentUser,
  listUserSessions,
  revokeUserSession,
  updateCurrentUser,
} from '../../controllers/userController.ts';
import {
  optionalApiKey,
  requireAuth,
  requireAuthOrApiKey,
  requireDeveloperRole,
} from '../../middleware/authMiddleware.ts';
import { rateLimitMiddleware } from '../../middleware/securityMiddleware.ts';
import { validateBody } from '../../middleware/validateMiddleware.ts';
import { dataStore } from '../../repositories/dataStore.ts';
import { buildOpenApiSpec } from '../../services/openApiService.ts';

const router = Router();

// Strict rate limit for auth mutations
const authRateLimit = rateLimitMiddleware(30, 15 * 60 * 1000);

// Validation schemas
const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(120),
  role: z.enum(['user', 'developer']).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

const resetPasswordSchema = z.object({
  oobCode: z.string().min(4).max(512),
  newPassword: z.string().min(8).max(128),
});

const verifyEmailSchema = z.object({
  idToken: z.string().min(10).optional(),
  oobCode: z.string().min(4).optional(),
});

const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  role: z.enum(['user', 'developer']).optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'system']).optional(),
      securityAlerts: z.boolean().optional(),
      mfaEnforced: z.boolean().optional(),
    })
    .optional(),
});

const createAppSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(300).optional(),
  websiteUrl: z.string().url().max(500).optional().or(z.literal('')),
  managerPortalUrl: z.string().url().max(500).optional().or(z.literal('')),
  allowedManagerEmails: z.array(z.string().email().max(254)).max(50).optional(),
  redirectUris: z.array(z.string().url().max(500)).max(10).optional(),
  allowAnyRedirectUri: z.boolean().optional(),
  corsOrigins: z.array(z.string().url().max(500)).max(10).optional(),
  authProviders: z
    .object({
      emailPassword: z.boolean(),
      google: z.boolean(),
    })
    .optional(),
});

const updateAppSchema = createAppSchema.partial();

const createApiKeySchema = z.object({
  appId: z.string().min(4).max(128),
  name: z.string().min(2).max(80),
  scopes: z.array(z.string().min(2).max(64)).max(10).optional(),
});

const oauthAuthorizeSchema = z.object({
  client_id: z.string().min(4).max(128),
  redirect_uri: z.string().url().max(500),
  response_type: z.literal('code'),
  scope: z.string().max(200).optional(),
  state: z.string().max(256).optional(),
  nonce: z.string().max(256).optional(),
  code_challenge: z.string().max(256).optional(),
  code_challenge_method: z.enum(['S256', 'plain', '']).optional(),
});

const oauthTokenSchema = z.object({
  grant_type: z.enum(['authorization_code', 'refresh_token']),
  code: z.string().max(256).optional(),
  client_id: z.string().max(128).optional(),
  client_secret: z.string().max(256).optional(),
  redirect_uri: z.string().url().max(500).optional(),
  code_verifier: z.string().max(256).optional(),
  refresh_token: z.string().max(512).optional(),
});

const refreshAliasSchema = z.object({
  refresh_token: z.string().min(8).max(512),
  client_id: z.string().max(128).optional(),
});

const revokeTokenSchema = z.object({
  token: z.string().min(8).max(512),
});

const imgbbUploadSchema = z.object({
  imageBase64: z.string().min(16).max(15_000_000),
  name: z.string().max(120).optional(),
  clientId: z.string().max(128).optional(),
  appId: z.string().max(128).optional(),
});

const productImageSchema = z.object({
  imageId: z.string().max(120).optional(),
  url: z.string().url().max(1000),
  thumbUrl: z.string().url().max(1000).optional().or(z.literal('')),
  caption: z.string().max(160).optional(),
  provider: z.enum(['imgbb', 'external']).optional(),
});

const productSpecSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(240),
});

const createProductSchema = z.object({
  appId: z.string().min(4).max(128).optional(),
  clientId: z.string().min(4).max(128).optional(),
  title: z.string().min(1).max(140),
  subtitle: z.string().max(200).optional(),
  description: z.string().max(4000).optional(),
  category: z.string().max(80).optional(),
  sku: z.string().max(64).optional(),
  price: z.number().min(0).max(100_000_000).optional(),
  currency: z.string().min(1).max(6).optional(),
  inStock: z.boolean().optional(),
  specs: z.array(productSpecSchema).max(30).optional(),
  images: z.array(productImageSchema).max(25).optional(),
  status: z.enum(['published', 'draft']).optional(),
});

const updateProductSchema = createProductSchema.omit({ appId: true, clientId: true }).partial();

const publishSiteSchema = z.object({
  slug: z.string().min(2).max(60),
  title: z.string().max(140).optional(),
  htmlContent: z.string().min(10).max(1_200_000),
  siteType: z.enum(['public-store', 'seller-admin', 'oauth-login', 'custom']).optional(),
  appId: z.string().max(128).optional().or(z.literal('')),
  clientId: z.string().max(128).optional().or(z.literal('')),
});

const mapLocationItemSchema = z
  .object({
    appId: z.string().max(128).optional(),
    clientId: z.string().max(128).optional(),
    externalId: z.string().max(140).optional(),
    id: z.union([z.string().max(140), z.number()]).optional(),
    title: z.string().max(140).optional(),
    name: z.string().max(140).optional(),
    label: z.string().max(140).optional(),
    category: z.string().max(80).optional(),
    type: z.string().max(80).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    address: z.string().max(300).optional(),
    description: z.string().max(2000).optional(),
    notes: z.string().max(2000).optional(),
    imageUrl: z.string().max(1000).optional().or(z.literal('')),
    photo: z.string().max(1000).optional().or(z.literal('')),
    source: z
      .enum(['localStorage_migrated', 'direct_api', 'console', 'external_sync'])
      .optional(),
    localStorageKey: z.string().max(120).optional(),
    tags: z.array(z.string().max(40)).max(20).optional(),
    payload: z.record(z.string(), z.unknown()).optional(),
    data: z.record(z.string(), z.unknown()).optional(),
    status: z.enum(['published', 'draft']).optional(),
  })
  .passthrough();

const updateMapLocationSchema = mapLocationItemSchema.omit({ appId: true, clientId: true }).partial();

const syncMapLocationsSchema = z.object({
  appId: z.string().max(128).optional(),
  clientId: z.string().max(128).optional(),
  localStorageFound: z.boolean(),
  localStorageKey: z.string().max(120).optional(),
  items: z.array(z.record(z.string(), z.unknown())).max(500).optional(),
});

// Health & OpenAPI Spec
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'vanguard-auth-platform',
    storageMode: dataStore.getStorageMode(),
    timestamp: new Date().toISOString(),
  });
});

router.get('/openapi.json', (req, res) => {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  const baseUrl = `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`;
  res.json(buildOpenApiSpec(baseUrl));
});

// Authentication Service
router.post('/auth/register', authRateLimit, validateBody(registerSchema), registerUser);
router.post('/auth/login', authRateLimit, validateBody(loginSchema), loginUser);
router.post('/auth/session', requireAuth, syncFirebaseSession);
router.get('/auth/google', getGoogleAuthConfig);
router.post('/auth/logout', requireAuth, logoutUser);
router.post('/auth/forgot-password', authRateLimit, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/auth/reset-password', authRateLimit, validateBody(resetPasswordSchema), resetPassword);
router.post('/auth/verify-email', authRateLimit, validateBody(verifyEmailSchema), verifyEmail);

// User Management Service
router.get('/users/me', optionalApiKey, requireAuth, getCurrentUser);
router.patch('/users/me', requireAuth, validateBody(updateProfileSchema), updateCurrentUser);
router.get('/users/me/sessions', requireAuth, listUserSessions);
router.delete('/users/me/sessions/:id', requireAuth, revokeUserSession);

// Application Management Service (Developer RBAC)
router.get('/applications', requireAuth, requireDeveloperRole, listApplications);
router.post(
  '/applications',
  requireAuth,
  requireDeveloperRole,
  validateBody(createAppSchema),
  createApplication
);
router.patch(
  '/applications/:id',
  requireAuth,
  requireDeveloperRole,
  validateBody(updateAppSchema),
  updateApplication
);
router.post('/applications/:id/rotate-secret', requireAuth, requireDeveloperRole, rotateSecret);
router.post('/applications/:id/activate', requireAuth, requireDeveloperRole, activateApplication);
router.delete('/applications/:id', requireAuth, requireDeveloperRole, revokeApplication);

// API Keys Service
router.get('/api-keys', requireAuth, requireDeveloperRole, listApiKeys);
router.post(
  '/api-keys',
  requireAuth,
  requireDeveloperRole,
  validateBody(createApiKeySchema),
  createApiKey
);
router.post('/api-keys/:id/activate', requireAuth, requireDeveloperRole, activateApiKey);
router.delete('/api-keys/:id', requireAuth, requireDeveloperRole, deleteApiKey);

// OAuth 2.0 / OIDC Service
router.get('/oauth/client/:clientId', getOAuthClientMetadata);
router.post('/oauth/authorize', requireAuth, validateBody(oauthAuthorizeSchema), authorizeOAuth);
router.post('/oauth/token', authRateLimit, validateBody(oauthTokenSchema), tokenEndpoint);
router.post('/tokens/refresh', authRateLimit, validateBody(refreshAliasSchema), refreshAliasEndpoint);
router.post('/oauth/revoke', authRateLimit, validateBody(revokeTokenSchema), revokeTokenEndpoint);
router.get('/oauth/userinfo', optionalApiKey, requireAuth, userInfoEndpoint);

// Analytics & Audit Service
router.get('/analytics/usage', requireAuth, getUsageAnalytics);
router.get('/audit-logs', requireAuth, getAuditLogs);

// ImgBB Multi-Image Upload Proxy (Developer or App-Authorized Manager Gmail)
router.get('/uploads/imgbb/status', requireAuth, getImgbbUploadStatus);
router.post(
  '/uploads/imgbb',
  requireAuth,
  validateBody(imgbbUploadSchema),
  uploadProductImageToImgbb
);

// Developer & Authorized Manager Products Service
router.get('/products', requireAuth, listProducts);
router.post(
  '/products',
  requireAuth,
  validateBody(createProductSchema),
  createProduct
);
router.patch(
  '/products/:id',
  requireAuth,
  validateBody(updateProductSchema),
  updateProduct
);
router.delete('/products/:id', requireAuth, deleteProduct);

// Public Storefront Catalog API (CORS-open read-only endpoints for external HTML sites)
router.get('/public/products', listPublicCatalogProductsHandler);
router.get('/public/products/:id', getPublicCatalogProductHandler);

// Direct HTML Publishing & Automatic Subdomain Hosting (Supabase + VanguardAuth)
router.get('/sites', requireAuth, listPublishedSites);
router.get('/sites/check-slug', requireAuth, checkSlugAvailability);
router.post('/sites', requireAuth, validateBody(publishSiteSchema), publishSiteHandler);
router.delete('/sites/:id', requireAuth, deletePublishedSiteHandler);

// OpenStreetMap Data Storage & localStorage-First Sync (Bearer Token OR Scoped x-api-key)
router.get('/maps/locations', requireAuthOrApiKey, listMapLocationsHandler);
router.post(
  '/maps/locations',
  requireAuthOrApiKey,
  validateBody(mapLocationItemSchema),
  createMapLocationHandler
);
router.post(
  '/maps/locations/sync',
  requireAuthOrApiKey,
  validateBody(syncMapLocationsSchema),
  syncMapLocationsHandler
);
router.patch(
  '/maps/locations/:id',
  requireAuthOrApiKey,
  validateBody(updateMapLocationSchema),
  updateMapLocationHandler
);
router.delete('/maps/locations/:id', requireAuthOrApiKey, deleteMapLocationHandler);

// Public OpenStreetMap Read API & GeoJSON Feed (CORS-open, No Login Required)
router.get('/public/maps/locations', listPublicMapLocationsHandler);
router.get('/public/maps/geojson', getPublicMapGeoJsonHandler);
router.get('/public/maps/locations/:id', getPublicMapLocationByIdHandler);

export default router;
