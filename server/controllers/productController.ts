import type { Request, Response } from 'express';
import { env } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';
import {
  createDeveloperProduct,
  deleteDeveloperProduct,
  getPublicCatalogProductById,
  listPublicCatalogProducts,
  sanitizeProductForDeveloper,
  updateDeveloperProduct,
  uploadImageToImgBB,
} from '../services/productService.ts';

export function getImgbbUploadStatus(_req: AuthenticatedRequest, res: Response): void {
  res.json({
    configured: Boolean(env.imgbbApiKey),
  });
}

export async function uploadProductImageToImgbb(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const uploaded = await uploadImageToImgBB({
      imageBase64: req.body.imageBase64,
      name: req.body.name,
    });
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      eventType: 'product.image_uploaded',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { imageId: uploaded.imageId, url: uploaded.url, provider: 'imgbb' },
    });
    res.status(201).json({ image: uploaded });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Image upload failed.',
      code: 'imgbb_upload_failed',
    });
  }
}

export async function listProducts(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const appId = typeof req.query.appId === 'string' ? req.query.appId.trim() : undefined;
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : undefined;
  let products = await dataStore.listProductsByOwner(req.authUser.uid, appId || undefined);
  if (clientId) {
    products = products.filter((p) => p.clientId === clientId);
  }
  res.json({
    products: products.map(sanitizeProductForDeveloper),
  });
}

export async function createProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const product = await createDeveloperProduct({
      ownerUid: req.authUser.uid,
      ...req.body,
      clientId: req.body.clientId || req.oidcClientId,
    });
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: product.appId,
      eventType: 'product.created',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { productId: product.productId, title: product.title, imageCount: product.images.length },
    });
    res.status(201).json({ product });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to create product.',
      code: 'product_create_failed',
    });
  }
}

export async function updateProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const product = await updateDeveloperProduct(
      String(req.params.id),
      req.authUser.uid,
      req.body
    );
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: product.appId,
      eventType: 'product.updated',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { productId: product.productId, imageCount: product.images.length },
    });
    res.json({ product });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to update product.',
      code: 'product_update_failed',
    });
  }
}

export async function deleteProduct(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const deleted = await deleteDeveloperProduct(String(req.params.id), req.authUser.uid);
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: deleted.appId,
      eventType: 'product.deleted',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { productId: deleted.productId },
    });
    res.json({ ok: true, product: deleted });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to delete product.',
      code: 'product_delete_failed',
    });
  }
}

export async function listPublicCatalogProductsHandler(req: Request, res: Response): Promise<void> {
  try {
    const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const products = await listPublicCatalogProducts({ clientId, category, q });
    res.json({
      products,
      total: products.length,
    });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Unable to load products.',
      code: 'public_products_error',
    });
  }
}

export async function getPublicCatalogProductHandler(req: Request, res: Response): Promise<void> {
  try {
    const product = await getPublicCatalogProductById(String(req.params.id));
    res.json({ product });
  } catch (err: any) {
    res.status(err?.statusCode || 404).json({
      error: err?.message || 'Product not found.',
      code: 'product_not_found',
    });
  }
}
