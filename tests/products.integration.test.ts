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
});
