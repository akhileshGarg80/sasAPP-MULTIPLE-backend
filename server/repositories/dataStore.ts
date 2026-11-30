import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../config/env.ts';
import {
  ApiKeyModel,
  ApiUsageMetricModel,
  ApplicationModel,
  AuditLogModel,
  MapLocationModel,
  OAuthCodeModel,
  ProductModel,
  PublishedSiteModel,
  RefreshTokenModel,
  SessionModel,
  UserProfileModel,
} from '../models/schemas.ts';

export interface UserProfileRecord {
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
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationRecord {
  appId: string;
  ownerUid: string;
  name: string;
  description: string;
  websiteUrl: string;
  managerPortalUrl?: string;
  allowedManagerEmails?: string[];
  clientId: string;
  clientSecretHash: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface ApiKeyRecord {
  keyId: string;
  appId: string;
  ownerUid: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  status: 'active' | 'revoked';
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface OAuthCodeRecord {
  code: string;
  clientId: string;
  uid: string;
  redirectUri: string;
  scope: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256' | 'plain' | '';
  consumed: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface RefreshTokenRecord {
  tokenHash: string;
  tokenFamily: string;
  clientId: string;
  uid: string;
  scope: string;
  revoked: boolean;
  replacedByHash: string | null;
  expiresAt: string;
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

export interface ApiUsageMetricRecord {
  metricId: string;
  appId: string;
  ownerUid: string | null;
  endpoint: string;
  method: string;
  statusCode: number;
  latencyMs: number;
  createdAt: string;
}

export interface ProductImageRecord {
  imageId: string;
  url: string;
  thumbUrl: string;
  caption: string;
  provider: 'imgbb' | 'external';
}

export interface ProductSpecRecord {
  label: string;
  value: string;
}

export interface ProductRecord {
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
  specs: ProductSpecRecord[];
  images: ProductImageRecord[];
  status: 'published' | 'draft';
  createdAt: string;
  updatedAt: string;
}

export interface PublishedSiteRecord {
  siteId: string;
  slug: string;
  ownerUid: string;
  appId: string;
  clientId: string;
  title: string;
  siteType: 'public-store' | 'seller-admin' | 'oauth-login' | 'custom';
  htmlContent: string;
  supabaseObjectPath: string;
  supabasePublicUrl: string;
  viewsCount: number;
  status: 'live' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export interface MapLocationRecord {
  locationId: string;
  appId: string;
  clientId: string;
  ownerUid: string;
  externalId: string;
  title: string;
  category: string;
  latitude: number;
  longitude: number;
  address: string;
  description: string;
  imageUrl: string;
  source: 'localStorage_migrated' | 'direct_api' | 'console' | 'external_sync';
  localStorageKey: string;
  tags: string[];
  payload: Record<string, unknown>;
  status: 'published' | 'draft';
  createdAt: string;
  updatedAt: string;
}

class PlatformDataStore {
  private useMongo = false;
  private users = new Map<string, UserProfileRecord>();
  private applications = new Map<string, ApplicationRecord>();
  private apiKeys = new Map<string, ApiKeyRecord>();
  private oauthCodes = new Map<string, OAuthCodeRecord>();
  private refreshTokens = new Map<string, RefreshTokenRecord>();
  private sessions = new Map<string, SessionRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private usageMetrics: ApiUsageMetricRecord[] = [];
  private products = new Map<string, ProductRecord>();
  private publishedSites = new Map<string, PublishedSiteRecord>();
  private mapLocations = new Map<string, MapLocationRecord>();

  private snapshotPath = path.join(os.tmpdir(), 'vanguard-auth-store.json');

  private loadLocalSnapshot(): void {
    if (process.env.VITEST) return;
    try {
      if (!fs.existsSync(this.snapshotPath)) return;
      const raw = JSON.parse(fs.readFileSync(this.snapshotPath, 'utf8')) as {
        users?: UserProfileRecord[];
        applications?: ApplicationRecord[];
        apiKeys?: ApiKeyRecord[];
        sessions?: SessionRecord[];
        auditLogs?: AuditLogRecord[];
        products?: ProductRecord[];
        publishedSites?: PublishedSiteRecord[];
        mapLocations?: MapLocationRecord[];
      };
      raw.users?.forEach((u) => this.users.set(u.uid, u));
      raw.applications?.forEach((a) => this.applications.set(a.appId, a));
      raw.apiKeys?.forEach((k) => this.apiKeys.set(k.keyId, k));
      raw.sessions?.forEach((s) => this.sessions.set(s.sessionId, s));
      raw.products?.forEach((p) => this.products.set(p.productId, p));
      raw.publishedSites?.forEach((site) => this.publishedSites.set(site.siteId, site));
      raw.mapLocations?.forEach((loc) => this.mapLocations.set(loc.locationId, loc));
      if (Array.isArray(raw.auditLogs)) this.auditLogs = raw.auditLogs.slice(0, 500);
    } catch {
      // Ignore corrupt snapshot
    }
  }

  private saveLocalSnapshot(): void {
    if (this.useMongo || process.env.VITEST) return;
    try {
      const payload = {
        users: Array.from(this.users.values()),
        applications: Array.from(this.applications.values()),
        apiKeys: Array.from(this.apiKeys.values()),
        sessions: Array.from(this.sessions.values()),
        products: Array.from(this.products.values()),
        publishedSites: Array.from(this.publishedSites.values()),
        mapLocations: Array.from(this.mapLocations.values()),
        auditLogs: this.auditLogs.slice(0, 200),
      };
      fs.writeFileSync(this.snapshotPath, JSON.stringify(payload), 'utf8');
    } catch {
      // Ignore write failures
    }
  }

  async init(): Promise<{ mode: 'mongodb' | 'memory' }> {
    if (env.mongodbUri) {
      try {
        await mongoose.connect(env.mongodbUri, {
          serverSelectionTimeoutMS: 5000,
        });
        this.useMongo = true;
      } catch (err) {
        console.warn(
          'MongoDB Atlas connection unavailable; falling back to local runtime store:',
          err instanceof Error ? err.message : String(err)
        );
        this.useMongo = false;
      }
    }
    if (!this.useMongo) {
      this.loadLocalSnapshot();
    }
    await this.ensureSandboxApplication();
    return { mode: this.useMongo ? 'mongodb' : 'memory' };
  }

  getStorageMode(): 'mongodb' | 'memory' {
    return this.useMongo ? 'mongodb' : 'memory';
  }

  private async ensureSandboxApplication(): Promise<void> {
    const existing = await this.findApplicationByClientId('app_mywebsite_sandbox');
    if (existing) return;

    const now = new Date().toISOString();
    const secretHash = crypto.createHash('sha256').update('sandbox_public_pkce_only').digest('hex');
    const sandboxApp: ApplicationRecord = {
      appId: 'app_sandbox_001',
      ownerUid: 'platform_system',
      name: 'MyWebsite OAuth Demo',
      description: 'Reference external website demonstrating OAuth 2.0 Authorization Code + PKCE flow.',
      websiteUrl: env.appUrl,
      managerPortalUrl: '',
      allowedManagerEmails: [],
      clientId: 'app_mywebsite_sandbox',
      clientSecretHash: secretHash,
      clientSecretPrefix: 'cs_pub_',
      redirectUris: [
        `${env.appUrl}/oauth/callback`,
        'https://sasapp-multiple-backend.onrender.com/oauth/callback',
        'http://localhost:3000/oauth/callback',
        'https://mywebsite.example.com/auth/callback',
      ],
      corsOrigins: [
        env.appUrl,
        'https://sasapp-multiple-backend.onrender.com',
        'http://localhost:3000',
      ],
      scopes: ['openid', 'profile', 'email'],
      authProviders: { emailPassword: true, google: true },
      tokenTtlSeconds: 3600,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    await this.saveApplication(sandboxApp);
  }

  // ---- Users ----
  async findUserByUid(uid: string): Promise<UserProfileRecord | null> {
    if (this.useMongo) {
      const doc = await UserProfileModel.findOne({ uid }).lean();
      return doc ? this.normalizeUser(doc) : null;
    }
    return this.users.get(uid) || null;
  }

  async findUserByEmail(email: string): Promise<UserProfileRecord | null> {
    const normalized = email.trim().toLowerCase();
    if (this.useMongo) {
      const doc = await UserProfileModel.findOne({ email: normalized }).lean();
      return doc ? this.normalizeUser(doc) : null;
    }
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === normalized) return user;
    }
    return null;
  }

  async upsertUser(user: UserProfileRecord): Promise<UserProfileRecord> {
    if (this.useMongo) {
      const doc = await UserProfileModel.findOneAndUpdate(
        { uid: user.uid },
        {
          $set: {
            email: user.email.toLowerCase(),
            displayName: user.displayName,
            photoURL: user.photoURL,
            role: user.role,
            emailVerified: user.emailVerified,
            preferences: user.preferences,
            failedLoginAttempts: user.failedLoginAttempts,
            lockedUntil: user.lockedUntil ? new Date(user.lockedUntil) : null,
            lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt) : null,
          },
        },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizeUser(doc);
    }
    this.users.set(user.uid, user);
    this.saveLocalSnapshot();
    return user;
  }

  // ---- Applications ----
  async saveApplication(app: ApplicationRecord): Promise<ApplicationRecord> {
    if (this.useMongo) {
      const doc = await ApplicationModel.findOneAndUpdate(
        { appId: app.appId },
        { $set: app },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizeApplication(doc);
    }
    this.applications.set(app.appId, app);
    this.saveLocalSnapshot();
    return app;
  }

  async findApplicationById(appId: string): Promise<ApplicationRecord | null> {
    if (this.useMongo) {
      const doc = await ApplicationModel.findOne({ appId }).lean();
      return doc ? this.normalizeApplication(doc) : null;
    }
    return this.applications.get(appId) || null;
  }

  async findApplicationByClientId(clientId: string): Promise<ApplicationRecord | null> {
    if (this.useMongo) {
      const doc = await ApplicationModel.findOne({ clientId }).lean();
      return doc ? this.normalizeApplication(doc) : null;
    }
    for (const app of this.applications.values()) {
      if (app.clientId === clientId) return app;
    }
    return null;
  }

  async listApplicationsByOwner(ownerUid: string): Promise<ApplicationRecord[]> {
    if (this.useMongo) {
      const docs = await ApplicationModel.find({
        $or: [{ ownerUid }, { ownerUid: 'platform_system' }],
      })
        .sort({ createdAt: -1 })
        .lean();
      return docs.map((d) => this.normalizeApplication(d));
    }
    return Array.from(this.applications.values())
      .filter((a) => a.ownerUid === ownerUid || a.ownerUid === 'platform_system')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listApplicationsManagedByUser(uid: string, email: string): Promise<ApplicationRecord[]> {
    const normalizedEmail = email.trim().toLowerCase();
    if (this.useMongo) {
      const orConditions: Array<Record<string, unknown>> = [{ ownerUid: uid }];
      if (normalizedEmail) {
        orConditions.push({ allowedManagerEmails: normalizedEmail });
      }
      const docs = await ApplicationModel.find({ $or: orConditions }).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeApplication(d));
    }
    return Array.from(this.applications.values())
      .filter(
        (a) =>
          a.ownerUid === uid ||
          (normalizedEmail &&
            Array.isArray(a.allowedManagerEmails) &&
            a.allowedManagerEmails.some((e) => e.toLowerCase() === normalizedEmail))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listAllCorsOrigins(): Promise<string[]> {
    const collect = (
      apps: Array<{
        websiteUrl?: string;
        managerPortalUrl?: string;
        redirectUris?: string[];
        corsOrigins?: string[];
      }>
    ) => {
      const set = new Set<string>();
      for (const a of apps) {
        for (const raw of [
          a.websiteUrl,
          a.managerPortalUrl,
          ...(a.redirectUris || []),
          ...(a.corsOrigins || []),
        ]) {
          if (!raw) continue;
          try {
            const u = new URL(raw);
            set.add(u.origin);
          } catch {
            // ignore
          }
        }
      }
      return Array.from(set);
    };
    if (this.useMongo) {
      const docs = await ApplicationModel.find({ status: 'active' })
        .select('websiteUrl managerPortalUrl redirectUris corsOrigins')
        .lean();
      return collect(docs);
    }
    return collect(Array.from(this.applications.values()).filter((a) => a.status === 'active'));
  }

  async deleteApplication(appId: string): Promise<boolean> {
    if (this.useMongo) {
      const res = await ApplicationModel.deleteOne({ appId });
      return res.deletedCount > 0;
    }
    const deleted = this.applications.delete(appId);
    if (deleted) this.saveLocalSnapshot();
    return deleted;
  }

  // ---- API Keys ----
  async saveApiKey(key: ApiKeyRecord): Promise<ApiKeyRecord> {
    if (this.useMongo) {
      const doc = await ApiKeyModel.findOneAndUpdate(
        { keyId: key.keyId },
        {
          $set: {
            ...key,
            lastUsedAt: key.lastUsedAt ? new Date(key.lastUsedAt) : null,
            expiresAt: key.expiresAt ? new Date(key.expiresAt) : null,
          },
        },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizeApiKey(doc);
    }
    this.apiKeys.set(key.keyId, key);
    this.saveLocalSnapshot();
    return key;
  }

  async findApiKeyById(keyId: string): Promise<ApiKeyRecord | null> {
    if (this.useMongo) {
      const doc = await ApiKeyModel.findOne({ keyId }).lean();
      return doc ? this.normalizeApiKey(doc) : null;
    }
    return this.apiKeys.get(keyId) || null;
  }

  async findApiKeyByHash(keyHash: string): Promise<ApiKeyRecord | null> {
    if (this.useMongo) {
      const doc = await ApiKeyModel.findOne({ keyHash }).lean();
      return doc ? this.normalizeApiKey(doc) : null;
    }
    for (const key of this.apiKeys.values()) {
      if (key.keyHash === keyHash) return key;
    }
    return null;
  }

  async listApiKeysByOwner(ownerUid: string): Promise<ApiKeyRecord[]> {
    if (this.useMongo) {
      const docs = await ApiKeyModel.find({ ownerUid }).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeApiKey(d));
    }
    return Array.from(this.apiKeys.values())
      .filter((k) => k.ownerUid === ownerUid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // ---- OAuth Codes ----
  async saveOAuthCode(record: OAuthCodeRecord): Promise<void> {
    if (this.useMongo) {
      await OAuthCodeModel.create({
        ...record,
        expiresAt: new Date(record.expiresAt),
      });
      return;
    }
    this.oauthCodes.set(record.code, record);
  }

  async consumeOAuthCode(code: string): Promise<OAuthCodeRecord | null> {
    if (this.useMongo) {
      const doc = await OAuthCodeModel.findOneAndUpdate(
        { code, consumed: false },
        { $set: { consumed: true } },
        { new: false, lean: true }
      );
      if (!doc) return null;
      return {
        code: String(doc.code),
        clientId: String(doc.clientId),
        uid: String(doc.uid),
        redirectUri: String(doc.redirectUri),
        scope: String(doc.scope),
        state: String(doc.state || ''),
        nonce: String(doc.nonce || ''),
        codeChallenge: String(doc.codeChallenge || ''),
        codeChallengeMethod: (doc.codeChallengeMethod || '') as 'S256' | 'plain' | '',
        consumed: Boolean(doc.consumed),
        expiresAt: new Date(doc.expiresAt).toISOString(),
        createdAt: new Date(doc.createdAt).toISOString(),
      };
    }
    const existing = this.oauthCodes.get(code);
    if (!existing || existing.consumed) return null;
    existing.consumed = true;
    this.oauthCodes.set(code, existing);
    return existing;
  }

  // ---- Refresh Tokens ----
  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    if (this.useMongo) {
      await RefreshTokenModel.create({
        ...record,
        expiresAt: new Date(record.expiresAt),
      });
      return;
    }
    this.refreshTokens.set(record.tokenHash, record);
  }

  async findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    if (this.useMongo) {
      const doc = await RefreshTokenModel.findOne({ tokenHash }).lean();
      if (!doc) return null;
      return {
        tokenHash: String(doc.tokenHash),
        tokenFamily: String(doc.tokenFamily),
        clientId: String(doc.clientId),
        uid: String(doc.uid),
        scope: String(doc.scope),
        revoked: Boolean(doc.revoked),
        replacedByHash: doc.replacedByHash ? String(doc.replacedByHash) : null,
        expiresAt: new Date(doc.expiresAt).toISOString(),
        createdAt: new Date(doc.createdAt).toISOString(),
      };
    }
    return this.refreshTokens.get(tokenHash) || null;
  }

  async markRefreshTokenRotated(tokenHash: string, replacedByHash: string): Promise<void> {
    if (this.useMongo) {
      await RefreshTokenModel.updateOne(
        { tokenHash },
        { $set: { revoked: true, replacedByHash } }
      );
      return;
    }
    const existing = this.refreshTokens.get(tokenHash);
    if (existing) {
      existing.revoked = true;
      existing.replacedByHash = replacedByHash;
    }
  }

  async revokeRefreshTokenFamily(tokenFamily: string): Promise<void> {
    if (this.useMongo) {
      await RefreshTokenModel.updateMany({ tokenFamily }, { $set: { revoked: true } });
      return;
    }
    for (const token of this.refreshTokens.values()) {
      if (token.tokenFamily === tokenFamily) token.revoked = true;
    }
  }

  async revokeRefreshTokensForUser(uid: string): Promise<void> {
    if (this.useMongo) {
      await RefreshTokenModel.updateMany({ uid }, { $set: { revoked: true } });
      return;
    }
    for (const token of this.refreshTokens.values()) {
      if (token.uid === uid) token.revoked = true;
    }
  }

  // ---- Sessions ----
  async saveSession(session: SessionRecord): Promise<SessionRecord> {
    if (this.useMongo) {
      const doc = await SessionModel.findOneAndUpdate(
        { sessionId: session.sessionId },
        {
          $set: {
            ...session,
            lastSeenAt: new Date(session.lastSeenAt),
            expiresAt: new Date(session.expiresAt),
          },
        },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizeSession(doc);
    }
    this.sessions.set(session.sessionId, session);
    this.saveLocalSnapshot();
    return session;
  }

  async listSessionsByUid(uid: string): Promise<SessionRecord[]> {
    if (this.useMongo) {
      const docs = await SessionModel.find({ uid, active: true }).sort({ lastSeenAt: -1 }).lean();
      return docs.map((d) => this.normalizeSession(d));
    }
    return Array.from(this.sessions.values())
      .filter((s) => s.uid === uid && s.active)
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  }

  async revokeSession(sessionId: string, uid: string): Promise<boolean> {
    if (this.useMongo) {
      const res = await SessionModel.updateOne({ sessionId, uid }, { $set: { active: false } });
      return res.modifiedCount > 0;
    }
    const existing = this.sessions.get(sessionId);
    if (!existing || existing.uid !== uid) return false;
    existing.active = false;
    this.saveLocalSnapshot();
    return true;
  }

  async revokeAllSessionsForUser(uid: string): Promise<void> {
    if (this.useMongo) {
      await SessionModel.updateMany({ uid }, { $set: { active: false } });
      return;
    }
    for (const s of this.sessions.values()) {
      if (s.uid === uid) s.active = false;
    }
    this.saveLocalSnapshot();
  }

  // ---- Audit Logs ----
  async addAuditLog(log: AuditLogRecord): Promise<void> {
    if (this.useMongo) {
      await AuditLogModel.create(log);
      return;
    }
    this.auditLogs.unshift(log);
    if (this.auditLogs.length > 500) {
      this.auditLogs.length = 500;
    }
    this.saveLocalSnapshot();
  }

  async listAuditLogs(actorUid: string, limit = 50): Promise<AuditLogRecord[]> {
    if (this.useMongo) {
      const docs = await AuditLogModel.find({ actorUid }).sort({ createdAt: -1 }).limit(limit).lean();
      return docs.map((d) => ({
        logId: String(d.logId),
        actorUid: String(d.actorUid),
        appId: d.appId ? String(d.appId) : null,
        eventType: String(d.eventType),
        outcome: d.outcome as 'success' | 'failure' | 'blocked',
        ipAddress: String(d.ipAddress || ''),
        userAgent: String(d.userAgent || ''),
        details: (d.details || {}) as Record<string, unknown>,
        createdAt: new Date(d.createdAt).toISOString(),
      }));
    }
    return this.auditLogs.filter((l) => l.actorUid === actorUid).slice(0, limit);
  }

  // ---- Usage Metrics ----
  async addUsageMetric(metric: ApiUsageMetricRecord): Promise<void> {
    if (this.useMongo) {
      await ApiUsageMetricModel.create(metric);
      return;
    }
    this.usageMetrics.unshift(metric);
    if (this.usageMetrics.length > 2000) {
      this.usageMetrics.length = 2000;
    }
  }

  async listUsageMetrics(ownerUid?: string, limit = 200): Promise<ApiUsageMetricRecord[]> {
    if (this.useMongo) {
      const query = ownerUid ? { $or: [{ ownerUid }, { ownerUid: null }] } : {};
      const docs = await ApiUsageMetricModel.find(query).sort({ createdAt: -1 }).limit(limit).lean();
      return docs.map((d) => ({
        metricId: String(d.metricId),
        appId: String(d.appId),
        ownerUid: d.ownerUid ? String(d.ownerUid) : null,
        endpoint: String(d.endpoint),
        method: String(d.method),
        statusCode: Number(d.statusCode),
        latencyMs: Number(d.latencyMs),
        createdAt: new Date(d.createdAt).toISOString(),
      }));
    }
    return this.usageMetrics
      .filter((m) => !ownerUid || m.ownerUid === ownerUid || m.ownerUid === null)
      .slice(0, limit);
  }

  // ---- Products ----
  async saveProduct(product: ProductRecord): Promise<ProductRecord> {
    if (this.useMongo) {
      const doc = await ProductModel.findOneAndUpdate(
        { productId: product.productId },
        { $set: product },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizeProduct(doc);
    }
    this.products.set(product.productId, product);
    this.saveLocalSnapshot();
    return product;
  }

  async findProductById(productId: string): Promise<ProductRecord | null> {
    if (this.useMongo) {
      const doc = await ProductModel.findOne({ productId }).lean();
      return doc ? this.normalizeProduct(doc) : null;
    }
    return this.products.get(productId) || null;
  }

  async listProductsByAppIds(appIds: string[]): Promise<ProductRecord[]> {
    if (appIds.length === 0) return [];
    if (this.useMongo) {
      const docs = await ProductModel.find({ appId: { $in: appIds } }).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeProduct(d));
    }
    const idSet = new Set(appIds);
    return Array.from(this.products.values())
      .filter((p) => idSet.has(p.appId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listProductsByOwner(ownerUid: string, appId?: string): Promise<ProductRecord[]> {
    if (this.useMongo) {
      const query: Record<string, unknown> = { ownerUid };
      if (appId) query.appId = appId;
      const docs = await ProductModel.find(query).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeProduct(d));
    }
    return Array.from(this.products.values())
      .filter((p) => p.ownerUid === ownerUid && (!appId || p.appId === appId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listPublishedProducts(clientId?: string): Promise<ProductRecord[]> {
    if (this.useMongo) {
      const query: Record<string, unknown> = { status: 'published' };
      if (clientId) query.clientId = clientId;
      const docs = await ProductModel.find(query).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeProduct(d));
    }
    return Array.from(this.products.values())
      .filter((p) => p.status === 'published' && (!clientId || p.clientId === clientId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async deleteProduct(productId: string): Promise<boolean> {
    if (this.useMongo) {
      const res = await ProductModel.deleteOne({ productId });
      return res.deletedCount > 0;
    }
    const existing = this.products.get(productId);
    if (!existing) return false;
    this.products.delete(productId);
    this.saveLocalSnapshot();
    return true;
  }

  // ---- Published Sites & Subdomains ----
  async savePublishedSite(site: PublishedSiteRecord): Promise<PublishedSiteRecord> {
    if (this.useMongo) {
      const doc = await PublishedSiteModel.findOneAndUpdate(
        { siteId: site.siteId },
        { $set: site },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizePublishedSite(doc);
    }
    this.publishedSites.set(site.siteId, site);
    this.saveLocalSnapshot();
    return site;
  }

  async findPublishedSiteBySlug(slug: string): Promise<PublishedSiteRecord | null> {
    const cleanSlug = slug.trim().toLowerCase();
    if (this.useMongo) {
      const doc = await PublishedSiteModel.findOne({ slug: cleanSlug }).lean();
      return doc ? this.normalizePublishedSite(doc) : null;
    }
    for (const site of this.publishedSites.values()) {
      if (site.slug.toLowerCase() === cleanSlug) return site;
    }
    return null;
  }

  async findPublishedSiteById(siteId: string): Promise<PublishedSiteRecord | null> {
    if (this.useMongo) {
      const doc = await PublishedSiteModel.findOne({ siteId }).lean();
      return doc ? this.normalizePublishedSite(doc) : null;
    }
    return this.publishedSites.get(siteId) || null;
  }

  async listPublishedSitesByOwner(ownerUid: string): Promise<PublishedSiteRecord[]> {
    if (this.useMongo) {
      const docs = await PublishedSiteModel.find({ ownerUid }).sort({ updatedAt: -1 }).lean();
      return docs.map((d) => this.normalizePublishedSite(d));
    }
    return Array.from(this.publishedSites.values())
      .filter((s) => s.ownerUid === ownerUid)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async incrementPublishedSiteViews(siteId: string): Promise<void> {
    if (this.useMongo) {
      await PublishedSiteModel.updateOne({ siteId }, { $inc: { viewsCount: 1 } });
      return;
    }
    const existing = this.publishedSites.get(siteId);
    if (existing) {
      existing.viewsCount += 1;
      this.publishedSites.set(siteId, existing);
      this.saveLocalSnapshot();
    }
  }

  async deletePublishedSite(siteId: string, ownerUid: string): Promise<boolean> {
    if (this.useMongo) {
      const res = await PublishedSiteModel.deleteOne({ siteId, ownerUid });
      return res.deletedCount > 0;
    }
    const existing = this.publishedSites.get(siteId);
    if (!existing || existing.ownerUid !== ownerUid) return false;
    this.publishedSites.delete(siteId);
    this.saveLocalSnapshot();
    return true;
  }

  // ---- OpenStreetMap Locations ----
  async saveMapLocation(loc: MapLocationRecord): Promise<MapLocationRecord> {
    if (this.useMongo) {
      const doc = await MapLocationModel.findOneAndUpdate(
        { locationId: loc.locationId },
        { $set: loc },
        { upsert: true, new: true, lean: true }
      );
      return this.normalizeMapLocation(doc);
    }
    this.mapLocations.set(loc.locationId, loc);
    this.saveLocalSnapshot();
    return loc;
  }

  async findMapLocationById(locationId: string): Promise<MapLocationRecord | null> {
    if (this.useMongo) {
      const doc = await MapLocationModel.findOne({ locationId }).lean();
      return doc ? this.normalizeMapLocation(doc) : null;
    }
    return this.mapLocations.get(locationId) || null;
  }

  async findMapLocationByExternalId(
    appId: string,
    externalId: string
  ): Promise<MapLocationRecord | null> {
    const cleanExt = externalId.trim();
    if (!cleanExt) return null;
    if (this.useMongo) {
      const doc = await MapLocationModel.findOne({ appId, externalId: cleanExt }).lean();
      return doc ? this.normalizeMapLocation(doc) : null;
    }
    for (const loc of this.mapLocations.values()) {
      if (loc.appId === appId && loc.externalId === cleanExt) return loc;
    }
    return null;
  }

  async listMapLocationsByAppIds(appIds: string[]): Promise<MapLocationRecord[]> {
    if (appIds.length === 0) return [];
    if (this.useMongo) {
      const docs = await MapLocationModel.find({ appId: { $in: appIds } })
        .sort({ createdAt: -1 })
        .lean();
      return docs.map((d) => this.normalizeMapLocation(d));
    }
    const idSet = new Set(appIds);
    return Array.from(this.mapLocations.values())
      .filter((l) => idSet.has(l.appId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listMapLocationsByOwner(ownerUid: string, appId?: string): Promise<MapLocationRecord[]> {
    if (this.useMongo) {
      const query: Record<string, unknown> = { ownerUid };
      if (appId) query.appId = appId;
      const docs = await MapLocationModel.find(query).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeMapLocation(d));
    }
    return Array.from(this.mapLocations.values())
      .filter((l) => l.ownerUid === ownerUid && (!appId || l.appId === appId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listPublishedMapLocations(clientId?: string): Promise<MapLocationRecord[]> {
    if (this.useMongo) {
      const query: Record<string, unknown> = { status: 'published' };
      if (clientId) query.clientId = clientId;
      const docs = await MapLocationModel.find(query).sort({ createdAt: -1 }).lean();
      return docs.map((d) => this.normalizeMapLocation(d));
    }
    return Array.from(this.mapLocations.values())
      .filter((l) => l.status === 'published' && (!clientId || l.clientId === clientId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async deleteMapLocation(locationId: string): Promise<boolean> {
    if (this.useMongo) {
      const res = await MapLocationModel.deleteOne({ locationId });
      return res.deletedCount > 0;
    }
    const existing = this.mapLocations.get(locationId);
    if (!existing) return false;
    this.mapLocations.delete(locationId);
    this.saveLocalSnapshot();
    return true;
  }

  // ---- Normalizers ----
  private normalizeUser(doc: any): UserProfileRecord {
    return {
      uid: String(doc.uid),
      email: String(doc.email),
      displayName: String(doc.displayName),
      photoURL: String(doc.photoURL || ''),
      role: (doc.role || 'user') as 'user' | 'developer' | 'admin',
      emailVerified: Boolean(doc.emailVerified),
      preferences: {
        theme: (doc.preferences?.theme || 'light') as 'light' | 'system',
        securityAlerts: doc.preferences?.securityAlerts ?? true,
        mfaEnforced: doc.preferences?.mfaEnforced ?? false,
      },
      failedLoginAttempts: Number(doc.failedLoginAttempts || 0),
      lockedUntil: doc.lockedUntil ? new Date(doc.lockedUntil).toISOString() : null,
      lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private normalizeApplication(doc: any): ApplicationRecord {
    return {
      appId: String(doc.appId),
      ownerUid: String(doc.ownerUid),
      name: String(doc.name),
      description: String(doc.description || ''),
      websiteUrl: String(doc.websiteUrl || ''),
      managerPortalUrl: String(doc.managerPortalUrl || ''),
      allowedManagerEmails: Array.isArray(doc.allowedManagerEmails)
        ? doc.allowedManagerEmails.map((e: unknown) => String(e).trim().toLowerCase()).filter(Boolean)
        : [],
      clientId: String(doc.clientId),
      clientSecretHash: String(doc.clientSecretHash),
      clientSecretPrefix: String(doc.clientSecretPrefix),
      redirectUris: Array.isArray(doc.redirectUris) ? doc.redirectUris.map(String) : [],
      allowAnyRedirectUri: Boolean(doc.allowAnyRedirectUri),
      corsOrigins: Array.isArray(doc.corsOrigins) ? doc.corsOrigins.map(String) : [],
      scopes: Array.isArray(doc.scopes) ? doc.scopes.map(String) : ['openid', 'profile', 'email'],
      authProviders: {
        emailPassword: doc.authProviders?.emailPassword ?? true,
        google: doc.authProviders?.google ?? true,
      },
      tokenTtlSeconds: Number(doc.tokenTtlSeconds || 3600),
      status: (doc.status || 'active') as 'active' | 'revoked',
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private normalizeApiKey(doc: any): ApiKeyRecord {
    return {
      keyId: String(doc.keyId),
      appId: String(doc.appId),
      ownerUid: String(doc.ownerUid),
      name: String(doc.name),
      prefix: String(doc.prefix),
      keyHash: String(doc.keyHash),
      scopes: Array.isArray(doc.scopes) ? doc.scopes.map(String) : [],
      status: (doc.status || 'active') as 'active' | 'revoked',
      lastUsedAt: doc.lastUsedAt ? new Date(doc.lastUsedAt).toISOString() : null,
      expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    };
  }

  private normalizeSession(doc: any): SessionRecord {
    return {
      sessionId: String(doc.sessionId),
      uid: String(doc.uid),
      clientId: String(doc.clientId || 'central-portal'),
      userAgent: String(doc.userAgent || 'Unknown'),
      ipAddress: String(doc.ipAddress || '127.0.0.1'),
      active: Boolean(doc.active),
      lastSeenAt: doc.lastSeenAt ? new Date(doc.lastSeenAt).toISOString() : new Date().toISOString(),
      expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : new Date().toISOString(),
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    };
  }

  private normalizeProduct(doc: any): ProductRecord {
    return {
      productId: String(doc.productId),
      appId: String(doc.appId),
      clientId: String(doc.clientId),
      ownerUid: String(doc.ownerUid),
      title: String(doc.title),
      subtitle: String(doc.subtitle || ''),
      description: String(doc.description || ''),
      category: String(doc.category || 'General'),
      sku: String(doc.sku || ''),
      price: Number(doc.price || 0),
      currency: String(doc.currency || 'INR'),
      inStock: Boolean(doc.inStock ?? true),
      specs: Array.isArray(doc.specs)
        ? doc.specs.map((s: any) => ({
            label: String(s.label || ''),
            value: String(s.value || ''),
          }))
        : [],
      images: Array.isArray(doc.images)
        ? doc.images.map((img: any) => ({
            imageId: String(img.imageId || ''),
            url: String(img.url || ''),
            thumbUrl: String(img.thumbUrl || ''),
            caption: String(img.caption || ''),
            provider: (img.provider === 'external' ? 'external' : 'imgbb') as 'imgbb' | 'external',
          }))
        : [],
      status: (doc.status === 'draft' ? 'draft' : 'published') as 'published' | 'draft',
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private normalizePublishedSite(doc: any): PublishedSiteRecord {
    return {
      siteId: String(doc.siteId),
      slug: String(doc.slug).toLowerCase(),
      ownerUid: String(doc.ownerUid),
      appId: String(doc.appId || ''),
      clientId: String(doc.clientId || ''),
      title: String(doc.title || ''),
      siteType: (['public-store', 'seller-admin', 'oauth-login', 'custom'].includes(doc.siteType)
        ? doc.siteType
        : 'custom') as PublishedSiteRecord['siteType'],
      htmlContent: String(doc.htmlContent || ''),
      supabaseObjectPath: String(doc.supabaseObjectPath || ''),
      supabasePublicUrl: String(doc.supabasePublicUrl || ''),
      viewsCount: Number(doc.viewsCount || 0),
      status: (doc.status === 'disabled' ? 'disabled' : 'live') as 'live' | 'disabled',
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private normalizeMapLocation(doc: any): MapLocationRecord {
    const validSources = ['localStorage_migrated', 'direct_api', 'console', 'external_sync'];
    return {
      locationId: String(doc.locationId),
      appId: String(doc.appId),
      clientId: String(doc.clientId),
      ownerUid: String(doc.ownerUid),
      externalId: String(doc.externalId || ''),
      title: String(doc.title || 'Pinned Location'),
      category: String(doc.category || 'General'),
      latitude: Number(doc.latitude),
      longitude: Number(doc.longitude),
      address: String(doc.address || ''),
      description: String(doc.description || ''),
      imageUrl: String(doc.imageUrl || ''),
      source: (validSources.includes(doc.source)
        ? doc.source
        : 'direct_api') as MapLocationRecord['source'],
      localStorageKey: String(doc.localStorageKey || ''),
      tags: Array.isArray(doc.tags) ? doc.tags.map(String).filter(Boolean) : [],
      payload:
        doc.payload && typeof doc.payload === 'object' && !Array.isArray(doc.payload)
          ? (doc.payload as Record<string, unknown>)
          : {},
      status: (doc.status === 'draft' ? 'draft' : 'published') as 'published' | 'draft',
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }
}

export const dataStore = new PlatformDataStore();
