import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import {
  activateDeveloperApplication,
  createDeveloperApplication,
  revokeDeveloperApplication,
  rotateApplicationSecret,
  sanitizeApplicationForClient,
  updateDeveloperApplication,
} from '../services/applicationService.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';

export async function listApplications(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const apps = await dataStore.listApplicationsByOwner(req.authUser.uid);
  res.json({
    applications: apps.map(sanitizeApplicationForClient),
  });
}

export async function createApplication(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  try {
    const result = await createDeveloperApplication({
      ownerUid: req.authUser.uid,
      ...req.body,
    });

    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: result.application.appId,
      eventType: 'application.created',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { name: result.application.name, clientId: result.application.clientId },
    });

    res.status(201).json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to create application.',
      code: 'application_create_failed',
    });
  }
}

export async function updateApplication(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const updated = await updateDeveloperApplication(
      String(req.params.id),
      req.authUser.uid,
      req.body
    );
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: updated.appId,
      eventType: 'application.updated',
      outcome: 'success',
      ipAddress: req.ip || '',
    });
    res.json({ application: updated });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to update application.',
      code: 'application_update_failed',
    });
  }
}

export async function rotateSecret(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const result = await rotateApplicationSecret(String(req.params.id), req.authUser.uid);
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: result.application.appId,
      eventType: 'application.secret_rotated',
      outcome: 'success',
      ipAddress: req.ip || '',
    });
    res.json(result);
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to rotate client secret.',
      code: 'secret_rotation_failed',
    });
  }
}

export async function revokeApplication(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const revoked = await revokeDeveloperApplication(String(req.params.id), req.authUser.uid);
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: revoked.appId,
      eventType: 'application.revoked',
      outcome: 'success',
      ipAddress: req.ip || '',
    });
    res.json({ application: revoked });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to revoke application.',
      code: 'application_revoke_failed',
    });
  }
}

export async function activateApplication(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  try {
    const activated = await activateDeveloperApplication(String(req.params.id), req.authUser.uid);
    await recordAuditEvent({
      actorUid: req.authUser.uid,
      appId: activated.appId,
      eventType: 'application.activated',
      outcome: 'success',
      ipAddress: req.ip || '',
    });
    res.json({ application: activated });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Failed to activate application.',
      code: 'application_activate_failed',
    });
  }
}
