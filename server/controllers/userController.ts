import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';

export async function getCurrentUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  res.json({ user: req.authUser });
}

export async function updateCurrentUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  const { displayName, role, preferences } = req.body as {
    displayName?: string;
    role?: 'user' | 'developer';
    preferences?: { theme?: 'light' | 'system'; securityAlerts?: boolean; mfaEnforced?: boolean };
  };

  // Prevent privilege escalation to admin via self-update
  const nextRole =
    role === 'developer' || role === 'user'
      ? req.authUser.role === 'admin'
        ? 'admin'
        : role
      : req.authUser.role;

  const updated = await dataStore.upsertUser({
    ...req.authUser,
    displayName: displayName?.trim() || req.authUser.displayName,
    role: nextRole,
    preferences: {
      theme: preferences?.theme || req.authUser.preferences.theme,
      securityAlerts:
        preferences?.securityAlerts !== undefined
          ? preferences.securityAlerts
          : req.authUser.preferences.securityAlerts,
      mfaEnforced:
        preferences?.mfaEnforced !== undefined
          ? preferences.mfaEnforced
          : req.authUser.preferences.mfaEnforced,
    },
    updatedAt: new Date().toISOString(),
  });

  await recordAuditEvent({
    actorUid: updated.uid,
    eventType: 'user.profile_updated',
    outcome: 'success',
    ipAddress: req.ip || '',
    details: { role: updated.role },
  });

  res.json({ user: updated });
}

export async function listUserSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const sessions = await dataStore.listSessionsByUid(req.authUser.uid);
  res.json({ sessions });
}

export async function revokeUserSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const sessionId = String(req.params.id || '');
  const revoked = await dataStore.revokeSession(sessionId, req.authUser.uid);
  if (!revoked) {
    res.status(404).json({ error: 'Session not found.', code: 'session_not_found' });
    return;
  }

  await recordAuditEvent({
    actorUid: req.authUser.uid,
    eventType: 'user.session_revoked',
    outcome: 'success',
    ipAddress: req.ip || '',
    details: { sessionId },
  });

  res.json({ ok: true, sessionId });
}
