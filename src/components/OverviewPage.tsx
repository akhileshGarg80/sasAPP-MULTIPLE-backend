import React from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, Terminal } from 'lucide-react';
import type { NavTab } from './TopNav.tsx';
import type { UserProfile } from '../types/platform.ts';

interface OverviewPageProps {
  user: UserProfile | null;
  storageMode: 'mongodb' | 'memory';
  onNavigate: (tab: NavTab) => void;
}

const CORE_MODULES = [
  {
    index: '01',
    title: 'Central Authentication Service',
    summary:
      'Firebase-backed Email/Password and Google authentication with email verification, password reset, and brute-force lockout protection.',
  },
  {
    index: '02',
    title: 'OAuth 2.0 & OIDC Provider',
    summary:
      'Standards-compliant Authorization Code + PKCE (S256), RS256 ID Tokens, JWKS key discovery, refresh token rotation, and RFC 7009 revocation.',
  },
  {
    index: '03',
    title: 'Developer Console & Credentials',
    summary:
      'Register external websites, enforce strict redirect URI allowlists, rotate hashed client secrets, and manage scoped API keys.',
  },
  {
    index: '04',
    title: 'API Gateway & Telemetry',
    summary:
      'Versioned REST endpoints with Zod payload validation, NoSQL operator guards, sliding-window rate limiting, and audit logs.',
  },
];

const EXPANSION_MODULES = [
  'Payment as a Service',
  'Notification as a Service',
  'File Upload as a Service',
  'Enterprise SAML / SSO',
  'Multi-Tenant Organizations',
  'Multi-Factor Authentication',
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ user, storageMode, onNavigate }) => {
  return (
    <main className="max-w-7xl mx-auto px-6 py-12 space-y-16">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
          <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
            <span>OAuth 2.0 / OIDC Identity Provider</span>
            <span aria-hidden="true">·</span>
            <span>Firebase Authentication</span>
            <span aria-hidden="true">·</span>
            <span>{storageMode === 'mongodb' ? 'MongoDB Atlas Connected' : 'Local Runtime Store'}</span>
          </div>

          <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
            Centralized Authentication &amp; API Platform for Every App You Build.
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
            Build Once. Integrate Anywhere. Manage Centrally. Scale Independently. Register your external
            websites, issue OAuth 2.0 Authorization Codes with PKCE, verify RS256 ID Tokens via JWKS,
            and manage user sessions from one unified control plane.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onNavigate(user ? 'console' : 'auth')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{user ? 'Open Developer Console' : 'Sign In to Developer Console'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-slate-600" />
              <span>Run Live OAuth Playground</span>
            </button>
          </div>
        </div>

        {/* Single-elevation technical sequence preview */}
        <div className="lg:col-span-5 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-medium text-slate-300">External App Integration Sequence</span>
              <span className="font-mono text-xs text-slate-400">RFC 6749 + RFC 7636</span>
            </div>
            <pre className="font-mono text-xs leading-relaxed text-slate-200 overflow-x-auto">
{`1. MyWebsite -> VanguardAuth /oauth/authorize
   ?client_id=cid_...
   &redirect_uri=https://mywebsite.app/callback
   &response_type=code
   &code_challenge=...&code_challenge_method=S256

2. User authenticates via Email or Google
   -> VanguardAuth validates & issues 1-time code

3. MyWebsite Backend -> POST /api/v1/oauth/token
   { grant_type: "authorization_code", code, code_verifier }
   <- { access_token, id_token (RS256), refresh_token }`}
            </pre>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Discovery: /.well-known/openid-configuration</span>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
            >
              Explore OpenAPI Docs
            </button>
          </div>
        </div>
      </section>

      {/* Key Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 bg-white border border-slate-200 rounded-xl p-6">
        <div>
          <div className="text-xs font-medium text-slate-500">Token Signing</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">RS256 JWKS</div>
          <div className="mt-1 text-xs text-slate-500">Asymmetric OIDC ID &amp; Access JWTs</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">Flow Standard</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">PKCE S256</div>
          <div className="mt-1 text-xs text-slate-500">State, Nonce &amp; Redirect Validation</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">Token Security</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">Family Rotation</div>
          <div className="mt-1 text-xs text-slate-500">Automatic replay detection &amp; revocation</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">API Gateway</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">OpenAPI 3.1</div>
          <div className="mt-1 text-xs text-slate-500">Versioned /api/v1 endpoints &amp; Swagger</div>
        </div>
      </section>

      {/* Core Platform Capabilities */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Modular Architecture Built for Reuse
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every service is cleanly separated with strict contracts, input validation, and audit telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('architecture')}
            className="text-sm font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
          >
            View Database Schemas &amp; Modules
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {CORE_MODULES.map((mod) => (
            <div key={mod.index} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <div className="text-xs font-mono font-medium text-slate-400 tabular-nums">
                {mod.index}.
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900">{mod.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{mod.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Future Expansion Readiness */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>Extensible Service Mesh</span>
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Ready for Multi-Service Platform Expansion
          </h2>
          <p className="text-sm text-slate-600">
            Shared OIDC tokens, scoped API keys, and tenant application IDs let future microservices plug
            directly into VanguardAuth without duplicating identity logic.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm text-slate-700 shrink-0">
          {EXPANSION_MODULES.map((item) => (
            <div key={item} className="flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="whitespace-nowrap">{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <KeyRound className="w-3.5 h-3.5 text-slate-400" />
          <span>VanguardAuth Centralized Identity &amp; API Platform</span>
        </div>
        <div className="flex items-center gap-6">
          <a href="/.well-known/openid-configuration" target="_blank" rel="noreferrer" className="hover:text-slate-900">
            OpenID Discovery
          </a>
          <a href="/.well-known/jwks.json" target="_blank" rel="noreferrer" className="hover:text-slate-900">
            JWKS Public Keys
          </a>
          <a href="/api/docs" target="_blank" rel="noreferrer" className="hover:text-slate-900">
            Swagger UI
          </a>
        </div>
      </footer>
    </main>
  );
};
