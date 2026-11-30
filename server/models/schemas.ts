import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const UserProfileSchema = new Schema(
  {
    uid: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    displayName: { type: String, required: true, trim: true },
    photoURL: { type: String, default: '' },
    role: { type: String, enum: ['user', 'developer', 'admin'], default: 'user' },
    emailVerified: { type: Boolean, default: false },
    preferences: {
      theme: { type: String, enum: ['light', 'system'], default: 'light' },
      securityAlerts: { type: Boolean, default: true },
      mfaEnforced: { type: Boolean, default: false },
    },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const ApplicationSchema = new Schema(
  {
    appId: { type: String, required: true, unique: true, index: true },
    ownerUid: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    websiteUrl: { type: String, default: '', trim: true },
    managerPortalUrl: { type: String, default: '', trim: true },
    allowedManagerEmails: { type: [String], default: [] },
    clientId: { type: String, required: true, unique: true, index: true },
    clientSecretHash: { type: String, required: true },
    clientSecretPrefix: { type: String, required: true },
    redirectUris: { type: [String], default: [] },
    allowAnyRedirectUri: { type: Boolean, default: false },
    corsOrigins: { type: [String], default: [] },
    scopes: { type: [String], default: ['openid', 'profile', 'email'] },
    authProviders: {
      emailPassword: { type: Boolean, default: true },
      google: { type: Boolean, default: true },
    },
    tokenTtlSeconds: { type: Number, default: 3600 },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
  },
  { timestamps: true }
);

const ApiKeySchema = new Schema(
  {
    keyId: { type: String, required: true, unique: true, index: true },
    appId: { type: String, required: true, index: true },
    ownerUid: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    prefix: { type: String, required: true },
    keyHash: { type: String, required: true, unique: true, index: true },
    scopes: { type: [String], default: ['read:users', 'verify:tokens'] },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    lastUsedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const OAuthCodeSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    clientId: { type: String, required: true, index: true },
    uid: { type: String, required: true, index: true },
    redirectUri: { type: String, required: true },
    scope: { type: String, required: true },
    state: { type: String, default: '' },
    nonce: { type: String, default: '' },
    codeChallenge: { type: String, default: '' },
    codeChallengeMethod: { type: String, enum: ['S256', 'plain', ''], default: '' },
    consumed: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

const RefreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    tokenFamily: { type: String, required: true, index: true },
    clientId: { type: String, required: true, index: true },
    uid: { type: String, required: true, index: true },
    scope: { type: String, required: true },
    revoked: { type: Boolean, default: false },
    replacedByHash: { type: String, default: null },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

const SessionSchema = new Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    uid: { type: String, required: true, index: true },
    clientId: { type: String, default: 'central-portal' },
    userAgent: { type: String, default: 'Unknown' },
    ipAddress: { type: String, default: '127.0.0.1' },
    active: { type: Boolean, default: true },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    logId: { type: String, required: true, unique: true, index: true },
    actorUid: { type: String, default: 'anonymous', index: true },
    appId: { type: String, default: null, index: true },
    eventType: { type: String, required: true, index: true },
    outcome: { type: String, enum: ['success', 'failure', 'blocked'], required: true },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    details: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

const ApiUsageMetricSchema = new Schema(
  {
    metricId: { type: String, required: true, unique: true },
    appId: { type: String, default: 'platform', index: true },
    ownerUid: { type: String, default: null, index: true },
    endpoint: { type: String, required: true, index: true },
    method: { type: String, required: true },
    statusCode: { type: Number, required: true },
    latencyMs: { type: Number, required: true },
  },
  { timestamps: true }
);

const ProductSchema = new Schema(
  {
    productId: { type: String, required: true, unique: true, index: true },
    appId: { type: String, required: true, index: true },
    clientId: { type: String, required: true, index: true },
    ownerUid: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    category: { type: String, default: 'General', trim: true },
    sku: { type: String, default: '', trim: true },
    price: { type: Number, default: 0 },
    currency: { type: String, default: 'INR', trim: true },
    inStock: { type: Boolean, default: true },
    specs: {
      type: [
        {
          label: { type: String, required: true },
          value: { type: String, required: true },
        },
      ],
      default: [],
    },
    images: {
      type: [
        {
          imageId: { type: String, required: true },
          url: { type: String, required: true },
          thumbUrl: { type: String, default: '' },
          caption: { type: String, default: '' },
          provider: { type: String, enum: ['imgbb', 'external'], default: 'imgbb' },
        },
      ],
      default: [],
    },
    status: { type: String, enum: ['published', 'draft'], default: 'published' },
  },
  { timestamps: true }
);

const PublishedSiteSchema = new Schema(
  {
    siteId: { type: String, required: true, unique: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    ownerUid: { type: String, required: true, index: true },
    appId: { type: String, default: '', index: true },
    clientId: { type: String, default: '' },
    title: { type: String, required: true, trim: true },
    siteType: {
      type: String,
      enum: ['public-store', 'seller-admin', 'oauth-login', 'custom'],
      default: 'custom',
    },
    htmlContent: { type: String, required: true },
    supabaseObjectPath: { type: String, default: '' },
    supabasePublicUrl: { type: String, default: '' },
    viewsCount: { type: Number, default: 0 },
    status: { type: String, enum: ['live', 'disabled'], default: 'live' },
  },
  { timestamps: true }
);

const MapLocationSchema = new Schema(
  {
    locationId: { type: String, required: true, unique: true, index: true },
    appId: { type: String, required: true, index: true },
    clientId: { type: String, required: true, index: true },
    ownerUid: { type: String, required: true, index: true },
    externalId: { type: String, default: '', index: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, default: 'General', trim: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    address: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    imageUrl: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['localStorage_migrated', 'direct_api', 'console', 'external_sync'],
      default: 'direct_api',
    },
    localStorageKey: { type: String, default: '' },
    tags: { type: [String], default: [] },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['published', 'draft'], default: 'published' },
  },
  { timestamps: true }
);

export type UserProfileDoc = InferSchemaType<typeof UserProfileSchema>;
export type ApplicationDoc = InferSchemaType<typeof ApplicationSchema>;
export type ApiKeyDoc = InferSchemaType<typeof ApiKeySchema>;
export type OAuthCodeDoc = InferSchemaType<typeof OAuthCodeSchema>;
export type RefreshTokenDoc = InferSchemaType<typeof RefreshTokenSchema>;
export type SessionDoc = InferSchemaType<typeof SessionSchema>;
export type AuditLogDoc = InferSchemaType<typeof AuditLogSchema>;
export type ApiUsageMetricDoc = InferSchemaType<typeof ApiUsageMetricSchema>;
export type ProductDoc = InferSchemaType<typeof ProductSchema>;
export type PublishedSiteDoc = InferSchemaType<typeof PublishedSiteSchema>;
export type MapLocationDoc = InferSchemaType<typeof MapLocationSchema>;

export const UserProfileModel =
  mongoose.models.UserProfile || mongoose.model('UserProfile', UserProfileSchema);
export const ApplicationModel =
  mongoose.models.Application || mongoose.model('Application', ApplicationSchema);
export const ApiKeyModel =
  mongoose.models.ApiKey || mongoose.model('ApiKey', ApiKeySchema);
export const OAuthCodeModel =
  mongoose.models.OAuthCode || mongoose.model('OAuthCode', OAuthCodeSchema);
export const RefreshTokenModel =
  mongoose.models.RefreshToken || mongoose.model('RefreshToken', RefreshTokenSchema);
export const SessionModel =
  mongoose.models.Session || mongoose.model('Session', SessionSchema);
export const AuditLogModel =
  mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
export const ApiUsageMetricModel =
  mongoose.models.ApiUsageMetric || mongoose.model('ApiUsageMetric', ApiUsageMetricSchema);
export const ProductModel =
  mongoose.models.Product || mongoose.model('Product', ProductSchema);
export const PublishedSiteModel =
  mongoose.models.PublishedSite || mongoose.model('PublishedSite', PublishedSiteSchema);
export const MapLocationModel =
  mongoose.models.MapLocation || mongoose.model('MapLocation', MapLocationSchema);
