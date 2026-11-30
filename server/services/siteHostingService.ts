import crypto from 'node:crypto';
import { env } from '../config/env.ts';
import {
  dataStore,
  type ApplicationRecord,
  type PublishedSiteRecord,
  type UserProfileRecord,
} from '../repositories/dataStore.ts';
import { recordAuditEvent } from './auditAndAnalyticsService.ts';
import { canUserManageAppProducts } from './productService.ts';

const RESERVED_SLUGS = new Set([
  'www',
  'api',
  'oauth',
  'sites',
  's',
  'admin',
  'app',
  'auth',
  'mail',
  'cdn',
  'static',
  'assets',
  'health',
  'docs',
  'localhost',
]);

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;
const SUPABASE_BUCKET = 'published-sites';

export function normalizeSiteSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned;
}

export function validateSiteSlug(raw: string): string {
  const slug = normalizeSiteSlug(raw);
  if (!SLUG_REGEX.test(slug)) {
    throw Object.assign(
      new Error(
        'Subdomain slug must be 3–48 characters using lowercase letters, numbers, and hyphens only.'
      ),
      { statusCode: 400 }
    );
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw Object.assign(new Error(`Subdomain "${slug}" is reserved. Choose another name.`), {
      statusCode: 400,
    });
  }
  return slug;
}

export function buildPublishedSiteUrls(
  slug: string,
  requestBaseUrl: string,
  supabasePublicUrl = ''
) {
  const cleanBase = requestBaseUrl.replace(/\/+$/, '');
  let hostName = 'localhost:3000';
  let proto = 'https';
  try {
    const parsed = new URL(cleanBase);
    hostName = parsed.host;
    proto = parsed.protocol.replace(':', '');
  } catch {
    // Fallback cleanly
  }

  const rootDomain = env.customBaseDomain || hostName;
  const subdomainUrl = `${proto}://${slug}.${rootDomain}`;
  const renderInstantUrl = `https://sasapp-multiple-backend.onrender.com/sites/${slug}`;
  const instantUrl = `${cleanBase}/sites/${slug}`;

  return {
    instantUrl,
    renderInstantUrl,
    subdomainUrl,
    supabaseUrl: supabasePublicUrl || '',
    customDomainConfigured: Boolean(env.customBaseDomain),
  };
}

interface SupabaseUploadOutcome {
  synced: boolean;
  objectPath: string;
  publicUrl: string;
  note: string;
}

async function trySyncToSupabaseStorage(
  slug: string,
  htmlContent: string
): Promise<SupabaseUploadOutcome> {
  if (!env.supabaseUrl || !env.supabasePublishableKey) {
    return {
      synced: false,
      objectPath: '',
      publicUrl: '',
      note: 'Supabase credentials not configured.',
    };
  }

  const authToken = env.supabaseServiceRoleKey || env.supabasePublishableKey;
  const objectRelPath = `${SUPABASE_BUCKET}/${encodeURIComponent(slug)}.html`;
  const uploadUrl = new URL(`/storage/v1/object/${objectRelPath}`, env.supabaseUrl);

  const attemptUpload = async () =>
    fetch(uploadUrl.toString(), {
      method: 'POST',
      headers: {
        apikey: env.supabasePublishableKey,
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'text/html; charset=utf-8',
        'x-upsert': 'true',
      },
      body: htmlContent,
    });

  try {
    let res = await attemptUpload();

    // Auto-create public bucket once if server has SUPABASE_SERVICE_ROLE_KEY and bucket does not exist
    if (!res.ok && res.status === 404 && env.supabaseServiceRoleKey) {
      const bucketUrl = new URL('/storage/v1/bucket', env.supabaseUrl);
      await fetch(bucketUrl.toString(), {
        method: 'POST',
        headers: {
          apikey: env.supabasePublishableKey,
          Authorization: `Bearer ${env.supabaseServiceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: SUPABASE_BUCKET,
          name: SUPABASE_BUCKET,
          public: true,
        }),
      });
      res = await attemptUpload();
    }

    if (res.ok) {
      const publicUrl = `${env.supabaseUrl}/storage/v1/object/public/${SUPABASE_BUCKET}/${encodeURIComponent(
        slug
      )}.html`;
      return {
        synced: true,
        objectPath: `${SUPABASE_BUCKET}/${slug}.html`,
        publicUrl,
        note: 'Synced to Supabase Storage.',
      };
    }

    return {
      synced: false,
      objectPath: '',
      publicUrl: '',
      note: env.supabaseServiceRoleKey
        ? `Supabase Storage returned HTTP ${res.status}; site served live via VanguardAuth hosting.`
        : 'Hosted live via VanguardAuth routing (add SUPABASE_SERVICE_ROLE_KEY on server to also mirror files into Supabase Storage).',
    };
  } catch {
    return {
      synced: false,
      objectPath: '',
      publicUrl: '',
      note: 'Hosted live via VanguardAuth routing (Supabase network sync skipped).',
    };
  }
}

async function autoBindPublishedUrlsToApp(
  app: ApplicationRecord,
  siteType: PublishedSiteRecord['siteType'],
  urlsToRegister: string[]
) {
  const validUrls = urlsToRegister.filter((u) => {
    try {
      const parsed = new URL(u);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  });

  const nextRedirects = Array.from(new Set([...app.redirectUris, ...validUrls]));
  const nextCors = Array.from(
    new Set([
      ...app.corsOrigins,
      ...validUrls.map((u) => {
        try {
          return new URL(u).origin;
        } catch {
          return '';
        }
      }).filter(Boolean),
    ])
  );

  const primaryInstantUrl = validUrls[0] || '';
  const updated: ApplicationRecord = {
    ...app,
    redirectUris: nextRedirects,
    corsOrigins: nextCors,
    websiteUrl:
      siteType === 'public-store' && primaryInstantUrl
        ? primaryInstantUrl
        : app.websiteUrl,
    managerPortalUrl:
      siteType === 'seller-admin' && primaryInstantUrl
        ? primaryInstantUrl
        : app.managerPortalUrl || '',
    updatedAt: new Date().toISOString(),
  };

  await dataStore.saveApplication(updated);
}

export async function publishSiteHtml(input: {
  actor: UserProfileRecord;
  slug: string;
  title?: string;
  htmlContent: string;
  siteType?: PublishedSiteRecord['siteType'];
  appId?: string;
  clientId?: string;
  requestBaseUrl: string;
}) {
  const slug = validateSiteSlug(input.slug);
  const htmlContent = input.htmlContent.trim();
  if (!htmlContent || htmlContent.length < 15) {
    throw Object.assign(new Error('HTML content cannot be empty.'), { statusCode: 400 });
  }
  if (Buffer.byteLength(htmlContent, 'utf8') > 1_000_000) {
    throw Object.assign(new Error('HTML file size must not exceed 1 MB.'), { statusCode: 400 });
  }

  let linkedApp: ApplicationRecord | null = null;
  if (input.appId || input.clientId) {
    linkedApp = input.appId
      ? await dataStore.findApplicationById(input.appId)
      : await dataStore.findApplicationByClientId(input.clientId!);
    if (!linkedApp) {
      throw Object.assign(new Error('Linked application not found.'), { statusCode: 404 });
    }
    if (!canUserManageAppProducts(linkedApp, input.actor)) {
      throw Object.assign(
        new Error('You are not authorized to publish sites linked to this application.'),
        { statusCode: 403 }
      );
    }
  } else if (input.actor.role !== 'developer' && input.actor.role !== 'admin') {
    throw Object.assign(new Error('Developer role required to publish standalone custom sites.'), {
      statusCode: 403,
    });
  }

  const existingBySlug = await dataStore.findPublishedSiteBySlug(slug);
  if (existingBySlug && existingBySlug.ownerUid !== input.actor.uid && input.actor.role !== 'admin') {
    throw Object.assign(
      new Error(`Subdomain "${slug}" is already claimed by another user. Choose another name.`),
      { statusCode: 409 }
    );
  }

  const supabaseOutcome = await trySyncToSupabaseStorage(slug, htmlContent);
  const siteType = input.siteType || 'custom';
  const now = new Date().toISOString();

  const record: PublishedSiteRecord = {
    siteId: existingBySlug?.siteId || `site_${crypto.randomBytes(6).toString('hex')}`,
    slug,
    ownerUid: existingBySlug?.ownerUid || input.actor.uid,
    appId: linkedApp?.appId || existingBySlug?.appId || '',
    clientId: linkedApp?.clientId || existingBySlug?.clientId || '',
    title: (input.title || '').trim() || existingBySlug?.title || `${slug} Site`,
    siteType,
    htmlContent,
    supabaseObjectPath: supabaseOutcome.objectPath || existingBySlug?.supabaseObjectPath || '',
    supabasePublicUrl: supabaseOutcome.publicUrl || existingBySlug?.supabasePublicUrl || '',
    viewsCount: existingBySlug?.viewsCount || 0,
    status: 'live',
    createdAt: existingBySlug?.createdAt || now,
    updatedAt: now,
  };

  const saved = await dataStore.savePublishedSite(record);
  const urls = buildPublishedSiteUrls(slug, input.requestBaseUrl, saved.supabasePublicUrl);

  if (linkedApp && linkedApp.appId !== 'app_sandbox_001') {
    await autoBindPublishedUrlsToApp(linkedApp, siteType, [
      urls.instantUrl,
      urls.renderInstantUrl,
      urls.subdomainUrl,
    ]);
  }

  await recordAuditEvent({
    actorUid: input.actor.uid,
    appId: saved.appId || null,
    eventType: 'site.published',
    outcome: 'success',
    details: { slug: saved.slug, siteId: saved.siteId, siteType: saved.siteType },
  });

  return {
    site: sanitizeSiteSummary(saved, input.requestBaseUrl),
    supabaseSync: supabaseOutcome,
  };
}

export function sanitizeSiteSummary(site: PublishedSiteRecord, requestBaseUrl: string) {
  return {
    siteId: site.siteId,
    slug: site.slug,
    appId: site.appId,
    clientId: site.clientId,
    title: site.title,
    siteType: site.siteType,
    htmlBytes: Buffer.byteLength(site.htmlContent, 'utf8'),
    viewsCount: site.viewsCount,
    status: site.status,
    urls: buildPublishedSiteUrls(site.slug, requestBaseUrl, site.supabasePublicUrl),
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
  };
}

export function extractSubdomainSlugFromHost(hostHeader: string): string | null {
  const cleanHost = hostHeader.split(':')[0].trim().toLowerCase();
  if (!cleanHost) return null;

  // Custom root domain configured via CUSTOM_BASE_DOMAIN (e.g. rahul-shop.myplatform.com)
  if (env.customBaseDomain && cleanHost.endsWith(`.${env.customBaseDomain}`)) {
    const sub = cleanHost.slice(0, -(env.customBaseDomain.length + 1));
    if (sub && !sub.includes('.') && !RESERVED_SLUGS.has(sub)) {
      return sub;
    }
    return null;
  }

  // Local development subdomain testing (e.g. rahul-shop.localhost:3000)
  if (cleanHost.endsWith('.localhost')) {
    const sub = cleanHost.slice(0, -'.localhost'.length);
    if (sub && !sub.includes('.') && !RESERVED_SLUGS.has(sub)) {
      return sub;
    }
    return null;
  }

  // Ignore known root platform hosts (Cloud Run preview & Render default host)
  if (
    cleanHost === 'localhost' ||
    cleanHost === '127.0.0.1' ||
    cleanHost.endsWith('.run.app') && cleanHost.split('.').length <= 3 ||
    cleanHost === 'sasapp-multiple-backend.onrender.com'
  ) {
    return null;
  }

  if (cleanHost.endsWith('.sasapp-multiple-backend.onrender.com')) {
    const sub = cleanHost.slice(0, -'.sasapp-multiple-backend.onrender.com'.length);
    if (sub && !sub.includes('.') && !RESERVED_SLUGS.has(sub)) {
      return sub;
    }
  }

  return null;
}
