import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { dataStore } from '../server/repositories/dataStore.ts';
import { createDeveloperApiKey } from '../server/services/apiKeyService.ts';
import { createDeveloperApplication } from '../server/services/applicationService.ts';

describe('OpenStreetMap & Conditional localStorage-First Geo API Tests', () => {
  const app = createApp();

  let ownerKey = '';
  let appA!: Awaited<ReturnType<typeof createDeveloperApplication>>['application'];
  let appB!: Awaited<ReturnType<typeof createDeveloperApplication>>['application'];

  beforeAll(async () => {
    await dataStore.init();
    const now = new Date().toISOString();

    await dataStore.upsertUser({
      uid: 'dev_osm_owner_01',
      email: 'osm.owner@gmail.com',
      displayName: 'OSM Owner',
      photoURL: '',
      role: 'developer',
      emailVerified: true,
      preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await dataStore.upsertUser({
      uid: 'dev_osm_other_02',
      email: 'osm.other@gmail.com',
      displayName: 'Other Owner',
      photoURL: '',
      role: 'developer',
      emailVerified: true,
      preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const createdA = await createDeveloperApplication({
      ownerUid: 'dev_osm_owner_01',
      name: 'Fleet & Geo Site A',
      allowAnyRedirectUri: true,
    });
    appA = createdA.application;

    const createdB = await createDeveloperApplication({
      ownerUid: 'dev_osm_other_02',
      name: 'External Site B',
      allowAnyRedirectUri: true,
    });
    appB = createdB.application;

    const keyRes = await createDeveloperApiKey({
      ownerUid: 'dev_osm_owner_01',
      appId: appA.appId,
      name: 'OSM External Collector Key',
    });
    ownerKey = keyRes.plaintextKey;
  });

  it('returns direct_storage_started when external localStorage is empty, then accepts direct pins & custom payloads', async () => {
    const syncEmptyRes = await request(app)
      .post('/api/v1/maps/locations/sync')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appA.clientId,
        localStorageFound: false,
        localStorageKey: 'osm_places',
        items: [],
      });

    expect(syncEmptyRes.status).toBe(200);
    expect(syncEmptyRes.body.mode).toBe('direct_storage_started');
    expect(syncEmptyRes.body.directModeReady).toBe(true);
    expect(syncEmptyRes.body.migratedCount).toBe(0);

    const directCreateRes = await request(app)
      .post('/api/v1/maps/locations')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appA.clientId,
        title: 'Direct Pin Alpha',
        category: 'Pickup',
        latitude: 28.6139,
        longitude: 77.209,
        address: 'New Delhi',
        status: 'published',
        payload: {
          openHours: '9AM - 9PM',
          ridersOnline: 12,
        },
        customExtraField: 'auto-captured',
      });

    expect(directCreateRes.status).toBe(201);
    expect(directCreateRes.body.location.source).toBe('direct_api');
    expect(directCreateRes.body.location.payload).toMatchObject({
      openHours: '9AM - 9PM',
      ridersOnline: 12,
      customExtraField: 'auto-captured',
    });
  });

  it('blocks NoSQL operators, migrates existing localStorage data first, deduplicates re-syncs, and rejects cross-app writes', async () => {
    const blockedNoSql = await request(app)
      .post('/api/v1/maps/locations/sync')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appA.clientId,
        localStorageFound: true,
        items: [{ title: 'Bad', lat: 19, lng: 72, $where: 'blocked' }],
      });
    expect(blockedNoSql.status).toBe(400);

    const syncRes = await request(app)
      .post('/api/v1/maps/locations/sync')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appA.clientId,
        localStorageFound: true,
        localStorageKey: 'legacy_osm_pins',
        items: [
          {
            externalId: 'ls_item_1',
            name: 'Migrated Store One',
            lat: 19.076,
            lng: 72.8777,
            category: 'Store',
            managerEmail: 'mgr@example.com',
          },
          {
            externalId: 'ls_item_draft',
            title: 'Draft Warehouse (Hidden from Public)',
            latitude: 12.9716,
            longitude: 77.5946,
            status: 'draft',
          },
        ],
      });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.mode).toBe('migrated_local_storage_then_direct');
    expect(syncRes.body.localStorageFound).toBe(true);
    expect(syncRes.body.migratedCount).toBe(2);
    expect(syncRes.body.directModeReady).toBe(true);

    const migratedItem = syncRes.body.syncedLocations.find(
      (l: { externalId: string }) => l.externalId === 'ls_item_1'
    );
    expect(migratedItem).toBeTruthy();
    expect(migratedItem.source).toBe('localStorage_migrated');
    expect(migratedItem.payload.managerEmail).toBe('mgr@example.com');

    // Re-syncing the same externalId updates instead of duplicating
    const resyncRes = await request(app)
      .post('/api/v1/maps/locations/sync')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appA.clientId,
        localStorageFound: true,
        items: [
          {
            externalId: 'ls_item_1',
            name: 'Migrated Store One Updated',
            lat: 19.076,
            lng: 72.8777,
          },
        ],
      });

    expect(resyncRes.status).toBe(200);
    expect(resyncRes.body.migratedCount).toBe(0);
    expect(resyncRes.body.updatedCount).toBe(1);

    // Reject javascript: imageUrl
    const unsafeImgRes = await request(app)
      .post('/api/v1/maps/locations')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appA.clientId,
        title: 'Bad Image Pin',
        latitude: 22.5,
        longitude: 88.3,
        imageUrl: 'javascript:alert(1)',
      });
    expect(unsafeImgRes.status).toBe(400);

    // Reject cross-app write using appA's scoped API key against appB
    const crossAppRes = await request(app)
      .post('/api/v1/maps/locations')
      .set('x-api-key', ownerKey)
      .send({
        clientId: appB.clientId,
        title: 'Unauthorized Cross-App Pin',
        latitude: 20,
        longitude: 78,
      });
    expect(crossAppRes.status).toBe(403);
  });

  it('serves published OpenStreetMap locations & RFC 7946 GeoJSON publicly without authentication and hides drafts', async () => {
    const pubJsonRes = await request(app)
      .get(`/api/v1/public/maps/locations?clientId=${encodeURIComponent(appA.clientId)}`)
      .set('Origin', 'https://external-viewer.vercel.app');

    expect(pubJsonRes.status).toBe(200);
    expect(pubJsonRes.headers['access-control-allow-origin']).toBe('https://external-viewer.vercel.app');
    expect(pubJsonRes.body.application.clientId).toBe(appA.clientId);
    const titles = pubJsonRes.body.locations.map((l: { title: string }) => l.title);
    expect(titles).toContain('Direct Pin Alpha');
    expect(titles).toContain('Migrated Store One Updated');
    expect(titles).not.toContain('Draft Warehouse (Hidden from Public)');
    expect(pubJsonRes.body.bounds).toBeTruthy();

    const geoJsonRes = await request(app)
      .get(`/api/v1/public/maps/geojson?clientId=${encodeURIComponent(appA.clientId)}`)
      .set('Origin', 'https://external-viewer.vercel.app');

    expect(geoJsonRes.status).toBe(200);
    expect(geoJsonRes.body.type).toBe('FeatureCollection');
    expect(Array.isArray(geoJsonRes.body.features)).toBe(true);
    const alphaFeature = geoJsonRes.body.features.find(
      (f: { properties: { title: string } }) => f.properties.title === 'Direct Pin Alpha'
    );
    expect(alphaFeature.geometry.type).toBe('Point');
    expect(alphaFeature.geometry.coordinates).toEqual([77.209, 28.6139]);

    const invalidTileRes = await request(app).get('/api/v1/public/maps/tiles/25/0/0.png');
    expect(invalidTileRes.status).toBe(400);

    const outOfBoundsTileRes = await request(app).get('/api/v1/public/maps/tiles/2/9/0.png');
    expect(outOfBoundsTileRes.status).toBe(400);
  });
});
