import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { dataStore } from '../server/repositories/dataStore.ts';
import { createDeveloperApplication, revokeDeveloperApplication } from '../server/services/applicationService.ts';
import {
  createDeveloperProduct,
  deleteDeveloperProduct,
  updateDeveloperProduct,
} from '../server/services/productService.ts';

describe('Products, Multi-Image Gallery & Public Storefront API Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await dataStore.init();
  });

  it('creates multi-image products, enforces ownership & https URLs, and serves public catalog over CORS', async () => {
    const devApp = await createDeveloperApplication({
      ownerUid: 'dev_owner_products_01',
      name: 'Product Showcase App',
    });

    // Reject javascript: image scheme
    await expect(
      createDeveloperProduct({
        ownerUid: 'dev_owner_products_01',
        appId: devApp.application.appId,
        title: 'Bad Image Product',
        images: [{ url: 'javascript:alert(1)' }],
      })
    ).rejects.toThrow('Invalid image URL');

    // Create product with multiple ImgBB images + specifications
    const created = await createDeveloperProduct({
      ownerUid: 'dev_owner_products_01',
      appId: devApp.application.appId,
      title: 'Studio Monitor Headphones',
      subtitle: 'Hi-Res Open Back Reference Headphones',
      description: 'Detailed audio clarity with replaceable velour pads.',
      category: 'Audio',
      sku: 'SMH-900',
      price: 4999,
      currency: 'INR',
      inStock: true,
      specs: [
        { label: 'Driver Size', value: '50mm Neodymium' },
        { label: 'Warranty', value: '2 Years' },
      ],
      images: [
        { url: 'https://i.ibb.co/example1/front.jpg', thumbUrl: 'https://i.ibb.co/example1/thumb.jpg', caption: 'Front view', provider: 'imgbb' },
        { url: 'https://i.ibb.co/example2/side.jpg', caption: 'Side profile', provider: 'imgbb' },
        { url: 'https://i.ibb.co/example3/box.jpg', caption: 'In the box', provider: 'imgbb' },
      ],
      status: 'published',
    });

    expect(created.images).toHaveLength(3);
    expect(created.specs).toHaveLength(2);
    expect(created.clientId).toBe(devApp.application.clientId);

    // Public catalog endpoint returns sanitized product over cross-origin request without ownerUid
    const listRes = await request(app)
      .get(`/api/v1/public/products?clientId=${encodeURIComponent(devApp.application.clientId)}`)
      .set('Origin', 'https://sds-kappa-nine.vercel.app');

    expect(listRes.status).toBe(200);
    expect(listRes.headers['access-control-allow-origin']).toBe('https://sds-kappa-nine.vercel.app');
    expect(listRes.body.products).toHaveLength(1);
    expect(listRes.body.products[0].images).toHaveLength(3);
    expect(listRes.body.products[0].ownerUid).toBeUndefined();

    // Single product detail endpoint
    const singleRes = await request(app).get(`/api/v1/public/products/${created.productId}`);
    expect(singleRes.status).toBe(200);
    expect(singleRes.body.product.title).toBe('Studio Monitor Headphones');

    // Non-owner cannot update or delete
    await expect(
      updateDeveloperProduct(created.productId, 'other_user_999', { price: 1 })
    ).rejects.toThrow('You do not own this product');
    await expect(
      deleteDeveloperProduct(created.productId, 'other_user_999')
    ).rejects.toThrow('You do not own this product');

    // Revoking the parent app blocks public catalog reads
    await revokeDeveloperApplication(devApp.application.appId, 'dev_owner_products_01');
    const revokedRes = await request(app).get(
      `/api/v1/public/products?clientId=${encodeURIComponent(devApp.application.clientId)}`
    );
    expect(revokedRes.status).toBe(403);
  });

  it('allows external deployed site with OIDC PKCE access_token to create, list, and delete products with auto-CORS', async () => {
    const ownerUid = 'dev_external_store_02';
    const now = new Date().toISOString();
    await dataStore.upsertUser({
      uid: ownerUid,
      email: 'seller@example.com',
      displayName: 'External Seller',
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

    const devApp = await createDeveloperApplication({
      ownerUid,
      name: 'External Storefront App',
      allowAnyRedirectUri: true,
    });

    const appRecord = await dataStore.findApplicationById(devApp.application.appId);
    const ownerProfile = await dataStore.findUserByUid(ownerUid);
    expect(appRecord).toBeTruthy();
    expect(ownerProfile).toBeTruthy();

    const { createAuthorizationCode } = await import('../server/services/oidcTokenService.ts');
    const crypto = await import('node:crypto');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const externalRedirect = 'https://external-seller.vercel.app/';

    const code = await createAuthorizationCode({
      app: appRecord!,
      user: ownerProfile!,
      redirectUri: externalRedirect,
      scope: 'openid profile email',
      state: 'state_ext_123',
      codeChallenge,
      codeChallengeMethod: 'S256',
    });

    const tokenRes = await request(app)
      .post('/api/v1/oauth/token')
      .set('Origin', 'https://external-seller.vercel.app')
      .send({
        grant_type: 'authorization_code',
        code,
        client_id: devApp.application.clientId,
        redirect_uri: externalRedirect,
        code_verifier: codeVerifier,
      });

    expect(tokenRes.status).toBe(200);
    expect(tokenRes.body.access_token).toBeTruthy();
    const accessToken = tokenRes.body.access_token as string;

    // Preflight CORS check for authenticated product creation from external origin
    const corsPreflight = await request(app)
      .options('/api/v1/products')
      .set('Origin', 'https://external-seller.vercel.app')
      .set('Access-Control-Request-Method', 'POST');

    expect(corsPreflight.status).toBe(204);
    expect(corsPreflight.headers['access-control-allow-origin']).toBe('https://external-seller.vercel.app');

    // Create product from external HTML using Bearer OIDC access_token (client_id inferred automatically)
    const createRes = await request(app)
      .post('/api/v1/products')
      .set('Origin', 'https://external-seller.vercel.app')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'External Added Leather Backpack',
        subtitle: 'Full-grain travel backpack',
        category: 'Bags',
        price: 2999,
        currency: 'INR',
        inStock: true,
        specs: [{ label: 'Material', value: 'Full-grain leather' }],
        images: [
          { url: 'https://i.ibb.co/ext1/bag-front.jpg', caption: 'Front', provider: 'imgbb' },
          { url: 'https://i.ibb.co/ext2/bag-inside.jpg', caption: 'Inside', provider: 'imgbb' },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.product.clientId).toBe(devApp.application.clientId);
    expect(createRes.body.product.images).toHaveLength(2);

    const productId = createRes.body.product.productId as string;

    // List owned products filtered by clientId
    const listOwnedRes = await request(app)
      .get(`/api/v1/products?clientId=${encodeURIComponent(devApp.application.clientId)}`)
      .set('Origin', 'https://external-seller.vercel.app')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(listOwnedRes.status).toBe(200);
    expect(listOwnedRes.body.products).toHaveLength(1);
    expect(listOwnedRes.body.products[0].productId).toBe(productId);

    // Delete product from external site
    const delRes = await request(app)
      .delete(`/api/v1/products/${productId}`)
      .set('Origin', 'https://external-seller.vercel.app')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(delRes.status).toBe(200);
    expect(delRes.body.ok).toBe(true);
  });
});
