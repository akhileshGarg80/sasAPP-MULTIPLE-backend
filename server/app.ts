import express, { type NextFunction, type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { jwksEndpoint, openIdDiscovery } from './controllers/oauthController.ts';
import {
  apiUsageTelemetryMiddleware,
  createCorsMiddleware,
  rateLimitMiddleware,
  securityHeadersMiddleware,
} from './middleware/securityMiddleware.ts';
import { sanitizeNoSqlPayload } from './middleware/validateMiddleware.ts';
import v1Router from './routes/v1/index.ts';
import { buildOpenApiSpec } from './services/openApiService.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Global security & telemetry layers
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));
  app.use(sanitizeNoSqlPayload);
  app.use(apiUsageTelemetryMiddleware);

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
