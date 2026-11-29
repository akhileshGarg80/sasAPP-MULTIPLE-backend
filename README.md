# VanguardAuth — Centralized Authentication & API Platform

Build Once. Integrate Anywhere. Manage Centrally. Scale Independently.

## Architecture Overview
VanguardAuth is a modular Auth-as-a-Service (AaaS) and OAuth 2.0 / OpenID Connect provider built with React, TypeScript, Express, Firebase Authentication, `jose` (RS256 JWT + JWKS), and Mongoose schemas for MongoDB Atlas.

### Directory Structure
- `server.ts` — Express + Vite full-stack server entrypoint (port 3000)
- `server/app.ts` — API Gateway, Helmet headers, CORS allowlist, OpenID Discovery, JWKS, and Swagger UI (`/api/docs`)
- `server/config/env.ts` — Environment and `firebase-applet-config.json` loader
- `server/models/schemas.ts` — Mongoose schemas (`UserProfile`, `Application`, `ApiKey`, `OAuthCode`, `RefreshToken`, `Session`, `AuditLog`, `ApiUsageMetric`)
- `server/repositories/dataStore.ts` — Repository layer supporting MongoDB Atlas (`MONGODB_URI`) and zero-config runtime fallback
- `server/services/` — Modular business logic (`firebaseAuthService`, `oidcTokenService`, `applicationService`, `apiKeyService`, `rateLimitService`, `auditAndAnalyticsService`, `openApiService`)
- `server/middleware/` — Auth/RBAC (`requireAuth`, `requireDeveloperRole`), Zod validation + NoSQL operator guard, rate limiting, CORS allowlist
- `server/controllers/` & `server/routes/v1/` — Versioned REST & OAuth 2.0 endpoints (`/api/v1/*`)
- `src/` — Central Hosted Login & OAuth Consent Portal, Account Security Portal, Developer Console, Live External Website Simulator, OpenAPI Explorer, and Architecture Blueprint
- `tests/` — Automated Vitest + Supertest integration and security test suites

## Setup & Deployment
1. Configure Firebase Auth providers in the Firebase Console:
   - Google Sign-In is provisioned automatically.
   - To enable Email & Password registration/login, open **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.
2. Optional MongoDB Atlas persistence:
   - Set `MONGODB_URI` in your environment secrets to connect Mongoose to MongoDB Atlas.
   - Without `MONGODB_URI`, the server runs cleanly using its built-in runtime store.
3. Run tests and build:
   ```bash
   npm test
   npm run lint
   npm run build
   npm start
   ```
