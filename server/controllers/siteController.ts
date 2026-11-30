import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import {
  extractSubdomainSlugFromHost,
  normalizeSiteSlug,
  publishSiteHtml,
  sanitizeSiteSummary,
  validateSiteSlug,
} from '../services/siteHostingService.ts';

function resolveRequestBaseUrl(req: Request): string {
  const proto = ((req.headers['x-forwarded-proto'] as string) || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const host = ((req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export async function listPublishedSites(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  const requestBaseUrl = resolveRequestBaseUrl(req);
  const sites = await dataStore.listPublishedSitesByOwner(req.authUser.uid);

  res.json({
    sites: sites.map((s) => sanitizeSiteSummary(s, requestBaseUrl)),
    hosting: {
      supabaseUrl: env.supabaseUrl,
      supabaseProjectId: env.supabaseProjectId,
      supabasePublishableKeyPrefix: env.supabasePublishableKey.slice(0, 22) + '...',
      supabaseStorageSyncConfigured: Boolean(env.supabaseServiceRoleKey),
      customBaseDomain: env.customBaseDomain || null,
      baseUrl: requestBaseUrl,
      renderBaseUrl: 'https://sasapp-multiple-backend.onrender.com',
    },
  });
}

export async function checkSlugAvailability(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  const rawSlug = typeof req.query.slug === 'string' ? req.query.slug : '';
  const cleaned = normalizeSiteSlug(rawSlug);
  try {
    const valid = validateSiteSlug(cleaned);
    const existing = await dataStore.findPublishedSiteBySlug(valid);
    const available = !existing || existing.ownerUid === req.authUser.uid;
    res.json({
      slug: valid,
      available,
      ownedByCaller: Boolean(existing && existing.ownerUid === req.authUser.uid),
    });
  } catch (err: any) {
    res.status(400).json({
      slug: cleaned,
      available: false,
      error: err?.message || 'Invalid subdomain name.',
    });
  }
}

export async function publishSiteHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const requestBaseUrl = resolveRequestBaseUrl(req);
    const result = await publishSiteHtml({
      actor: req.authUser,
      slug: req.body.slug,
      title: req.body.title,
      htmlContent: req.body.htmlContent,
      siteType: req.body.siteType,
      appId: req.body.appId,
      clientId: req.body.clientId,
      requestBaseUrl,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to publish HTML site.',
      code: 'site_publish_failed',
    });
  }
}

export async function deletePublishedSiteHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  const siteId = String(req.params.id || '');
  const deleted = await dataStore.deletePublishedSite(siteId, req.authUser.uid);
  if (!deleted) {
    res.status(404).json({ error: 'Published site not found or access denied.', code: 'not_found' });
    return;
  }

  res.json({ ok: true });
}

export async function servePublishedSiteBySlug(req: Request, res: Response): Promise<void> {
  const slug = normalizeSiteSlug(String(req.params.slug || ''));
  const site = await dataStore.findPublishedSiteBySlug(slug);
  if (!site || site.status !== 'live') {
    res
      .status(404)
      .type('text/html; charset=utf-8')
      .send(
        '<!doctype html><html><body style="font-family:system-ui;padding:48px;text-align:center;color:#334155"><h2>Site Not Found</h2><p>No live HTML site is published at this URL.</p></body></html>'
      );
    return;
  }

  void dataStore.incrementPublishedSiteViews(site.siteId);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.send(site.htmlContent);
}

export async function subdomainSiteMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (
    req.method !== 'GET' ||
    req.path.startsWith('/api/') ||
    req.path.startsWith('/oauth/') ||
    req.path.startsWith('/.well-known/') ||
    req.path.startsWith('/__/')
  ) {
    next();
    return;
  }

  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || '';
  const slug = extractSubdomainSlugFromHost(host.split(',')[0].trim());
  if (!slug) {
    next();
    return;
  }

  const site = await dataStore.findPublishedSiteBySlug(slug);
  if (!site || site.status !== 'live') {
    next();
    return;
  }

  void dataStore.incrementPublishedSiteViews(site.siteId);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.send(site.htmlContent);
}
