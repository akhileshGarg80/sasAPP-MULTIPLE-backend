export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: 'user' | 'developer' | 'admin';
  emailVerified: boolean;
  preferences: {
    theme: 'light' | 'system';
    securityAlerts: boolean;
    mfaEnforced: boolean;
  };
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperApplication {
  appId: string;
  ownerUid: string;
  name: string;
  description: string;
  websiteUrl: string;
  managerPortalUrl?: string;
  allowedManagerEmails?: string[];
  clientId: string;
  clientSecretPrefix: string;
  redirectUris: string[];
  allowAnyRedirectUri?: boolean;
  corsOrigins: string[];
  scopes: string[];
  authProviders: {
    emailPassword: boolean;
    google: boolean;
  };
  tokenTtlSeconds: number;
  status: 'active' | 'revoked';
  isSystemSandbox?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeveloperApiKey {
  keyId: string;
  appId: string;
  name: string;
  prefix: string;
  scopes: string[];
  status: 'active' | 'revoked';
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface SessionRecord {
  sessionId: string;
  uid: string;
  clientId: string;
  userAgent: string;
  ipAddress: string;
  active: boolean;
  lastSeenAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface AuditLogRecord {
  logId: string;
  actorUid: string;
  appId: string | null;
  eventType: string;
  outcome: 'success' | 'failure' | 'blocked';
  ipAddress: string;
  userAgent: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface UsageAnalytics {
  totalRequests: number;
  successCount: number;
  errorCount: number;
  successRate: number;
  avgLatencyMs: number;
  byEndpoint: Array<{
    endpoint: string;
    count: number;
    errors: number;
    avgLatencyMs: number;
  }>;
  recentRequests: Array<{
    metricId: string;
    appId: string;
    endpoint: string;
    method: string;
    statusCode: number;
    latencyMs: number;
    createdAt: string;
  }>;
}

export interface OAuthClientMetadata {
  appId: string;
  ownerUid: string;
  clientId: string;
  name: string;
  description: string;
  websiteUrl: string;
  redirectUris: string[];
  allowAnyRedirectUri?: boolean;
  scopes: string[];
  authProviders: {
    emailPassword: boolean;
    google: boolean;
  };
}

export interface ProductImage {
  imageId: string;
  url: string;
  thumbUrl: string;
  caption: string;
  provider: 'imgbb' | 'external';
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface DeveloperProduct {
  productId: string;
  appId: string;
  clientId: string;
  ownerUid: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  sku: string;
  price: number;
  currency: string;
  inStock: boolean;
  specs: ProductSpec[];
  images: ProductImage[];
  status: 'published' | 'draft';
  createdAt: string;
  updatedAt: string;
}

export interface PublishedSiteUrls {
  instantUrl: string;
  renderInstantUrl: string;
  subdomainUrl: string;
  supabaseUrl: string;
  customDomainConfigured: boolean;
}

export interface PublishedSiteSummary {
  siteId: string;
  slug: string;
  appId: string;
  clientId: string;
  title: string;
  siteType: 'public-store' | 'seller-admin' | 'oauth-login' | 'custom';
  htmlBytes: number;
  viewsCount: number;
  status: 'live' | 'disabled';
  urls: PublishedSiteUrls;
  createdAt: string;
  updatedAt: string;
}

export interface HostingConfigInfo {
  supabaseUrl: string;
  supabaseProjectId: string;
  supabasePublishableKeyPrefix: string;
  supabaseStorageSyncConfigured: boolean;
  customBaseDomain: string | null;
  baseUrl: string;
  renderBaseUrl: string;
}

export interface MapLocationItem {
  locationId: string;
  appId: string;
  clientId: string;
  ownerUid?: string;
  externalId: string;
  title: string;
  category: string;
  latitude: number;
  longitude: number;
  address: string;
  description: string;
  imageUrl: string;
  source: 'localStorage_migrated' | 'direct_api' | 'console' | 'external_sync';
  localStorageKey?: string;
  tags: string[];
  payload: Record<string, unknown>;
  status: 'published' | 'draft';
  createdAt: string;
  updatedAt: string;
}

export interface MapSyncResult {
  mode: 'migrated_local_storage_then_direct' | 'direct_storage_started';
  appId: string;
  clientId: string;
  appName: string;
  localStorageFound: boolean;
  migratedCount: number;
  updatedCount: number;
  skippedCount: number;
  directModeReady: boolean;
  syncedLocations: MapLocationItem[];
  locations: MapLocationItem[];
}

export interface PublicMapResponse {
  application: {
    name: string;
    clientId: string;
    websiteUrl: string;
  } | null;
  locations: MapLocationItem[];
  total: number;
  bounds: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  } | null;
}
