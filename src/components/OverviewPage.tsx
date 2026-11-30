import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Globe,
  KeyRound,
  Layers,
  Lock,
  MapPin,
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

const PLATFORM_MODULES: Array<{
  index: string;
  title: string;
  summary: string;
  cta: string;
  tab: NavTab;
  section?: ConsoleSection;
  icon: 'apps' | 'products' | 'maps' | 'sites' | 'docs' | 'playground';
}> = [
  {
    index: '01',
    title: 'External Apps & Client IDs',
    summary:
      'Register unlimited external sites with isolated Client IDs, hashed Client Secrets, OAuth 2.0 + PKCE (S256), and strict CORS allowlists.',
    cta: 'Manage Applications',
    tab: 'console',
    section: 'applications',
    icon: 'apps',
  },
  {
    index: '02',
    title: 'Products, ImgBB & Seller Gmails',
    summary:
      'Host multi-image ImgBB product catalogs with public view-only storefronts and Gmail-restricted seller portals for authorized teammates.',
    cta: 'Open Products & 2 HTML Sites',
    tab: 'console',
    section: 'products',
    icon: 'products',
  },
  {
    index: '03',
    title: 'OpenStreetMap & localStorage Sync',
    summary:
      'Collect map pins + any custom JSON data from external sites. Auto-migrates existing localStorage first, then saves direct & serves a public map API.',
    cta: 'Open OpenStreetMap Studio',
    tab: 'console',
    section: 'maps',
    icon: 'maps',
  },
  {
    index: '04',
    title: 'Instant HTML & Subdomain Hosting',
    summary:
      'Paste or generate standalone HTML apps and publish immediately to live URLs (/sites/:slug) and automatic subdomains backed by Supabase.',
    cta: 'Publish HTML & Subdomains',
    tab: 'console',
    section: 'sites',
    icon: 'sites',
  },
  {
    index: '05',
    title: 'Copy-Ready REST APIs & Tester',
    summary:
      'Grab pre-filled URLs, cURL commands, JavaScript snippets, GeoJSON endpoints, and test live authenticated or public requests in browser.',
    cta: 'Open API Reference',
    tab: 'docs',
    icon: 'docs',
  },
  {
    index: '06',
    title: 'Interactive OAuth 2.0 Playground',
    summary:
      'Simulate real PKCE authorization redirects, RS256 ID token decoding, JWKS validation, and refresh token rotation step by step.',
    cta: 'Launch OAuth Playground',
    tab: 'playground',
    icon: 'playground',
  },
];

const EXPANSION_MODULES = [
  'OAuth 2.0 + PKCE (S256)',
  'OSM localStorage-First Sync',
  'Public GeoJSON & Map Feed',
  'Multi-Gmail Seller RBAC',
  'ImgBB Multi-Image Proxy',
  'Instant HTML & Subdomains',
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ user, storageMode, onNavigate }) => {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : PUBLIC_RENDER_URL;
  const [serverMode, setServerMode] = useState<'render' | 'origin'>(
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-')
      ? 'render'
      : 'origin'
  );
  const [panelTab, setPanelTab] = useState<'endpoints' | 'osm-sync' | 'osm-public'>('endpoints');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const baseUrl = serverMode === 'render' ? PUBLIC_RENDER_URL : currentOrigin;

  const quickEndpoints = [
    {
      id: 'osm-sync',
      label: 'OSM Sync (localStorage First → Direct)',
      method: 'POST',
      url: `${baseUrl}/api/v1/maps/locations/sync`,
    },
    {
      id: 'osm-public',
      label: 'Public OpenStreetMap Map & Custom Data',
      method: 'GET',
      url: `${baseUrl}/api/v1/public/maps/locations?clientId=YOUR_CLIENT_ID`,
    },
    {
      id: 'osm-geojson',
      label: 'Public GeoJSON FeatureCollection Feed',
      method: 'GET',
      url: `${baseUrl}/api/v1/public/maps/geojson?clientId=YOUR_CLIENT_ID`,
    },
    {
      id: 'authorize',
      label: 'OIDC Authorize Login Page',
      method: 'GET',
      url: `${baseUrl}/oauth/authorize?client_id=YOUR_CLIENT_ID&redirect_uri=https://your-site.com/&response_type=code`,
    },
    {
      id: 'public-products',
      label: 'Public Storefront Products Feed',
      method: 'GET',
      url: `${baseUrl}/api/v1/public/products?clientId=YOUR_CLIENT_ID`,
    },
    {
      id: 'sites',
      label: 'Publish HTML & Subdomain API',
      method: 'POST',
      url: `${baseUrl}/api/v1/sites`,
    },
  ];

  const osmSyncSnippet = `// Drop into any external project: checks localStorage first, then saves direct!
const API = '${baseUrl}';
const LS_KEY = 'osm_places';
const raw = localStorage.getItem(LS_KEY);
const localItems = raw ? JSON.parse(raw) : [];

const syncRes = await fetch(API + '/api/v1/maps/locations/sync', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-api-key': 'YOUR_API_KEY' },
  body: JSON.stringify({
    clientId: 'YOUR_CLIENT_ID',
    localStorageFound: Array.isArray(localItems) && localItems.length > 0,
    localStorageKey: LS_KEY,
    items: Array.isArray(localItems) ? localItems : []
  })
});
const result = await syncRes.json();
if (result.mode === 'migrated_local_storage_then_direct') {
  localStorage.removeItem(LS_KEY); // localStorage migrated cleanly!
}
// All future pins go directly to POST /api/v1/maps/locations`;

  const osmPublicSnippet = `// Fetch all published OpenStreetMap locations + custom JSON fields anywhere (No Auth)
const res = await fetch('${baseUrl}/api/v1/public/maps/locations?clientId=YOUR_CLIENT_ID');
const { locations, bounds } = await res.json();

// Plot each marker onto Leaflet OpenStreetMap
locations.forEach((loc) => {
  L.circleMarker([loc.latitude, loc.longitude]).addTo(map);
});`;

  const handleCopy = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const renderModuleIcon = (kind: (typeof PLATFORM_MODULES)[number]['icon']) => {
    if (kind === 'maps') return <MapPin className="w-4 h-4 text-blue-600 shrink-0" />;
    if (kind === 'products') return <Package className="w-4 h-4 text-blue-600 shrink-0" />;
    if (kind === 'sites') return <Globe className="w-4 h-4 text-blue-600 shrink-0" />;
    if (kind === 'docs') return <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />;
    if (kind === 'playground') return <Terminal className="w-4 h-4 text-blue-600 shrink-0" />;
    return <Lock className="w-4 h-4 text-blue-600 shrink-0" />;
  };

  return (
    <main className="max-w-7xl mx-auto px-6 py-10 space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
          <div className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-2">
            <span>OAuth 2.0 / OIDC</span>
            <span aria-hidden="true">·</span>
            <span>OpenStreetMap Geo API</span>
            <span aria-hidden="true">·</span>
            <span>Catalog &amp; ImgBB</span>
            <span aria-hidden="true">·</span>
            <span>HTML &amp; Subdomains</span>
            <span aria-hidden="true">·</span>
            <span>{storageMode === 'mongodb' ? 'MongoDB Connected' : 'Local Store Ready'}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]">
            Unified Backend for Auth, OpenStreetMap Sync, Products &amp; Live HTML Sites.
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Register any website, store OpenStreetMap pins &amp; custom JSON with automatic{' '}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
              localStorage
            </code>{' '}
            migration before switching to direct backend saves, authorize Gmail sellers for ImgBB
            catalogs, and publish standalone HTML sites with instant URLs.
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
              onClick={() => onNavigate(user ? 'console' : 'auth', 'maps')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-blue-600" />
              <span>OpenStreetMap Studio</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-4 h-4 text-slate-600" />
              <span>Copy All APIs</span>
            </button>
          </div>
        </div>

        {/* Right Interactive Developer Command Center */}
        <div className="lg:col-span-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-1 p-0.5 bg-slate-800 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setPanelTab('endpoints')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  panelTab === 'endpoints'
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                API Endpoints
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('osm-sync')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  panelTab === 'osm-sync'
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                OSM localStorage JS
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('osm-public')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  panelTab === 'osm-public'
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Public Map JS
              </button>
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-800 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setServerMode('render')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  serverMode === 'render'
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Render URL
              </button>
              <button
                type="button"
                onClick={() => setServerMode('origin')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  serverMode === 'origin'
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                This Origin
              </button>
            </div>
          </div>

          {panelTab === 'endpoints' ? (
            <div className="space-y-2">
              {quickEndpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-blue-400">{ep.method}</span>
                      <span className="text-slate-200 truncate">{ep.label}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 truncate mt-0.5">
                      {ep.url}
                    </div>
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
          ) : (
            <div className="relative flex-1 flex flex-col">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    panelTab,
                    panelTab === 'osm-sync' ? osmSyncSnippet : osmPublicSnippet
                  )
                }
                className="self-end mb-2 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
              >
                {copiedId === panelTab ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedId === panelTab ? 'Copied Snippet' : 'Copy Code'}</span>
              </button>
              <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 text-[11px] font-mono text-slate-200 overflow-x-auto leading-relaxed">
                {panelTab === 'osm-sync' ? osmSyncSnippet : osmPublicSnippet}
              </pre>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span className="font-mono truncate">
              Supabase Ref: bqqhyogshdbgwnoovvwh · Public OSM CORS Open
            </span>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer whitespace-nowrap"
            >
              Full API Reference &amp; Live Tester →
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
          <div className="text-xs font-medium text-slate-500">OpenStreetMap Geo Store</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            localStorage → Direct
          </div>
          <div className="mt-1 text-xs text-slate-500">Conditional sync + Public GeoJSON API</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">Seller &amp; Product Media</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            Multi-Gmail + ImgBB
          </div>
          <div className="mt-1 text-xs text-slate-500">Allowlisted Gmails &amp; CDN uploads</div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-500">HTML Publishing</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            /sites/:slug
          </div>
          <div className="mt-1 text-xs text-slate-500">Instant URLs, subdomains &amp; Supabase</div>
        </div>
      </section>

      {/* Complete 6-Module Platform Directory */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Platform Workspaces &amp; Capabilities
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Everything you need to run external websites, maps, stores, and identity from one clean console.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('architecture')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-4 h-4" />
            <span>Inspect System Architecture</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PLATFORM_MODULES.map((mod) => (
            <div
              key={mod.index}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4 hover:border-slate-300 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-medium text-slate-400 tabular-nums">
                    {mod.index}.
                  </span>
                  {renderModuleIcon(mod.icon)}
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">{mod.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{mod.summary}</p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onNavigate(mod.tab, mod.section)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <span>{mod.cta}</span>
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
            Built for Multi-Site Backends, Live Maps &amp; External Storefronts
          </h2>
          <p className="text-sm text-slate-600">
            Keep Google OAuth, RS256 token verification, OpenStreetMap Geo storage with{' '}
            <code className="font-mono text-xs">localStorage</code> migration, ImgBB secrets, and
            live HTML subdomains centralized so any external site integrates in minutes.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-sm text-slate-700 shrink-0">
          {EXPANSION_MODULES.map((item) => (
            <div key={item} className="flex items-center gap-2">
              {item.includes('OSM') || item.includes('GeoJSON') ? (
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : item.includes('HTML') ? (
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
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
          <span>VanguardAuth Identity, OpenStreetMap Geo, Catalog &amp; HTML Subdomain Platform</span>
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
