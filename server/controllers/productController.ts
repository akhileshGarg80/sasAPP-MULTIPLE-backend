import type { Request, Response } from 'express';
import { env } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';
import {
  canUserManageAppProducts,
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
    const requestedClientId =
      typeof req.body.clientId === 'string' && req.body.clientId.trim()
        ? req.body.clientId.trim()
        : req.oidcClientId;
    const requestedAppId =
      typeof req.body.appId === 'string' && req.body.appId.trim() ? req.body.appId.trim() : undefined;

    if (requestedClientId || requestedAppId) {
      const app = requestedAppId
        ? await dataStore.findApplicationById(requestedAppId)
        : await dataStore.findApplicationByClientId(requestedClientId!);
      if (!app) {
        res.status(404).json({ error: 'Application not found.', code: 'app_not_found' });
        return;
      }
      if (app.status !== 'active') {
        res.status(403).json({ error: 'Application is revoked.', code: 'app_revoked' });
        return;
      }
      if (!canUserManageAppProducts(app, req.authUser)) {
        res.status(403).json({
          error: `Access denied for ${req.authUser.email}. Your Gmail is not authorized to upload images for "${app.name}".`,
          code: 'manager_email_not_authorized',
        });
        return;
      }
    } else if (req.authUser.role !== 'developer' && req.authUser.role !== 'admin') {
      const managedApps = await dataStore.listApplicationsManagedByUser(
        req.authUser.uid,
        req.authUser.email
      );
      if (!managedApps.some((a) => a.status === 'active')) {
        res.status(403).json({
          error: 'Developer role or authorized manager Gmail required to upload images.',
          code: 'manager_email_not_authorized',
        });
        return;
      }
    }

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

  if (clientId || appId) {
    const app = appId
      ? await dataStore.findApplicationById(appId)
      : await dataStore.findApplicationByClientId(clientId!);
    if (!app) {
      res.status(404).json({ error: 'Application not found.', code: 'app_not_found' });
      return;
    }
    if (app.status !== 'active') {
      res.status(403).json({ error: 'Application is currently revoked.', code: 'app_revoked' });
      return;
    }
    if (!canUserManageAppProducts(app, req.authUser)) {
      res.status(403).json({
        error: `Access denied for ${req.authUser.email}. Your Gmail is not in the authorized seller list for "${app.name}".`,
        code: 'manager_email_not_authorized',
      });
      return;
    }

    const products = await dataStore.listProductsByAppIds([app.appId]);
    res.json({
      products: products.map(sanitizeProductForDeveloper),
      canManage: true,
      appName: app.name,
      websiteUrl: app.websiteUrl,
      managerPortalUrl: app.managerPortalUrl || '',
    });
    return;
  }

  if (req.authUser.role !== 'developer' && req.authUser.role !== 'admin') {
    const managedApps = await dataStore.listApplicationsManagedByUser(
      req.authUser.uid,
      req.authUser.email
    );
    if (managedApps.length === 0) {
      res.status(403).json({
        error: 'Developer role or authorized manager Gmail required.',
        code: 'manager_email_not_authorized',
      });
      return;
    }
    const products = await dataStore.listProductsByAppIds(managedApps.map((a) => a.appId));
    res.json({ products: products.map(sanitizeProductForDeveloper) });
    return;
  }

  const managedApps = await dataStore.listApplicationsManagedByUser(
    req.authUser.uid,
    req.authUser.email
  );
  const byApp = await dataStore.listProductsByAppIds(managedApps.map((a) => a.appId));
  const byOwner = await dataStore.listProductsByOwner(req.authUser.uid);
  const deduped = new Map(byApp.map((p) => [p.productId, p]));
  byOwner.forEach((p) => deduped.set(p.productId, p));

  const sorted = Array.from(deduped.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({
    products: sorted.map(sanitizeProductForDeveloper),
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
      actorUser: req.authUser,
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
      req.authUser,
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
    const deleted = await deleteDeveloperProduct(String(req.params.id), req.authUser);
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
