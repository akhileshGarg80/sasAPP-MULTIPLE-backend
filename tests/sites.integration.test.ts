import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { dataStore } from '../server/repositories/dataStore.ts';
import { createDeveloperApplication } from '../server/services/applicationService.ts';
import { publishSiteHtml } from '../server/services/siteHostingService.ts';

describe('Direct HTML Publishing & Subdomain Hosting Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await dataStore.init();
  });

  it('publishes HTML with auto-app URL binding, serves /sites/:slug and subdomain Host headers, and prevents slug hijacking', async () => {
    const now = new Date().toISOString();
    const ownerUid = 'dev_site_owner_01';
    const otherUid = 'dev_site_other_02';

    await Promise.all([
      dataStore.upsertUser({
        uid: ownerUid,
        email: 'siteowner@gmail.com',
        displayName: 'Site Owner',
        photoURL: '',
        role: 'developer',
        emailVerified: true,
        preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
      }),
      dataStore.upsertUser({
        uid: otherUid,
        email: 'otherdev@gmail.com',
        displayName: 'Other Developer',
        photoURL: '',
        role: 'developer',
        emailVerified: true,
        preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
      }),
    ]);

    const ownerUser = (await dataStore.findUserByUid(ownerUid))!;
    const otherUser = (await dataStore.findUserByUid(otherUid))!;

    const devApp = await createDeveloperApplication({
      ownerUid,
      name: 'Hosted Storefront App',
      allowAnyRedirectUri: true,
    });

    // Reject reserved slug
    await expect(
      publishSiteHtml({
        actor: ownerUser,
        slug: 'api',
        title: 'Reserved Test',
        htmlContent: '<!doctype html><html><body>Hello</body></html>',
        requestBaseUrl: 'https://sasapp-multiple-backend.onrender.com',
      })
    ).rejects.toThrow(/reserved/i);

    // Publish Public Storefront HTML linked to devApp
    const published = await publishSiteHtml({
      actor: ownerUser,
      slug: 'rahul-shop-demo',
      title: 'Rahul Live Shop',
      siteType: 'public-store',
      appId: devApp.application.appId,
      htmlContent: '<!doctype html><html><body><h1>Rahul Store Live</h1></body></html>',
      requestBaseUrl: 'https://sasapp-multiple-backend.onrender.com',
    });

    expect(published.site.slug).toBe('rahul-shop-demo');
    expect(published.site.urls.renderInstantUrl).toBe(
      'https://sasapp-multiple-backend.onrender.com/sites/rahul-shop-demo'
    );
    expect(published.site.urls.subdomainUrl).toBe(
      'https://rahul-shop-demo.sasapp-multiple-backend.onrender.com'
    );

    // Linked app automatically stores the published storefront URL & redirect/CORS permissions
    const updatedApp = await dataStore.findApplicationById(devApp.application.appId);
    expect(updatedApp?.websiteUrl).toBe(
      'https://sasapp-multiple-backend.onrender.com/sites/rahul-shop-demo'
    );
    expect(updatedApp?.redirectUris).toContain(
      'https://sasapp-multiple-backend.onrender.com/sites/rahul-shop-demo'
    );

    // Another user cannot claim the same slug (409 Conflict)
    await expect(
      publishSiteHtml({
        actor: otherUser,
        slug: 'rahul-shop-demo',
        title: 'Hijack Attempt',
        htmlContent: '<!doctype html><html><body><h1>Hijacked</h1></body></html>',
        requestBaseUrl: 'https://sasapp-multiple-backend.onrender.com',
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    // Same owner can republish/update their existing slug
    const republished = await publishSiteHtml({
      actor: ownerUser,
      slug: 'rahul-shop-demo',
      title: 'Rahul Live Shop v2',
      siteType: 'public-store',
      appId: devApp.application.appId,
      htmlContent: '<!doctype html><html><body><h1>Rahul Store Updated v2</h1></body></html>',
      requestBaseUrl: 'https://sasapp-multiple-backend.onrender.com',
    });
    expect(republished.site.siteId).toBe(published.site.siteId);
    expect(republished.site.title).toBe('Rahul Live Shop v2');

    // Direct GET /sites/:slug returns live HTML
    const directRes = await request(app).get('/sites/rahul-shop-demo');
    expect(directRes.status).toBe(200);
    expect(directRes.headers['content-type']).toContain('text/html');
    expect(directRes.text).toContain('Rahul Store Updated v2');

    // Direct GET /s/:slug short path also serves live HTML
    const shortRes = await request(app).get('/s/rahul-shop-demo');
    expect(shortRes.status).toBe(200);
    expect(shortRes.text).toContain('Rahul Store Updated v2');

    // Host header subdomain routing works for <slug>.localhost and <slug>.sasapp-multiple-backend.onrender.com
    const subLocalRes = await request(app).get('/').set('Host', 'rahul-shop-demo.localhost:3000');
    expect(subLocalRes.status).toBe(200);
    expect(subLocalRes.text).toContain('Rahul Store Updated v2');

    const subRenderRes = await request(app)
      .get('/')
      .set('Host', 'rahul-shop-demo.sasapp-multiple-backend.onrender.com');
    expect(subRenderRes.status).toBe(200);
    expect(subRenderRes.text).toContain('Rahul Store Updated v2');

    // API calls on subdomain still pass through to Express API routes cleanly
    const apiPassThrough = await request(app)
      .get('/api/v1/health')
      .set('Host', 'rahul-shop-demo.localhost:3000');
    expect(apiPassThrough.status).toBe(200);
    expect(apiPassThrough.body.status).toBe('ok');

    // Unknown slug on /sites/:slug returns 404 HTML
    const missingRes = await request(app).get('/sites/non-existent-slug-999');
    expect(missingRes.status).toBe(404);
  });
});
