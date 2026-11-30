import crypto from 'node:crypto';
import {
  dataStore,
  type ApplicationRecord,
  type MapLocationRecord,
} from '../repositories/dataStore.ts';
import { isValidHttpUrl } from './applicationService.ts';
import { canUserManageAppProducts, type ProductActor } from './productService.ts';

const BLOCKED_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CORE_INPUT_KEYS = new Set([
  'locationId',
  'appId',
  'clientId',
  'externalId',
  'id',
  'title',
  'name',
  'label',
  'category',
  'type',
  'latitude',
  'lat',
  'longitude',
  'lng',
  'lon',
  'address',
  'description',
  'notes',
  'imageUrl',
  'photo',
  'source',
  'localStorageKey',
  'tags',
  'payload',
  'data',
  'status',
]);

function sanitizeFlexibleValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return null;
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    if (typeof value === 'string' && value.length > 2000) {
      return value.slice(0, 2000);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeFlexibleValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 50)) {
      if (BLOCKED_JSON_KEYS.has(k) || k.startsWith('$')) continue;
      out[k.slice(0, 80)] = sanitizeFlexibleValue(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

function normalizePayloadFromInput(raw: Record<string, unknown>): Record<string, unknown> {
  const basePayload: Record<string, unknown> = {};

  const explicitPayload =
    raw.payload && typeof raw.payload === 'object' && !Array.isArray(raw.payload)
      ? (raw.payload as Record<string, unknown>)
      : raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? (raw.data as Record<string, unknown>)
        : {};

  for (const [k, v] of Object.entries(explicitPayload)) {
    if (BLOCKED_JSON_KEYS.has(k) || k.startsWith('$')) continue;
    basePayload[k.slice(0, 80)] = sanitizeFlexibleValue(v, 0);
  }

  // Also capture any custom fields passed directly on the item (universal project compatibility)
  for (const [k, v] of Object.entries(raw)) {
    if (CORE_INPUT_KEYS.has(k) || BLOCKED_JSON_KEYS.has(k) || k.startsWith('$')) continue;
    basePayload[k.slice(0, 80)] = sanitizeFlexibleValue(v, 0);
  }

  return basePayload;
}

function parseCoordinatePair(raw: Record<string, unknown>): { latitude: number; longitude: number } {
  const latCandidate = raw.latitude ?? raw.lat;
  const lngCandidate = raw.longitude ?? raw.lng ?? raw.lon;
  const latitude = Number(latCandidate);
  const longitude = Number(lngCandidate);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw Object.assign(new Error('Invalid latitude. Must be a number between -90 and 90.'), {
      statusCode: 400,
    });
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw Object.assign(new Error('Invalid longitude. Must be a number between -180 and 180.'), {
      statusCode: 400,
    });
  }
  return {
    latitude: Number(latitude.toFixed(7)),
    longitude: Number(longitude.toFixed(7)),
  };
}

export function sanitizeMapLocationForDeveloper(loc: MapLocationRecord) {
  return {
    locationId: loc.locationId,
    appId: loc.appId,
    clientId: loc.clientId,
    ownerUid: loc.ownerUid,
    externalId: loc.externalId,
    title: loc.title,
    category: loc.category,
    latitude: loc.latitude,
    longitude: loc.longitude,
    address: loc.address,
    description: loc.description,
    imageUrl: loc.imageUrl,
    source: loc.source,
    localStorageKey: loc.localStorageKey,
    tags: loc.tags,
    payload: loc.payload,
    status: loc.status,
    createdAt: loc.createdAt,
    updatedAt: loc.updatedAt,
  };
}

export function sanitizeMapLocationForPublic(loc: MapLocationRecord) {
  return {
    locationId: loc.locationId,
    clientId: loc.clientId,
    externalId: loc.externalId,
    title: loc.title,
    category: loc.category,
    latitude: loc.latitude,
    longitude: loc.longitude,
    address: loc.address,
    description: loc.description,
    imageUrl: loc.imageUrl,
    source: loc.source,
    tags: loc.tags,
    payload: loc.payload,
    createdAt: loc.createdAt,
    updatedAt: loc.updatedAt,
  };
}

export async function resolveAuthorizedMapApp(input: {
  actor: ProductActor;
  appId?: string;
  clientId?: string;
  oidcClientId?: string;
  apiKeyAppId?: string;
}): Promise<ApplicationRecord> {
  let app: ApplicationRecord | null = null;
  if (input.appId?.trim()) {
    app = await dataStore.findApplicationById(input.appId.trim());
  } else if (input.clientId?.trim()) {
    app = await dataStore.findApplicationByClientId(input.clientId.trim());
  } else if (input.apiKeyAppId) {
    app = await dataStore.findApplicationById(input.apiKeyAppId);
  } else if (input.oidcClientId) {
    app = await dataStore.findApplicationByClientId(input.oidcClientId);
  }

  if (!app) {
    throw Object.assign(
      new Error('Application not found. Provide a valid appId or clientId.'),
      { statusCode: 404 }
    );
  }

  if (input.apiKeyAppId && app.appId !== input.apiKeyAppId) {
    throw Object.assign(
      new Error('API key is scoped to a different application and cannot modify this app.'),
      { statusCode: 403 }
    );
  }

  if (!canUserManageAppProducts(app, input.actor)) {
    throw Object.assign(
      new Error(
        `Access denied for ${input.actor.email || input.actor.uid}. Not authorized to manage OpenStreetMap data for "${app.name}".`
      ),
      { statusCode: 403 }
    );
  }

  if (app.status !== 'active') {
    throw Object.assign(new Error('Application is currently revoked.'), { statusCode: 403 });
  }

  return app;
}

async function upsertSingleLocationForApp(input: {
  app: ApplicationRecord;
  actorUid: string;
  raw: Record<string, unknown>;
  defaultSource: MapLocationRecord['source'];
  localStorageKey?: string;
}): Promise<{ record: MapLocationRecord; created: boolean }> {
  const { latitude, longitude } = parseCoordinatePair(input.raw);
  const titleRaw = String(input.raw.title ?? input.raw.name ?? input.raw.label ?? '').trim();
  const title = (titleRaw || `Pin (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`).slice(0, 140);
  const categoryRaw = String(input.raw.category ?? input.raw.type ?? 'General').trim();
  const category = (categoryRaw || 'General').slice(0, 80);
  const address = String(input.raw.address ?? '').trim().slice(0, 300);
  const description = String(input.raw.description ?? input.raw.notes ?? '').trim().slice(0, 2000);
  const imageUrlRaw = String(input.raw.imageUrl ?? input.raw.photo ?? '').trim();
  if (imageUrlRaw && !isValidHttpUrl(imageUrlRaw)) {
    throw Object.assign(new Error(`Invalid location image URL: ${imageUrlRaw}`), { statusCode: 400 });
  }

  const rawExternalId = String(input.raw.externalId ?? input.raw.id ?? '').trim().slice(0, 140);
  const externalId =
    rawExternalId ||
    (input.defaultSource === 'localStorage_migrated'
      ? `ls_${crypto
          .createHash('sha1')
          .update(`${latitude.toFixed(5)}:${longitude.toFixed(5)}:${title.toLowerCase()}`)
          .digest('hex')
          .slice(0, 12)}`
      : '');

  const tags = Array.isArray(input.raw.tags)
    ? input.raw.tags
        .map((t) => String(t).trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 15)
    : [];

  const payload = normalizePayloadFromInput(input.raw);
  const status = input.raw.status === 'draft' ? 'draft' : 'published';
  const validSource = ['localStorage_migrated', 'direct_api', 'console', 'external_sync'].includes(
    String(input.raw.source || '')
  )
    ? (String(input.raw.source) as MapLocationRecord['source'])
    : input.defaultSource;

  const existing = externalId
    ? await dataStore.findMapLocationByExternalId(input.app.appId, externalId)
    : null;

  const now = new Date().toISOString();
  const record: MapLocationRecord = {
    locationId: existing?.locationId || `loc_${crypto.randomBytes(8).toString('hex')}`,
    appId: input.app.appId,
    clientId: input.app.clientId,
    ownerUid: existing?.ownerUid || input.actorUid,
    externalId,
    title,
    category,
    latitude,
    longitude,
    address,
    description,
    imageUrl: imageUrlRaw,
    source: existing?.source === 'localStorage_migrated' ? 'localStorage_migrated' : validSource,
    localStorageKey:
      String(input.raw.localStorageKey || input.localStorageKey || existing?.localStorageKey || '').slice(
        0,
        120
      ),
    tags,
    payload,
    status,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const saved = await dataStore.saveMapLocation(record);
  return { record: saved, created: !existing };
}

export async function createOrUpsertMapLocation(input: {
  actor: ProductActor;
  appId?: string;
  clientId?: string;
  oidcClientId?: string;
  apiKeyAppId?: string;
  body: Record<string, unknown>;
}) {
  const app = await resolveAuthorizedMapApp({
    actor: input.actor,
    appId: input.appId,
    clientId: input.clientId,
    oidcClientId: input.oidcClientId,
    apiKeyAppId: input.apiKeyAppId,
  });

  const { record, created } = await upsertSingleLocationForApp({
    app,
    actorUid: input.actor.uid,
    raw: input.body,
    defaultSource: 'direct_api',
  });

  return {
    created,
    location: sanitizeMapLocationForDeveloper(record),
  };
}

export async function syncMapLocationsWithLocalStorageCondition(input: {
  actor: ProductActor;
  appId?: string;
  clientId?: string;
  oidcClientId?: string;
  apiKeyAppId?: string;
  localStorageFound: boolean;
  localStorageKey?: string;
  items?: Array<Record<string, unknown>>;
}) {
  const app = await resolveAuthorizedMapApp({
    actor: input.actor,
    appId: input.appId,
    clientId: input.clientId,
    oidcClientId: input.oidcClientId,
    apiKeyAppId: input.apiKeyAppId,
  });

  const incomingItems = Array.isArray(input.items) ? input.items : [];
  let migratedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const processed: ReturnType<typeof sanitizeMapLocationForDeveloper>[] = [];

  if (input.localStorageFound && incomingItems.length > 0) {
    for (const item of incomingItems) {
      try {
        const { record, created } = await upsertSingleLocationForApp({
          app,
          actorUid: input.actor.uid,
          raw: item,
          defaultSource: 'localStorage_migrated',
          localStorageKey: input.localStorageKey || 'localStorage',
        });
        if (created) migratedCount += 1;
        else updatedCount += 1;
        processed.push(sanitizeMapLocationForDeveloper(record));
      } catch {
        skippedCount += 1;
      }
    }
  }

  const allAppLocations = await dataStore.listMapLocationsByAppIds([app.appId]);

  const mode =
    input.localStorageFound && incomingItems.length > 0
      ? 'migrated_local_storage_then_direct'
      : 'direct_storage_started';

  return {
    mode,
    appId: app.appId,
    clientId: app.clientId,
    appName: app.name,
    localStorageFound: Boolean(input.localStorageFound && incomingItems.length > 0),
    migratedCount,
    updatedCount,
    skippedCount,
    directModeReady: true,
    syncedLocations: processed,
    locations: allAppLocations.map(sanitizeMapLocationForDeveloper),
  };
}

export async function updateMapLocation(
  locationId: string,
  actor: ProductActor,
  updates: Record<string, unknown>,
  apiKeyAppId?: string
) {
  const existing = await dataStore.findMapLocationById(locationId);
  if (!existing) {
    throw Object.assign(new Error('Location not found.'), { statusCode: 404 });
  }
  const app = await dataStore.findApplicationById(existing.appId);
  if (!app || app.status !== 'active') {
    throw Object.assign(new Error('Parent application not active.'), { statusCode: 403 });
  }
  if (apiKeyAppId && app.appId !== apiKeyAppId) {
    throw Object.assign(new Error('API key cannot modify locations on another application.'), {
      statusCode: 403,
    });
  }
  if (!canUserManageAppProducts(app, actor)) {
    throw Object.assign(new Error('You are not authorized to update this map location.'), {
      statusCode: 403,
    });
  }

  let latitude = existing.latitude;
  let longitude = existing.longitude;
  if (
    updates.latitude !== undefined ||
    updates.lat !== undefined ||
    updates.longitude !== undefined ||
    updates.lng !== undefined ||
    updates.lon !== undefined
  ) {
    const parsed = parseCoordinatePair({
      latitude: updates.latitude ?? updates.lat ?? existing.latitude,
      longitude: updates.longitude ?? updates.lng ?? updates.lon ?? existing.longitude,
    });
    latitude = parsed.latitude;
    longitude = parsed.longitude;
  }

  const nextImageUrl =
    updates.imageUrl !== undefined ? String(updates.imageUrl || '').trim() : existing.imageUrl;
  if (nextImageUrl && !isValidHttpUrl(nextImageUrl)) {
    throw Object.assign(new Error(`Invalid image URL: ${nextImageUrl}`), { statusCode: 400 });
  }

  const nextPayload =
    updates.payload !== undefined || updates.data !== undefined
      ? normalizePayloadFromInput(updates)
      : existing.payload;

  const updated: MapLocationRecord = {
    ...existing,
    title:
      updates.title !== undefined
        ? String(updates.title).trim().slice(0, 140) || existing.title
        : existing.title,
    category:
      updates.category !== undefined
        ? String(updates.category).trim().slice(0, 80) || 'General'
        : existing.category,
    latitude,
    longitude,
    address:
      updates.address !== undefined ? String(updates.address).trim().slice(0, 300) : existing.address,
    description:
      updates.description !== undefined
        ? String(updates.description).trim().slice(0, 2000)
        : existing.description,
    imageUrl: nextImageUrl,
    tags: Array.isArray(updates.tags)
      ? updates.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 15)
      : existing.tags,
    payload: nextPayload,
    status:
      updates.status === 'draft' || updates.status === 'published'
        ? updates.status
        : existing.status,
    updatedAt: new Date().toISOString(),
  };

  await dataStore.saveMapLocation(updated);
  return sanitizeMapLocationForDeveloper(updated);
}

export async function deleteMapLocationRecord(
  locationId: string,
  actor: ProductActor,
  apiKeyAppId?: string
) {
  const existing = await dataStore.findMapLocationById(locationId);
  if (!existing) {
    throw Object.assign(new Error('Location not found.'), { statusCode: 404 });
  }
  const app = await dataStore.findApplicationById(existing.appId);
  if (apiKeyAppId && existing.appId !== apiKeyAppId) {
    throw Object.assign(new Error('API key cannot delete locations on another application.'), {
      statusCode: 403,
    });
  }
  const authorized = app
    ? canUserManageAppProducts(app, actor)
    : existing.ownerUid === actor.uid;

  if (!authorized) {
    throw Object.assign(new Error('You are not authorized to delete this map location.'), {
      statusCode: 403,
    });
  }

  await dataStore.deleteMapLocation(locationId);
  return sanitizeMapLocationForDeveloper(existing);
}

export async function listPublicMapLocations(options: {
  clientId?: string;
  category?: string;
  q?: string;
  north?: number;
  south?: number;
  east?: number;
  west?: number;
}) {
  let appMeta: { name: string; clientId: string; websiteUrl: string } | null = null;
  const clientId = options.clientId?.trim();

  if (clientId) {
    const app = await dataStore.findApplicationByClientId(clientId);
    if (!app) {
      throw Object.assign(new Error('Application not found for clientId.'), { statusCode: 404 });
    }
    if (app.status !== 'active') {
      throw Object.assign(new Error('Application is currently revoked.'), { statusCode: 403 });
    }
    appMeta = {
      name: app.name,
      clientId: app.clientId,
      websiteUrl: app.websiteUrl,
    };
  }

  let items = await dataStore.listPublishedMapLocations(clientId);

  if (options.category && options.category.trim() && options.category.trim().toLowerCase() !== 'all') {
    const cat = options.category.trim().toLowerCase();
    items = items.filter((l) => l.category.toLowerCase() === cat);
  }

  if (options.q && options.q.trim()) {
    const q = options.q.trim().toLowerCase();
    items = items.filter((l) => {
      const payloadStr = JSON.stringify(l.payload || {}).toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q) ||
        l.tags.some((t) => t.toLowerCase().includes(q)) ||
        payloadStr.includes(q)
      );
    });
  }

  if (
    Number.isFinite(options.north) &&
    Number.isFinite(options.south) &&
    Number.isFinite(options.east) &&
    Number.isFinite(options.west)
  ) {
    items = items.filter(
      (l) =>
        l.latitude <= options.north! &&
        l.latitude >= options.south! &&
        l.longitude <= options.east! &&
        l.longitude >= options.west!
    );
  }

  const sanitized = items.map(sanitizeMapLocationForPublic);
  const bounds =
    sanitized.length > 0
      ? {
          minLat: Math.min(...sanitized.map((l) => l.latitude)),
          maxLat: Math.max(...sanitized.map((l) => l.latitude)),
          minLng: Math.min(...sanitized.map((l) => l.longitude)),
          maxLng: Math.max(...sanitized.map((l) => l.longitude)),
        }
      : null;

  return {
    application: appMeta,
    locations: sanitized,
    total: sanitized.length,
    bounds,
  };
}

export async function getPublicMapLocationById(locationId: string) {
  const loc = await dataStore.findMapLocationById(locationId);
  if (!loc || loc.status !== 'published') {
    throw Object.assign(new Error('Map location not found.'), { statusCode: 404 });
  }
  const app = await dataStore.findApplicationById(loc.appId);
  if (app && app.status !== 'active') {
    throw Object.assign(new Error('Parent application is currently revoked.'), { statusCode: 403 });
  }
  return sanitizeMapLocationForPublic(loc);
}

export async function buildPublicMapGeoJson(options: {
  clientId?: string;
  category?: string;
  q?: string;
  north?: number;
  south?: number;
  east?: number;
  west?: number;
}) {
  const result = await listPublicMapLocations(options);
  return {
    type: 'FeatureCollection' as const,
    application: result.application,
    total: result.total,
    bounds: result.bounds,
    features: result.locations.map((loc) => ({
      type: 'Feature' as const,
      id: loc.locationId,
      geometry: {
        type: 'Point' as const,
        coordinates: [loc.longitude, loc.latitude],
      },
      properties: {
        locationId: loc.locationId,
        clientId: loc.clientId,
        externalId: loc.externalId,
        title: loc.title,
        category: loc.category,
        address: loc.address,
        description: loc.description,
        imageUrl: loc.imageUrl,
        source: loc.source,
        tags: loc.tags,
        payload: loc.payload,
        createdAt: loc.createdAt,
        updatedAt: loc.updatedAt,
      },
    })),
  };
}
