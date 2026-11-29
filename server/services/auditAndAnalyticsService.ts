import crypto from 'node:crypto';
import { dataStore } from '../repositories/dataStore.ts';

export async function recordAuditEvent(params: {
  actorUid: string;
  appId?: string | null;
  eventType: string;
  outcome: 'success' | 'failure' | 'blocked';
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
}) {
  await dataStore.addAuditLog({
    logId: `log_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: params.actorUid,
    appId: params.appId || null,
    eventType: params.eventType,
    outcome: params.outcome,
    ipAddress: params.ipAddress || '',
    userAgent: params.userAgent || '',
    details: params.details || {},
    createdAt: new Date().toISOString(),
  });
}

export async function recordApiUsage(params: {
  appId?: string;
  ownerUid?: string | null;
  endpoint: string;
  method: string;
  statusCode: number;
  latencyMs: number;
}) {
  await dataStore.addUsageMetric({
    metricId: `met_${crypto.randomBytes(8).toString('hex')}`,
    appId: params.appId || 'platform',
    ownerUid: params.ownerUid || null,
    endpoint: params.endpoint,
    method: params.method,
    statusCode: params.statusCode,
    latencyMs: params.latencyMs,
    createdAt: new Date().toISOString(),
  });
}

export async function getUsageAnalyticsSummary(ownerUid?: string) {
  const metrics = await dataStore.listUsageMetrics(ownerUid, 300);
  const totalRequests = metrics.length;
  const successCount = metrics.filter((m) => m.statusCode < 400).length;
  const errorCount = metrics.filter((m) => m.statusCode >= 400).length;
  const avgLatencyMs =
    totalRequests > 0
      ? Math.round(metrics.reduce((acc, m) => acc + m.latencyMs, 0) / totalRequests)
      : 0;

  const endpointMap = new Map<string, { endpoint: string; count: number; errors: number; totalLatency: number }>();
  for (const m of metrics) {
    const key = `${m.method} ${m.endpoint}`;
    const entry = endpointMap.get(key) || {
      endpoint: key,
      count: 0,
      errors: 0,
      totalLatency: 0,
    };
    entry.count += 1;
    if (m.statusCode >= 400) entry.errors += 1;
    entry.totalLatency += m.latencyMs;
    endpointMap.set(key, entry);
  }

  const byEndpoint = Array.from(endpointMap.values())
    .map((e) => ({
      endpoint: e.endpoint,
      count: e.count,
      errors: e.errors,
      avgLatencyMs: Math.round(e.totalLatency / e.count),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    totalRequests,
    successCount,
    errorCount,
    successRate: totalRequests > 0 ? Number(((successCount / totalRequests) * 100).toFixed(1)) : 100,
    avgLatencyMs,
    byEndpoint,
    recentRequests: metrics.slice(0, 25),
  };
}
