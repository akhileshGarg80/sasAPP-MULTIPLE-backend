import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { env } from '../config/env.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordApiUsage } from '../services/auditAndAnalyticsService.ts';
import { checkSlidingRateLimit } from '../services/rateLimitService.ts';

export const securityHeadersMiddleware = helmet({
  contentSecurityPolicy: false,
  frameguard: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  referrerPolicy: { policy: 'no-referrer' },
});

export function createCorsMiddleware() {
  return cors({
    origin: async (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const registeredOrigins = await dataStore.listAllCorsOrigins();
      const allowlist = new Set<string>([
        env.appUrl,
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        ...env.corsAllowedOrigins,
        ...registeredOrigins,
      ]);

      try {
        const appHost = new URL(env.appUrl).origin;
        allowlist.add(appHost);
      } catch {
        // Ignore malformed APP_URL
      }

      if (allowlist.has(origin) || origin.endsWith('.run.app')) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not on the CORS allowlist.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'X-Requested-With'],
  });
}

export function rateLimitMiddleware(maxRequests = env.rateLimitMax, windowMs = env.rateLimitWindowMs) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl}${req.path}`;
    const result = checkSlidingRateLimit(key, maxRequests, windowMs);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));

    if (!result.allowed) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please slow down and retry later.',
        code: 'rate_limit_exceeded',
      });
      return;
    }
    next();
  };
}

export function apiUsageTelemetryMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api/v1')) {
    next();
    return;
  }

  const start = Date.now();
  res.on('finish', () => {
    const latencyMs = Date.now() - start;
    const anyReq = req as Request & { authUser?: { uid: string }; apiKeyAppId?: string };
    void recordApiUsage({
      appId: anyReq.apiKeyAppId || 'platform',
      ownerUid: anyReq.authUser?.uid || null,
      endpoint: req.path,
      method: req.method,
      statusCode: res.statusCode,
      latencyMs,
    });
  });
  next();
}
