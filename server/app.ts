import express, { type NextFunction, type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { firebaseConfig } from './config/env.ts';
import { jwksEndpoint, openIdDiscovery } from './controllers/oauthController.ts';
import { proxyOsmTileHandler } from './controllers/mapController.ts';
import {
  servePublishedSiteBySlug,
  subdomainSiteMiddleware,
} from './controllers/siteController.ts';
import {
  apiUsageTelemetryMiddleware,
  createCorsMiddleware,
  rateLimitMiddleware,
  securityHeadersMiddleware,
} from './middleware/securityMiddleware.ts';
import { sanitizeNoSqlPayload } from './middleware/validateMiddleware.ts';
import v1Router from './routes/v1/index.ts';
import { buildOpenApiSpec } from './services/openApiService.ts';

async function proxyFirebaseAuthHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const firebaseOrigin = `https://${firebaseConfig.projectId}.firebaseapp.com`;
    const targetUrl = new URL(req.originalUrl, firebaseOrigin);
    const forwardHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (!v || k === 'host' || k === 'connection' || k === 'content-length') continue;
      forwardHeaders[k] = Array.isArray(v) ? v.join(', ') : v;
    }

    const chunks: Buffer[] = [];
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      await new Promise<void>((resolve, reject) => {
        req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        req.on('end', () => resolve());
        req.on('error', reject);
      });
    }

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
      redirect: 'manual',
    });

    res.status(upstream.status);
    upstream.headers.forEach((value, key) => {
      if (key === 'content-encoding' || key === 'transfer-encoding' || key === 'content-length') return;
      res.setHeader(key, value);
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (err) {
    next(err);
  }
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Firebase Auth handler reverse proxy (enables custom authDomain on Render while keeping AI Studio intact)
  app.use(['/__/auth', '/__/firebase'], proxyFirebaseAuthHandler);

  // Global security & telemetry layers
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware());
  app.get('/api/v1/public/maps/tiles/:z/:x/:y', proxyOsmTileHandler);
  app.use('/api/v1/uploads/imgbb', express.json({ limit: '12mb' }));
  app.use('/api/v1/sites', express.json({ limit: '1500kb' }));
  app.use('/api/v1/maps', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));
  app.use(sanitizeNoSqlPayload);
  app.use(apiUsageTelemetryMiddleware);

  // Automatic Subdomain & Instant Live HTML Hosting
  app.get('/sites/:slug', servePublishedSiteBySlug);
  app.get('/s/:slug', servePublishedSiteBySlug);
  app.use(subdomainSiteMiddleware);

  // OIDC Discovery & JWKS (Root standard paths)
  app.get('/.well-known/openid-configuration', openIdDiscovery);
  app.get('/.well-known/jwks.json', jwksEndpoint);

  // Interactive Swagger UI
  app.use(
    '/api/docs',
    swaggerUi.serve,
    (req: Request, res: Response, next: NextFunction) => {
      const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
      const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
      const baseUrl = `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}`;
      return swaggerUi.setup(buildOpenApiSpec(baseUrl))(req, res, next);
    }
  );

  // Versioned API Gateway
  app.use('/api/v1', rateLimitMiddleware(), v1Router);

  // Centralized error handler
  app.use((err: Error & { statusCode?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.statusCode || 500;
    const message = status >= 500 ? 'Internal server error.' : err.message;
    res.status(status).json({ error: message, code: 'server_error' });
  });

  return app;
}
