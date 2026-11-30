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
