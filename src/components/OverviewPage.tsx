import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Package,
  Terminal,
} from 'lucide-react';
import type { ConsoleSection, NavTab } from './TopNav.tsx';
import type { UserProfile } from '../types/platform.ts';

interface OverviewPageProps {
  user: UserProfile | null;
  storageMode: 'mongodb' | 'memory';
  onNavigate: (tab: NavTab, section?: ConsoleSection) => void;
}

const PUBLIC_RENDER_URL = 'https://sasapp-multiple-backend.onrender.com';

const WORKFLOW_STEPS: Array<{
  index: string;
  title: string;
  summary: string;
  cta: string;
  tab: NavTab;
  section?: ConsoleSection;
}> = [
  {
    index: '01',
    title: 'Register App & Get Client ID',
    summary:
      'Create an application for any website to issue an isolated Client ID, hashed Client Secret, PKCE OAuth 2.0 flow, and per-app CORS allowlist.',
    cta: 'Open Applications',
    tab: 'console',
    section: 'applications',
  },
  {
    index: '02',
    title: 'Manage Products, ImgBB & Seller Gmails',
    summary:
      'Upload multi-angle product photos straight to ImgBB and assign authorized Seller Gmails so only approved collaborators can add or edit items.',
    cta: 'Open Products & 2 HTML Sites',
    tab: 'console',
    section: 'products',
  },
  {
    index: '03',
    title: 'Publish HTML & Subdomains Instantly',
    summary:
      'Paste custom HTML or deploy your Storefront, Seller Admin, or OAuth Login page in one click to receive instant live URLs and automatic subdomains.',
    cta: 'Publish HTML & Subdomains',
    tab: 'console',
    section: 'sites',
  },
  {
    index: '04',
    title: 'Copy Every API & Deploy Anywhere',
    summary:
      'Use copy-ready REST URLs, cURL commands, JS fetch snippets, and JWKS verification guides across Vercel, Render, Netlify, or mobile apps.',
    cta: 'Open API Reference',
    tab: 'docs',
  },
];

const EXPANSION_MODULES = [
  'OAuth 2.0 + PKCE (S256)',
  'Public Catalog JSON API',
  'Multi-Gmail Seller RBAC',
  'ImgBB Multi-Image Proxy',
  'Instant HTML & Subdomain Host',
  'OpenAPI 3.1 + Live Tester',
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ user, storageMode, onNavigate }) => {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : PUBLIC_RENDER_URL;
  const [serverMode, setServerMode] = useState<'render' | 'origin'>(
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-')
      ? 'render'
      : 'origin'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const baseUrl = serverMode === 'render' ? PUBLIC_RENDER_URL : currentOrigin;

  const quickEndpoints = [
    {
      id: 'authorize',
      label: 'OIDC Authorize Login Page',
      method: 'GET',
      url: `${baseUrl}/oauth/authorize?client_id=YOUR_CLIENT_ID&redirect_uri=https://your-site.com/&response_type=code`,
    },
    {
      id: 'token',
      label: 'Exchange Code for RS256 Tokens',
      method: 'POST',
      url: `${baseUrl}/api/v1/oauth/token`,
    },
    {
      id: 'public-products',
      label: 'Public Storefront Products Feed',
      method: 'GET',
      url: `${baseUrl}/api/v1/public/products?clientId=YOUR_CLIENT_ID`,
    },
    {
      id: 'seller-products',
      label: 'Seller Admin Add / Edit Products',
      method: 'POST',
      url: `${baseUrl}/api/v1/products`,
    },
    {
      id: 'imgbb',
      label: 'Multi-Image ImgBB Upload Proxy',
      method: 'POST',
      url: `${baseUrl}/api/v1/uploads/imgbb`,
    },
    {
      id: 'sites',
      label: 'Publish HTML & Subdomain API',
      method: 'POST',
      url: `${baseUrl}/api/v1/sites`,
    },
  ];

  const handleCopy = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <main className="max-w-7xl mx-auto px-6 py-10 space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          <div className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-2">
            <span>OAuth 2.0 / OIDC Identity Provider</span>
            <span aria-hidden="true">·</span>
            <span>Multi-App Product Catalog &amp; ImgBB</span>
            <span aria-hidden="true">·</span>
            <span>Instant HTML &amp; Subdomain Hosting</span>
            <span aria-hidden="true">·</span>
            <span>{storageMode === 'mongodb' ? 'MongoDB Connected' : 'Local Store Ready'}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
            One Control Plane for Auth, Products, Seller Gmails &amp; Live HTML Hosting.
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
            Create external applications, authorize specific Seller Gmail accounts to manage ImgBB
            product galleries, publish standalone HTML sites with instant live URLs and subdomains,
            and copy ready-to-run APIs for any external frontend.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate(user ? 'console' : 'auth', 'applications')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{user ? 'Open Developer Console' : 'Sign In to Developer Console'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-4 h-4 text-slate-600" />
              <span>View &amp; Copy All APIs</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={() => onNavigate('console', 'sites')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-4 h-4 text-slate-600" />
                <span>Publish HTML Site</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Interactive Quick-Copy Endpoints Panel */}
        <div className="lg:col-span-5 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-xs font-semibold text-white">Quick-Copy Platform APIs</div>
              <div className="text-[11px] text-slate-400">
                Select target backend and copy any endpoint URL
              </div>
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-800 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setServerMode('render')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  serverMode === 'render' ? 'bg-blue-600 text-white font-medium' : 'text-slate-300 hover:text-white'
                }`}
              >
                Render URL
              </button>
              <button
                type="button"
                onClick={() => setServerMode('origin')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  serverMode === 'origin' ? 'bg-blue-600 text-white font-medium' : 'text-slate-300 hover:text-white'
                }`}
              >
                This Origin
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {quickEndpoints.map((ep) => (
              <div
                key={ep.id}
                className="bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-blue-400">{ep.method}</span>
                    <span className="text-slate-300 truncate">{ep.label}</span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 truncate mt-0.5">{ep.url}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(ep.id, ep.url)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md cursor-pointer shrink-0"
                >
                  {copiedId === ep.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono truncate">Supabase: bqqhyogshdbgwnoovvwh</span>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer whitespace-nowrap"
            >
              Full API Reference →
            </button>
          </div>
        </div>
      </section>

      {/* Key Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 bg-white border border-slate-200 rounded-xl p-6">
        <div>
          <div className="text-xs font-medium text-slate-500">Token Signing</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            RS256 + PKCE
          </div>
          <div className="mt-1 text-xs text-slate-500">JWKS Discovery &amp; Code Flow</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">Seller Access Control</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            Multi-Gmail
          </div>
          <div className="mt-1 text-xs text-slate-500">Strict per-app seller email allowlist</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">Product Media</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            ImgBB CDN
          </div>
          <div className="mt-1 text-xs text-slate-500">Server-side proxy upload per product</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">HTML Publishing</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            /sites/:slug
          </div>
          <div className="mt-1 text-xs text-slate-500">Instant URLs, subdomains &amp; Supabase sync</div>
        </div>
      </section>

      {/* 4-Step End-to-End Platform Workflow */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Complete Platform Workflow
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Jump directly into any stage from creating apps to publishing live HTML storefronts and seller portals.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('playground')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
          >
            <Terminal className="w-4 h-4" />
            <span>Open OAuth Playground</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.index}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="text-xs font-mono font-medium text-slate-400 tabular-nums">
                  {step.index}.
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">{step.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.summary}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(step.tab, step.section)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <span>{step.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Platform Capabilities Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Layers className="w-4 h-4 text-blue-600" />
            <span>Production Architecture</span>
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Built for Multi-Site Backends &amp; External Storefronts
          </h2>
          <p className="text-sm text-slate-600">
            Keep Google OAuth, RS256 token verification, ImgBB secrets, multi-Gmail permissions,
            and published HTML hosting centralized on one backend so any external site works out of the box.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-sm text-slate-700 shrink-0">
          {EXPANSION_MODULES.map((item) => (
            <div key={item} className="flex items-center gap-2">
              {item.includes('HTML') ? (
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : item.includes('Catalog') ? (
                <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              <span className="whitespace-nowrap">{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <KeyRound className="w-3.5 h-3.5 text-slate-400" />
          <span>VanguardAuth Identity, Catalog &amp; HTML Subdomain Platform</span>
        </div>
        <div className="flex items-center gap-6">
          <a
            href="/.well-known/openid-configuration"
            target="_blank"
            rel="noreferrer"
            className="hover:text-slate-900"
          >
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
