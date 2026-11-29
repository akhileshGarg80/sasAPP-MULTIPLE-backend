import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import {
  activateDeveloperApiKey,
  createDeveloperApiKey,
  revokeDeveloperApiKey,
  sanitizeApiKey,
} from '../services/apiKeyService.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';

export async function listApiKeys(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const keys = await dataStore.listApiKeysByOwner(req.authUser.uid);
  res.json({ apiKeys: keys.map(sanitizeApiKey) });
}

export async function createApiKey(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const result = await createDeveloperApiKey({
      ownerUid: req.authUser.uid,
      appId: req.body.appId,
      name: req.body.name,
      scopes: req.body.scopes,
    });
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: result.apiKey.appId,
      eventType: 'api_key.created',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { keyId: result.apiKey.keyId, name: result.apiKey.name },
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to create API key.',
      code: 'api_key_create_failed',
    });
  }
}

export async function deleteApiKey(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const revoked = await revokeDeveloperApiKey(String(req.params.id), req.authUser.uid);
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: revoked.appId,
      eventType: 'api_key.revoked',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { keyId: revoked.keyId },
    });
    res.json({ apiKey: revoked });
  } catch (err: any) {
    res.status(err?.statusCode || 404).json({
      error: err?.message || 'API key not found.',
      code: 'api_key_not_found',
    });
  }
}

export async function activateApiKey(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const activated = await activateDeveloperApiKey(String(req.params.id), req.authUser.uid);
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: activated.appId,
      eventType: 'api_key.activated',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { keyId: activated.keyId },
    });
    res.json({ apiKey: activated });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to activate API key.',
      code: 'api_key_activate_failed',
    });
  }
}
