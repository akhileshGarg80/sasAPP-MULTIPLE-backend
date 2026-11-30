import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';
import {
  buildPublicMapGeoJson,
  createOrUpsertMapLocation,
  deleteMapLocationRecord,
  getPublicMapLocationById,
  listPublicMapLocations,
  resolveAuthorizedMapApp,
  sanitizeMapLocationForDeveloper,
  syncMapLocationsWithLocalStorageCondition,
  updateMapLocation,
} from '../services/mapLocationService.ts';

function parseOptionalNum(val: unknown): number | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

export async function listMapLocationsHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const appId = typeof req.query.appId === 'string' ? req.query.appId.trim() : undefined;
    const clientId = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : undefined;
    const sourceFilter = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    let locations;
    if (appId || clientId || req.apiKeyAppId) {
      const app = await resolveAuthorizedMapApp({
        actor: req.authUser,
        appId,
        clientId,
        oidcClientId: req.oidcClientId,
        apiKeyAppId: req.apiKeyAppId,
      });
      locations = await dataStore.listMapLocationsByAppIds([app.appId]);
    } else {
      const managedApps = await dataStore.listApplicationsManagedByUser(
        req.authUser.uid,
        req.authUser.email
      );
      const byApp = await dataStore.listMapLocationsByAppIds(managedApps.map((a) => a.appId));
      const byOwner = await dataStore.listMapLocationsByOwner(req.authUser.uid);
      const deduped = new Map(byApp.map((l) => [l.locationId, l]));
      byOwner.forEach((l) => deduped.set(l.locationId, l));
      locations = Array.from(deduped.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    if (sourceFilter && sourceFilter !== 'all') {
      locations = locations.filter((l) => l.source === sourceFilter);
    }
    if (categoryFilter && categoryFilter !== 'all') {
      const cat = categoryFilter.toLowerCase();
      locations = locations.filter((l) => l.category.toLowerCase() === cat);
    }

    const sanitized = locations.map(sanitizeMapLocationForDeveloper);
    res.json({
      locations: sanitized,
      total: sanitized.length,
      stats: {
        migratedFromLocalStorage: sanitized.filter((l) => l.source === 'localStorage_migrated').length,
        directApi: sanitized.filter((l) => l.source === 'direct_api').length,
        published: sanitized.filter((l) => l.status === 'published').length,
      },
    });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Unable to list OpenStreetMap locations.',
      code: 'map_list_failed',
    });
  }
}

export async function createMapLocationHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const result = await createOrUpsertMapLocation({
      actor: req.authUser,
      appId: typeof req.body.appId === 'string' ? req.body.appId : undefined,
      clientId: typeof req.body.clientId === 'string' ? req.body.clientId : undefined,
      oidcClientId: req.oidcClientId,
      apiKeyAppId: req.apiKeyAppId,
      body: req.body,
    });

    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: result.location.appId,
      eventType: result.created ? 'map.location_created' : 'map.location_upserted',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: {
        locationId: result.location.locationId,
        source: result.location.source,
        lat: result.location.latitude,
        lng: result.location.longitude,
      },
    });

    res.status(result.created ? 201 : 200).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to save OpenStreetMap location.',
      code: 'map_create_failed',
    });
  }
}

export async function syncMapLocationsHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const result = await syncMapLocationsWithLocalStorageCondition({
      actor: req.authUser,
      appId: typeof req.body.appId === 'string' ? req.body.appId : undefined,
      clientId: typeof req.body.clientId === 'string' ? req.body.clientId : undefined,
      oidcClientId: req.oidcClientId,
      apiKeyAppId: req.apiKeyAppId,
      localStorageFound: Boolean(req.body.localStorageFound),
      localStorageKey:
        typeof req.body.localStorageKey === 'string' ? req.body.localStorageKey : undefined,
      items: Array.isArray(req.body.items) ? req.body.items : [],
    });

    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: result.appId,
      eventType: 'map.localstorage_sync',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: {
        mode: result.mode,
        migratedCount: result.migratedCount,
        updatedCount: result.updatedCount,
      },
    });

    res.status(200).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to synchronize OpenStreetMap data.',
      code: 'map_sync_failed',
    });
  }
}

export async function updateMapLocationHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const location = await updateMapLocation(
      String(req.params.id),
      req.authUser,
      req.body,
      req.apiKeyAppId
    );
    res.json({ location });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to update location.',
      code: 'map_update_failed',
    });
  }
}

export async function deleteMapLocationHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const deleted = await deleteMapLocationRecord(
      String(req.params.id),
      req.authUser,
      req.apiKeyAppId
    );
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: deleted.appId,
      eventType: 'map.location_deleted',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { locationId: deleted.locationId },
    });
    res.json({ ok: true, location: deleted });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to delete location.',
      code: 'map_delete_failed',
    });
  }
}

export async function listPublicMapLocationsHandler(req: Request, res: Response): Promise<void> {
  try {
    const result = await listPublicMapLocations({
      clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      north: parseOptionalNum(req.query.north),
      south: parseOptionalNum(req.query.south),
      east: parseOptionalNum(req.query.east),
      west: parseOptionalNum(req.query.west),
    });
    res.json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Unable to load public OpenStreetMap locations.',
      code: 'public_map_error',
    });
  }
}

export async function getPublicMapGeoJsonHandler(req: Request, res: Response): Promise<void> {
  try {
    const geojson = await buildPublicMapGeoJson({
      clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      north: parseOptionalNum(req.query.north),
      south: parseOptionalNum(req.query.south),
      east: parseOptionalNum(req.query.east),
      west: parseOptionalNum(req.query.west),
    });
    res.json(geojson);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Unable to build GeoJSON feed.',
      code: 'public_geojson_error',
    });
  }
}

export async function getPublicMapLocationByIdHandler(req: Request, res: Response): Promise<void> {
  try {
    const location = await getPublicMapLocationById(String(req.params.id));
    res.json({ location });
  } catch (err: any) {
    res.status(err?.statusCode || 404).json({
      error: err?.message || 'Location not found.',
      code: 'map_location_not_found',
    });
  }
}

const osmTileCache = new Map<string, { buf: Buffer; expiresAt: number }>();
const OSM_TILE_CACHE_MAX = 400;
const OSM_TILE_TTL_MS = 24 * 60 * 60 * 1000;

export async function proxyOsmTileHandler(req: Request, res: Response): Promise<void> {
  const z = Number(req.params.z);
  const x = Number(req.params.x);
  const rawY = String(req.params.y || '').replace(/\.png$/i, '');
  const y = Number(rawY);

  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 0 ||
    z > 19
  ) {
    res.status(400).json({ error: 'Invalid OpenStreetMap tile zoom or coordinates.' });
    return;
  }

  const maxIndex = 1 << z;
  if (x < 0 || x >= maxIndex || y < 0 || y >= maxIndex) {
    res.status(400).json({ error: 'OpenStreetMap tile index out of bounds for zoom level.' });
    return;
  }

  const cacheKey = `${z}/${x}/${y}`;
  const cached = osmTileCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(cached.buf);
    return;
  }

  const upstreams = [
    `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    `https://tile.openstreetmap.de/${z}/${x}/${y}.png`,
  ];

  for (const upstreamUrl of upstreams) {
    try {
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'User-Agent': 'VanguardAuth-OpenStreetMap-Platform/1.0 (+https://sasapp-multiple-backend.onrender.com)',
          Accept: 'image/png,image/*;q=0.8',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) continue;

      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.includes('image/')) continue;

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length === 0) continue;

      if (osmTileCache.size >= OSM_TILE_CACHE_MAX) {
        const oldestKey = osmTileCache.keys().next().value;
        if (oldestKey) osmTileCache.delete(oldestKey);
      }
      osmTileCache.set(cacheKey, { buf, expiresAt: Date.now() + OSM_TILE_TTL_MS });

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.send(buf);
      return;
    } catch {
      // Try next free OpenStreetMap mirror
    }
  }

  res.status(502).json({ error: 'Unable to fetch OpenStreetMap tile.' });
}

