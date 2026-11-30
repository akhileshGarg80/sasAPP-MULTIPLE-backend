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

const PUBLIC_OAUTH_CORS_PATHS = new Set([
  '/api/v1/oauth/token',
  '/api/v1/tokens/refresh',
  '/api/v1/oauth/userinfo',
  '/api/v1/oauth/revoke',
  '/.well-known/openid-configuration',
  '/.well-known/jwks.json',
]);

export function createCorsMiddleware() {
  return cors(async (req, callback) => {
    const origin = req.headers.origin;
    if (!origin) {
      callback(null, { origin: true, credentials: true });
      return;
    }

    try {
      const originUrl = new URL(origin);
      const forwardedHost = (req.headers['x-forwarded-host'] as string) || (req.headers.host as string) || '';
      const requestHost = forwardedHost.split(',')[0].trim();

      // Always allow same-origin requests on any deployed domain (Render, Cloud Run, custom domain)
      if (requestHost && originUrl.host === requestHost) {
        callback(null, {
          origin: true,
          credentials: true,
          methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'X-Requested-With'],
        });
        return;
      }

      // Stateless OAuth/OIDC token exchange, userinfo, revoke, and discovery endpoints
      // authenticate via PKCE/code/Bearer token (not cookies), so external static HTML pages
      // hosted anywhere can complete PKCE exchange once they hold a valid code.
      const expressReq = req as Request;
      const reqPath = expressReq.path || (expressReq.url || '').split('?')[0];
      if (
        (originUrl.protocol === 'https:' || originUrl.protocol === 'http:') &&
        (PUBLIC_OAUTH_CORS_PATHS.has(reqPath) ||
          reqPath.startsWith('/api/v1/oauth/client/') ||
          reqPath.startsWith('/api/v1/public/'))
      ) {
        callback(null, {
          origin: true,
          credentials: false,
          methods: ['GET', 'POST', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
        });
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
        allowlist.add(new URL(env.appUrl).origin);
      } catch {
        // Ignore malformed APP_URL
      }

      if (allowlist.has(origin) || origin.endsWith('.run.app')) {
        callback(null, {
          origin: true,
          credentials: true,
          methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'X-Requested-With'],
        });
        return;
      }

      callback(new Error(`Origin ${origin} is not on the CORS allowlist.`));
    } catch {
      callback(new Error('Invalid Origin header.'));
    }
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
