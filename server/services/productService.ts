import crypto from 'node:crypto';
import { env } from '../config/env.ts';
import {
  dataStore,
  type ApplicationRecord,
  type ProductImageRecord,
  type ProductRecord,
  type ProductSpecRecord,
  type UserProfileRecord,
} from '../repositories/dataStore.ts';
import { isValidHttpUrl } from './applicationService.ts';

export type ProductActor = Pick<UserProfileRecord, 'uid' | 'email' | 'role'>;

export function canUserManageAppProducts(app: ApplicationRecord, actor: ProductActor): boolean {
  if (app.ownerUid === actor.uid) return true;
  if (app.ownerUid === 'platform_system' && (actor.role === 'developer' || actor.role === 'admin')) {
    return true;
  }
  const cleanEmail = (actor.email || '').trim().toLowerCase();
  if (!cleanEmail) return false;
  return (
    Array.isArray(app.allowedManagerEmails) &&
    app.allowedManagerEmails.some((e) => e.trim().toLowerCase() === cleanEmail)
  );
}

export function sanitizeProductForDeveloper(p: ProductRecord) {
  return {
    productId: p.productId,
    appId: p.appId,
    clientId: p.clientId,
    ownerUid: p.ownerUid,
    title: p.title,
    subtitle: p.subtitle,
    description: p.description,
    category: p.category,
    sku: p.sku,
    price: p.price,
    currency: p.currency,
    inStock: p.inStock,
    specs: p.specs,
    images: p.images,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function sanitizeProductForPublic(p: ProductRecord) {
  return {
    productId: p.productId,
    clientId: p.clientId,
    title: p.title,
    subtitle: p.subtitle,
    description: p.description,
    category: p.category,
    sku: p.sku,
    price: p.price,
    currency: p.currency,
    inStock: p.inStock,
    specs: p.specs,
    images: p.images,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function uploadImageToImgBB(input: {
  imageBase64: string;
  name?: string;
}) {
  if (!env.imgbbApiKey) {
    throw Object.assign(
      new Error(
        'IMGBB_API_KEY is not configured on the server. Add IMGBB_API_KEY in Environment Secrets or Render Environment Variables.'
      ),
      { statusCode: 503 }
    );
  }

  const rawInput = input.imageBase64.trim();
  const base64Body = rawInput.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
    throw Object.assign(new Error('Invalid base64 image payload.'), { statusCode: 400 });
  }

  // Approximate binary size check (~10MB max)
  const approxBytes = Math.floor((base64Body.length * 3) / 4);
  if (approxBytes > 10 * 1024 * 1024) {
    throw Object.assign(new Error('Image exceeds 10 MB upload limit.'), { statusCode: 413 });
  }

  const form = new URLSearchParams();
  form.set('key', env.imgbbApiKey);
  form.set('image', base64Body);
  const cleanName = (input.name || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  if (cleanName) {
    form.set('name', cleanName);
  }

  const upstream = await fetch('https://api.imgbb.com/1/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const payload = (await upstream.json().catch(() => ({}))) as {
    success?: boolean;
    status?: number;
    error?: { message?: string };
    data?: {
      id?: string;
      url?: string;
      display_url?: string;
      delete_url?: string;
      width?: number;
      height?: number;
      size?: number;
      thumb?: { url?: string };
    };
  };

  if (!upstream.ok || !payload.success || !payload.data) {
    throw Object.assign(
      new Error(payload?.error?.message || 'ImgBB upload failed. Verify IMGBB_API_KEY and image format.'),
      { statusCode: upstream.status >= 400 && upstream.status < 500 ? 400 : 502 }
    );
  }

  const url = payload.data.display_url || payload.data.url || '';
  const thumbUrl = payload.data.thumb?.url || url;
  if (!isValidHttpUrl(url)) {
    throw Object.assign(new Error('ImgBB returned an invalid image URL.'), { statusCode: 502 });
  }

  return {
    imageId: payload.data.id || `img_${crypto.randomBytes(6).toString('hex')}`,
    url,
    thumbUrl: isValidHttpUrl(thumbUrl) ? thumbUrl : url,
    deleteUrl: payload.data.delete_url || '',
    width: Number(payload.data.width || 0),
    height: Number(payload.data.height || 0),
    size: Number(payload.data.size || approxBytes),
    provider: 'imgbb' as const,
  };
}

function normalizeAndValidateImages(images: Array<{
  imageId?: string;
  url: string;
  thumbUrl?: string;
  caption?: string;
  provider?: 'imgbb' | 'external';
}>): ProductImageRecord[] {
  return images.map((img) => {
    const cleanUrl = img.url.trim();
    if (!isValidHttpUrl(cleanUrl)) {
      throw Object.assign(new Error(`Invalid image URL: ${cleanUrl}`), { statusCode: 400 });
    }
    const cleanThumb = (img.thumbUrl || '').trim();
    if (cleanThumb && !isValidHttpUrl(cleanThumb)) {
      throw Object.assign(new Error(`Invalid thumbnail URL: ${cleanThumb}`), { statusCode: 400 });
    }
    return {
      imageId: (img.imageId || '').trim() || `img_${crypto.randomBytes(6).toString('hex')}`,
      url: cleanUrl,
      thumbUrl: cleanThumb || cleanUrl,
      caption: (img.caption || '').trim().slice(0, 160),
      provider: img.provider === 'external' ? 'external' : 'imgbb',
    };
  });
}

function normalizeSpecs(specs: Array<{ label: string; value: string }> = []): ProductSpecRecord[] {
  return specs
    .map((s) => ({
      label: s.label.trim().slice(0, 80),
      value: s.value.trim().slice(0, 240),
    }))
    .filter((s) => s.label && s.value);
}

export async function createDeveloperProduct(input: {
  ownerUid: string;
  actorUser?: ProductActor;
  appId?: string;
  clientId?: string;
  title: string;
  subtitle?: string;
  description?: string;
  category?: string;
  sku?: string;
  price?: number;
  currency?: string;
  inStock?: boolean;
  specs?: Array<{ label: string; value: string }>;
  images?: Array<{
    imageId?: string;
    url: string;
    thumbUrl?: string;
    caption?: string;
    provider?: 'imgbb' | 'external';
  }>;
  status?: 'published' | 'draft';
}) {
  let app = input.appId ? await dataStore.findApplicationById(input.appId) : null;
  if (!app && input.clientId) {
    app = await dataStore.findApplicationByClientId(input.clientId);
  }
  if (!app) throw Object.assign(new Error('Application not found for the provided appId or clientId.'), { statusCode: 404 });

  const lookedUp = input.actorUser || (await dataStore.findUserByUid(input.ownerUid));
  const actor: ProductActor = lookedUp || { uid: input.ownerUid, email: '', role: 'user' };
  if (!canUserManageAppProducts(app, actor)) {
    throw Object.assign(
      new Error(
        `You are not authorized to add products to "${app.name}". Add ${actor.email || 'your Gmail'} to Authorized Seller Emails first.`
      ),
      { statusCode: 403 }
    );
  }
  if (app.status !== 'active') {
    throw Object.assign(new Error('Cannot add products to a revoked application.'), { statusCode: 400 });
  }

  const images = normalizeAndValidateImages(input.images || []);
  const specs = normalizeSpecs(input.specs || []);
  const now = new Date().toISOString();

  const product: ProductRecord = {
    productId: `prod_${crypto.randomBytes(8).toString('hex')}`,
    appId: app.appId,
    clientId: app.clientId,
    ownerUid: input.ownerUid,
    title: input.title.trim(),
    subtitle: (input.subtitle || '').trim(),
    description: (input.description || '').trim(),
    category: (input.category || 'General').trim() || 'General',
    sku: (input.sku || '').trim(),
    price: Number.isFinite(Number(input.price)) ? Math.max(0, Number(input.price)) : 0,
    currency: ((input.currency || 'INR').trim().toUpperCase() || 'INR').slice(0, 6),
    inStock: input.inStock !== undefined ? Boolean(input.inStock) : true,
    specs,
    images,
    status: input.status === 'draft' ? 'draft' : 'published',
    createdAt: now,
    updatedAt: now,
  };

  await dataStore.saveProduct(product);
  return sanitizeProductForDeveloper(product);
}

export async function updateDeveloperProduct(
  productId: string,
  actorOrUid: string | ProductActor,
  updates: {
    title?: string;
    subtitle?: string;
    description?: string;
    category?: string;
    sku?: string;
    price?: number;
    currency?: string;
    inStock?: boolean;
    specs?: Array<{ label: string; value: string }>;
    images?: Array<{
      imageId?: string;
      url: string;
      thumbUrl?: string;
      caption?: string;
      provider?: 'imgbb' | 'external';
    }>;
    status?: 'published' | 'draft';
  }
) {
  const existing = await dataStore.findProductById(productId);
  if (!existing) throw Object.assign(new Error('Product not found.'), { statusCode: 404 });

  const actor: ProductActor =
    typeof actorOrUid === 'string'
      ? (await dataStore.findUserByUid(actorOrUid)) || { uid: actorOrUid, email: '', role: 'user' }
      : actorOrUid;

  const parentApp = await dataStore.findApplicationById(existing.appId);
  const authorized = parentApp
    ? canUserManageAppProducts(parentApp, actor)
    : existing.ownerUid === actor.uid;

  if (!authorized) {
    throw Object.assign(new Error('You do not own this product or have manager authorization.'), {
      statusCode: 403,
    });
  }
  if (parentApp && parentApp.status !== 'active') {
    throw Object.assign(new Error('Cannot modify products on a revoked application.'), { statusCode: 400 });
  }

  const nextImages = updates.images ? normalizeAndValidateImages(updates.images) : existing.images;
  const nextSpecs = updates.specs ? normalizeSpecs(updates.specs) : existing.specs;

  const updated: ProductRecord = {
    ...existing,
    title: updates.title !== undefined ? updates.title.trim() : existing.title,
    subtitle: updates.subtitle !== undefined ? updates.subtitle.trim() : existing.subtitle,
    description: updates.description !== undefined ? updates.description.trim() : existing.description,
    category: updates.category !== undefined ? updates.category.trim() || 'General' : existing.category,
    sku: updates.sku !== undefined ? updates.sku.trim() : existing.sku,
    price:
      updates.price !== undefined && Number.isFinite(Number(updates.price))
        ? Math.max(0, Number(updates.price))
        : existing.price,
    currency:
      updates.currency !== undefined
        ? (updates.currency.trim().toUpperCase() || existing.currency).slice(0, 6)
        : existing.currency,
    inStock: updates.inStock !== undefined ? Boolean(updates.inStock) : existing.inStock,
    specs: nextSpecs,
    images: nextImages,
    status: updates.status !== undefined ? updates.status : existing.status,
    updatedAt: new Date().toISOString(),
  };

  await dataStore.saveProduct(updated);
  return sanitizeProductForDeveloper(updated);
}

export async function deleteDeveloperProduct(productId: string, actorOrUid: string | ProductActor) {
  const existing = await dataStore.findProductById(productId);
  if (!existing) throw Object.assign(new Error('Product not found.'), { statusCode: 404 });

  const actor: ProductActor =
    typeof actorOrUid === 'string'
      ? (await dataStore.findUserByUid(actorOrUid)) || { uid: actorOrUid, email: '', role: 'user' }
      : actorOrUid;

  const parentApp = await dataStore.findApplicationById(existing.appId);
  const authorized = parentApp
    ? canUserManageAppProducts(parentApp, actor)
    : existing.ownerUid === actor.uid;

  if (!authorized) {
    throw Object.assign(new Error('You do not own this product or have manager authorization.'), {
      statusCode: 403,
    });
  }

  await dataStore.deleteProduct(productId);
  return sanitizeProductForDeveloper(existing);
}

export async function listPublicCatalogProducts(options: {
  clientId?: string;
  category?: string;
  q?: string;
}) {
  const clientId = options.clientId?.trim();
  if (clientId) {
    const app = await dataStore.findApplicationByClientId(clientId);
    if (!app) {
      throw Object.assign(new Error('Application not found for clientId.'), { statusCode: 404 });
    }
    if (app.status !== 'active') {
      throw Object.assign(new Error('Application is currently revoked.'), { statusCode: 403 });
    }
  }

  let items = await dataStore.listPublishedProducts(clientId);
  if (options.category && options.category.trim() && options.category.trim().toLowerCase() !== 'all') {
    const cat = options.category.trim().toLowerCase();
    items = items.filter((p) => p.category.toLowerCase() === cat);
  }
  if (options.q && options.q.trim()) {
    const query = options.q.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(query) ||
        p.subtitle.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query)
    );
  }

  return items.map(sanitizeProductForPublic);
}

export async function getPublicCatalogProductById(productId: string) {
  const product = await dataStore.findProductById(productId);
  if (!product || product.status !== 'published') {
    throw Object.assign(new Error('Product not found.'), { statusCode: 404 });
  }
  const app = await dataStore.findApplicationById(product.appId);
  if (app && app.status !== 'active') {
    throw Object.assign(new Error('Parent application is currently revoked.'), { statusCode: 403 });
  }
  return sanitizeProductForPublic(product);
}
