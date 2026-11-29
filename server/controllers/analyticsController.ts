import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { getUsageAnalyticsSummary } from '../services/auditAndAnalyticsService.ts';

export async function getUsageAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const summary = await getUsageAnalyticsSummary(req.authUser.uid);
  res.json(summary);
}

export async function getAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const limit = Math.min(Number(req.query.limit || 50), 100);
  const logs = await dataStore.listAuditLogs(req.authUser.uid, limit);
  res.json({ logs });
}
