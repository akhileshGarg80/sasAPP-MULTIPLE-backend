import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Play, Terminal } from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import { auth } from '../lib/firebase.ts';
import type { DeveloperApplication, UserProfile } from '../types/platform.ts';

interface ApiDocsPageProps {
  user?: UserProfile | null;
}

type SdkLang =
  | 'osm-sync'
  | 'osm-public'
  | 'public-store'
  | 'seller-product'
  | 'publish-html'
  | 'javascript'
  | 'react'
  | 'nextjs'
  | 'nodejs';

type EndpointCategory =
  | 'All'
  | 'OpenStreetMap & Geo API'
  | 'Public Storefront'
  | 'Seller & Multi-Gmail'
  | 'ImgBB Gallery'
  | 'HTML Publishing & Subdomains'
  | 'OAuth 2.0 & OIDC'
  | 'Apps & API Keys';

interface DocumentedEndpoint {
  id: string;
  category: Exclude<EndpointCategory, 'All'>;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  queryExample?: string;
  authRule: string;
  summary: string;
  sampleBody?: string;
}

const PUBLIC_RENDER_URL = 'https://sasapp-multiple-backend.onrender.com';

const ENDPOINT_CATEGORIES: EndpointCategory[] = [
  'All',
  'OpenStreetMap & Geo API',
  'Public Storefront',
  'Seller & Multi-Gmail',
  'ImgBB Gallery',
  'HTML Publishing & Subdomains',
  'OAuth 2.0 & OIDC',
  'Apps & API Keys',
];

const CURATED_ENDPOINTS: DocumentedEndpoint[] = [
  {
    id: 'osm-sync',
    category: 'OpenStreetMap & Geo API',
    method: 'POST',
    path: '/api/v1/maps/locations/sync',
    authRule: 'Bearer Token OR Scoped x-api-key (vg_live_...)',
    summary:
      'Conditional Sync: If localStorageFound=true, migrates & deduplicates existing browser localStorage pins first, then enables direct mode. If false, activates direct backend mode immediately.',
    sampleBody: JSON.stringify(
      {
        clientId: '{{CLIENT_ID}}',
        localStorageFound: true,
        localStorageKey: 'osm_places',
        items: [
          {
            externalId: 'place_01',
            title: 'Connaught Place Hub',
            category: 'Warehouse',
            latitude: 28.6315,
            longitude: 77.2167,
            address: 'New Delhi, India',
            openHours: '09:00 - 21:00',
            customTag: 'priority',
          },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'osm-create',
    category: 'OpenStreetMap & Geo API',
    method: 'POST',
    path: '/api/v1/maps/locations',
    authRule: 'Bearer Token OR Scoped x-api-key (vg_live_...)',
    summary:
      'Save a new OpenStreetMap location directly to backend with optional arbitrary JSON fields (stored cleanly in payload).',
    sampleBody: JSON.stringify(
      {
        clientId: '{{CLIENT_ID}}',
        title: 'India Gate Delivery Zone',
        category: 'Pickup',
        latitude: 28.6129,
        longitude: 77.2295,
        address: 'Rajpath, New Delhi',
        status: 'published',
        payload: { capacity: 250, contact: '+91-98100-00001' },
      },
      null,
      2
    ),
  },
  {
    id: 'osm-list',
    category: 'OpenStreetMap & Geo API',
    method: 'GET',
    path: '/api/v1/maps/locations',
    queryExample: '?clientId={{CLIENT_ID}}',
    authRule: 'Bearer Token OR Scoped x-api-key (vg_live_...)',
    summary: 'List all saved map pins (both migrated from localStorage and direct API writes) plus sync breakdown counts.',
  },
  {
    id: 'osm-patch',
    category: 'OpenStreetMap & Geo API',
    method: 'PATCH',
    path: '/api/v1/maps/locations/YOUR_LOCATION_ID',
    authRule: 'Bearer Token OR Scoped x-api-key (vg_live_...)',
    summary: 'Update coordinates, category, visibility status, or custom JSON payload fields for any stored location.',
    sampleBody: JSON.stringify({ status: 'published', payload: { openNow: true } }, null, 2),
  },
  {
    id: 'osm-delete',
    category: 'OpenStreetMap & Geo API',
    method: 'DELETE',
    path: '/api/v1/maps/locations/YOUR_LOCATION_ID',
    authRule: 'Bearer Token OR Scoped x-api-key (vg_live_...)',
    summary: 'Delete an OpenStreetMap location from the backend store.',
  },
  {
    id: 'osm-public',
    category: 'OpenStreetMap & Geo API',
    method: 'GET',
    path: '/api/v1/public/maps/locations',
    queryExample: '?clientId={{CLIENT_ID}}',
    authRule: 'No login required (CORS enabled)',
    summary: 'Public API returning all published OpenStreetMap locations, custom payloads, and map bounds for any visitor website.',
  },
  {
    id: 'osm-geojson',
    category: 'OpenStreetMap & Geo API',
    method: 'GET',
    path: '/api/v1/public/maps/geojson',
    queryExample: '?clientId={{CLIENT_ID}}',
    authRule: 'No login required (CORS enabled)',
    summary: 'RFC 7946 GeoJSON FeatureCollection feed ready to pass directly into Leaflet L.geoJSON() or MapLibre.',
  },
  {
    id: 'pub-list',
    category: 'Public Storefront',
    method: 'GET',
    path: '/api/v1/public/products',
    queryExample: '?clientId={{CLIENT_ID}}',
    authRule: 'No login required (CORS enabled)',
    summary: 'Fetch all published products with multi-angle ImgBB images & specs for an app.',
  },
  {
    id: 'pub-single',
    category: 'Public Storefront',
    method: 'GET',
    path: '/api/v1/public/products/YOUR_PRODUCT_ID',
    authRule: 'No login required (CORS enabled)',
    summary: 'Fetch detailed single-product record with gallery and specifications.',
  },
  {
    id: 'seller-list',
    category: 'Seller & Multi-Gmail',
    method: 'GET',
    path: '/api/v1/products',
    queryExample: '?clientId={{CLIENT_ID}}',
    authRule: 'Bearer Token (Owner or Authorized Seller Gmail)',
    summary: 'Verify seller access (`canManage: true`) and list all products including drafts.',
  },
  {
    id: 'seller-create',
    category: 'Seller & Multi-Gmail',
    method: 'POST',
    path: '/api/v1/products',
    authRule: 'Bearer Token (Owner or Authorized Seller Gmail)',
    summary: 'Create a new product with title, price, specs, and multiple ImgBB images.',
    sampleBody: JSON.stringify(
      {
        clientId: '{{CLIENT_ID}}',
        title: 'Studio Monitor Headphones',
        subtitle: 'Wireless Hi-Res Audio',
        category: 'Electronics',
        price: 4999,
        currency: 'INR',
        inStock: true,
        status: 'published',
        specs: [{ label: 'Battery', value: '40 Hours' }],
        images: [{ url: 'https://i.ibb.co/example/front.jpg', caption: 'Front view', provider: 'imgbb' }],
      },
      null,
      2
    ),
  },
  {
    id: 'seller-patch',
    category: 'Seller & Multi-Gmail',
    method: 'PATCH',
    path: '/api/v1/products/YOUR_PRODUCT_ID',
    authRule: 'Bearer Token (Owner or Authorized Seller Gmail)',
    summary: 'Update product price, stock availability, gallery images, or specs.',
    sampleBody: JSON.stringify({ price: 4499, inStock: true, status: 'published' }, null, 2),
  },
  {
    id: 'seller-delete',
    category: 'Seller & Multi-Gmail',
    method: 'DELETE',
    path: '/api/v1/products/YOUR_PRODUCT_ID',
    authRule: 'Bearer Token (Owner or Authorized Seller Gmail)',
    summary: 'Delete a product from the shared application catalog.',
  },
  {
    id: 'imgbb-status',
    category: 'ImgBB Gallery',
    method: 'GET',
    path: '/api/v1/uploads/imgbb/status',
    authRule: 'Public status check',
    summary: 'Check whether server-side IMGBB_API_KEY is configured and ready for uploads.',
  },
  {
    id: 'imgbb-upload',
    category: 'ImgBB Gallery',
    method: 'POST',
    path: '/api/v1/uploads/imgbb',
    authRule: 'Bearer Token (Owner or Authorized Seller Gmail)',
    summary: 'Upload base64 or Data URL image cleanly through backend proxy to ImgBB CDN.',
    sampleBody: JSON.stringify(
      {
        clientId: '{{CLIENT_ID}}',
        name: 'product-front-photo',
        imageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB...',
      },
      null,
      2
    ),
  },
  {
    id: 'site-list',
    category: 'HTML Publishing & Subdomains',
    method: 'GET',
    path: '/api/v1/sites',
    authRule: 'Developer Bearer Token',
    summary: 'List all published HTML sites, view counts, Render URLs, and Supabase hosting info.',
  },
  {
    id: 'site-check',
    category: 'HTML Publishing & Subdomains',
    method: 'GET',
    path: '/api/v1/sites/check-slug',
    queryExample: '?slug=my-store-demo',
    authRule: 'Developer Bearer Token',
    summary: 'Validate a subdomain slug and verify live availability before publishing.',
  },
  {
    id: 'site-publish',
    category: 'HTML Publishing & Subdomains',
    method: 'POST',
    path: '/api/v1/sites',
    authRule: 'Developer Bearer Token',
    summary: 'Publish or update custom HTML/Storefront/Seller site and receive instant live + subdomain URLs.',
    sampleBody: JSON.stringify(
      {
        slug: 'my-store-demo',
        title: 'My Custom Storefront',
        siteType: 'custom',
        appId: 'YOUR_APP_ID',
        htmlContent: '<!doctype html><html><body><h1>Live HTML Site</h1></body></html>',
      },
      null,
      2
    ),
  },
  {
    id: 'site-serve',
    category: 'HTML Publishing & Subdomains',
    method: 'GET',
    path: '/sites/YOUR_SLUG',
    authRule: 'Public hosted HTML page',
    summary: 'Directly serves the published standalone HTML site on the main domain (instant live URL).',
  },
  {
    id: 'oauth-authorize',
    category: 'OAuth 2.0 & OIDC',
    method: 'GET',
    path: '/oauth/authorize',
    queryExample:
      '?client_id={{CLIENT_ID}}&redirect_uri=https://your-site.com/&response_type=code&scope=openid%20profile%20email',
    authRule: 'Browser redirect flow (PKCE S256 recommended)',
    summary: 'Centralized Google + Email login screen that redirects back with 1-time authorization code.',
  },
  {
    id: 'oauth-token',
    category: 'OAuth 2.0 & OIDC',
    method: 'POST',
    path: '/api/v1/oauth/token',
    authRule: 'OAuth Client / PKCE verifier',
    summary: 'Exchange authorization_code or refresh_token for RS256 Access Token & OIDC ID Token.',
    sampleBody: JSON.stringify(
      {
        grant_type: 'authorization_code',
        code: 'AUTH_CODE_FROM_CALLBACK',
        client_id: '{{CLIENT_ID}}',
        redirect_uri: 'https://your-site.com/',
        code_verifier: 'PKCE_CODE_VERIFIER',
      },
      null,
      2
    ),
  },
  {
    id: 'oauth-userinfo',
    category: 'OAuth 2.0 & OIDC',
    method: 'GET',
    path: '/api/v1/oauth/userinfo',
    authRule: 'OIDC Access Token (Bearer)',
    summary: 'Fetch verified user profile (sub, name, email, picture, role) after login.',
  },
  {
    id: 'oidc-discovery',
    category: 'OAuth 2.0 & OIDC',
    method: 'GET',
    path: '/.well-known/openid-configuration',
    authRule: 'Public OIDC Metadata',
    summary: 'Standard OpenID Connect discovery document with issuer, auth, token, and JWKS URLs.',
  },
  {
    id: 'apps-list',
    category: 'Apps & API Keys',
    method: 'GET',
    path: '/api/v1/apps',
    authRule: 'Developer Bearer Token',
    summary: 'List registered external applications, Client IDs, CORS origins, and seller Gmail allowlists.',
  },
  {
    id: 'apps-update',
    category: 'Apps & API Keys',
    method: 'PATCH',
    path: '/api/v1/apps/YOUR_APP_ID',
    authRule: 'Developer Owner Bearer Token',
    summary: 'Update Storefront URL, Seller Admin URL, authorized Gmails, and redirect allowlists.',
    sampleBody: JSON.stringify(
      {
        websiteUrl: 'https://your-shop.vercel.app',
        managerPortalUrl: 'https://your-seller-admin.vercel.app',
        allowedManagerEmails: ['seller1@gmail.com', 'seller2@gmail.com'],
      },
      null,
      2
    ),
  },
  {
    id: 'keys-list',
    category: 'Apps & API Keys',
    method: 'GET',
    path: '/api/v1/keys',
    authRule: 'Developer Bearer Token',
    summary: 'List active and revoked scoped backend API keys for your applications.',
  },
];

export const ApiDocsPage: React.FC<ApiDocsPageProps> = ({ user }) => {
  const origin = typeof window !== 'undefined' ? window.location.origin : PUBLIC_RENDER_URL;
  const defaultBase =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-')
      ? PUBLIC_RENDER_URL
      : origin;

  const [baseServer, setBaseServer] = useState(defaultBase);
  const [apps, setApps] = useState<DeveloperApplication[]>([]);
  const [targetClientId, setTargetClientId] = useState('YOUR_CLIENT_ID');
  const [selectedCategory, setSelectedCategory] = useState<EndpointCategory>('All');
  const [selectedLang, setSelectedLang] = useState<SdkLang>('public-store');
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);

  // Live API Tester
  const [testMethod, setTestMethod] = useState<'GET' | 'POST' | 'PATCH' | 'DELETE'>('GET');
  const [testPath, setTestPath] = useState('/api/v1/health');
  const [testBody, setTestBody] = useState('{}');
  const [testResponse, setTestResponse] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (user && (user.role === 'developer' || user.role === 'admin')) {
      platformApi
        .listApplications()
        .then((res) => {
          setApps(res.applications);
          const own = res.applications.find((a) => !a.isSystemSandbox && a.status === 'active');
          const first = own || res.applications[0];
          if (first) {
            setTargetClientId(first.clientId);
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const cleanBase = baseServer.replace(/\/+$/, '');
  const activeClientId = targetClientId.trim() || 'YOUR_CLIENT_ID';

  const resolveEndpointUrl = (ep: DocumentedEndpoint) => {
    const query = ep.queryExample ? ep.queryExample.replace(/\{\{CLIENT_ID\}\}/g, activeClientId) : '';
    return `${cleanBase}${ep.path}${query}`;
  };

  const resolveSampleBody = (raw?: string) =>
    raw ? raw.replace(/\{\{CLIENT_ID\}\}/g, activeClientId) : undefined;

  const copyText = async (flag: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedFlag(flag);
    setTimeout(() => setCopiedFlag(null), 1800);
  };

  const buildCurlSnippet = (ep: DocumentedEndpoint) => {
    const fullUrl = resolveEndpointUrl(ep);
    const body = resolveSampleBody(ep.sampleBody);
    const lines = [`curl -X ${ep.method} "${fullUrl}"`];
    if (ep.authRule.includes('x-api-key')) {
      lines.push('  # Authenticate with EITHER Authorization: Bearer <token> OR x-api-key:');
      lines.push('  -H "x-api-key: YOUR_VG_LIVE_API_KEY"');
    } else if (ep.authRule.includes('Bearer')) {
      lines.push('  -H "Authorization: Bearer YOUR_ACCESS_OR_FIREBASE_TOKEN"');
    }
    if (body) {
      lines.push('  -H "Content-Type: application/json"');
      lines.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
    }
    return lines.join(' \\\n');
  };

  const buildFetchSnippet = (ep: DocumentedEndpoint) => {
    const fullUrl = resolveEndpointUrl(ep);
    const body = resolveSampleBody(ep.sampleBody);
    const needsAuth = ep.authRule.includes('Bearer');
    const acceptsKey = ep.authRule.includes('x-api-key');
    if (ep.method === 'GET' && !needsAuth) {
      return `const res = await fetch('${fullUrl}');\nconst data = await res.json();\nconsole.log(data);`;
    }
    const authHeader = acceptsKey
      ? "\n    'x-api-key': API_KEY, // OR 'Authorization': 'Bearer ' + ACCESS_TOKEN,"
      : needsAuth
        ? "\n    'Authorization': 'Bearer ' + ACCESS_TOKEN,"
        : '';
    return `const res = await fetch('${fullUrl}', {\n  method: '${ep.method}',\n  headers: {\n    'Content-Type': 'application/json',${authHeader}\n  },${body ? `\n  body: JSON.stringify(${body}),` : ''}\n});\nconst data = await res.json();\nconsole.log(data);`;
  };

  const codeExamples: Record<SdkLang, string> = {
    'osm-sync': `// Universal Conditional OpenStreetMap Sync (Drop into ANY website/project)
// Rule: If localStorage already has map data -> import it to backend first, then save directly!
// If localStorage is empty -> start saving directly right away.
const API_BASE = '${cleanBase}';
const CLIENT_ID = '${activeClientId}';
const API_KEY = 'YOUR_SCOPED_X_API_KEY'; // or pass Bearer OAuth token
const LS_KEY = 'osm_places';

export async function initOsmStorageSync() {
  const raw = localStorage.getItem(LS_KEY);
  let items = [];
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) items = parsed;
  } catch {}

  const res = await fetch(\`\${API_BASE}/api/v1/maps/locations/sync\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY },
    body: JSON.stringify({
      clientId: CLIENT_ID,
      localStorageFound: items.length > 0,
      localStorageKey: LS_KEY,
      items,
    }),
  });
  const data = await res.json();
  if (data.mode === 'migrated_local_storage_then_direct') {
    localStorage.removeItem(LS_KEY); // Imported to backend, now use direct mode!
  }
  return data;
}

export async function saveLocationDirectly(pin) {
  const res = await fetch(\`\${API_BASE}/api/v1/maps/locations\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY },
    body: JSON.stringify({ clientId: CLIENT_ID, ...pin }),
  });
  return res.json();
}`,

    'osm-public': `// Public OpenStreetMap Viewer (No Login Required · Any External Website)
const API_BASE = '${cleanBase}';
const CLIENT_ID = '${activeClientId}';

const map = L.map('map').setView([20.5937, 78.9629], 5);
L.tileLayer('${cleanBase}/api/v1/public/maps/tiles/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map); // 100% Free OpenStreetMap (No Map API Key Needed)

// Fetch either JSON list or GeoJSON FeatureCollection
const res = await fetch(\`\${API_BASE}/api/v1/public/maps/geojson?clientId=\${encodeURIComponent(CLIENT_ID)}\`);
const geojson = await res.json();
L.geoJSON(geojson, {
  onEachFeature: (feature, layer) => {
    const el = document.createElement('div');
    el.textContent = feature.properties.title + ' — ' + JSON.stringify(feature.properties.payload || {});
    layer.bindPopup(el);
  }
}).addTo(map);`,

    'public-store': `// Fetch Public Products & Multi-Image Gallery from any Website (No Login Required)
const API_BASE = '${cleanBase}';
const CLIENT_ID = '${activeClientId}';

async function loadStoreProducts() {
  const res = await fetch(\`\${API_BASE}/api/v1/public/products?clientId=\${encodeURIComponent(CLIENT_ID)}\`);
  const { products, application } = await res.json();
  console.log('Store:', application.name, 'Products:', products);
  // Each product has: title, subtitle, price, currency, inStock, specs[], images[]
  return products;
}`,

    'seller-product': `// Seller Admin Site — Upload Image to ImgBB + Create Product (Authorized Gmail Only)
const API_BASE = '${cleanBase}';
const CLIENT_ID = '${activeClientId}';

async function uploadToImgBB(file, accessToken) {
  const dataUrl = await new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(file);
  });
  const res = await fetch(\`\${API_BASE}/api/v1/uploads/imgbb\`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + accessToken,
    },
    body: JSON.stringify({ clientId: CLIENT_ID, imageBase64: dataUrl, name: file.name }),
  });
  return res.json(); // { image: { url, thumbUrl, provider: 'imgbb' } }
}

async function createProduct(productPayload, accessToken) {
  const res = await fetch(\`\${API_BASE}/api/v1/products\`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + accessToken,
    },
    body: JSON.stringify({ clientId: CLIENT_ID, ...productPayload }),
  });
  return res.json();
}`,

    'publish-html': `// Publish Standalone HTML & Get Instant Subdomain / Live URL Programmatically
const API_BASE = '${cleanBase}';

async function publishHtmlSite(firebaseIdToken) {
  const res = await fetch(\`\${API_BASE}/api/v1/sites\`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + firebaseIdToken,
    },
    body: JSON.stringify({
      slug: 'my-brand-store',
      title: 'My Brand Storefront',
      siteType: 'custom',
      htmlContent: '<!doctype html><html><body><h1>Live on VanguardAuth!</h1></body></html>',
    }),
  });
  const data = await res.json();
  console.log('Instant Render URL:', data.site.urls.renderInstantUrl);
  console.log('Subdomain URL:', data.site.urls.subdomainUrl);
}`,

    javascript: `// Browser OAuth 2.0 Authorization Code + PKCE Login
const verifier = crypto.randomUUID() + crypto.randomUUID();
const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
  .replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');

sessionStorage.setItem('pkce_verifier', verifier);

const authUrl = new URL('${cleanBase}/oauth/authorize');
authUrl.searchParams.set('client_id', '${activeClientId}');
authUrl.searchParams.set('redirect_uri', window.location.origin + '/');
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('scope', 'openid profile email');
authUrl.searchParams.set('code_challenge', challenge);
authUrl.searchParams.set('code_challenge_method', 'S256');
window.location.assign(authUrl.toString());`,

    react: `// React Hook — Exchange Authorization Code & Fetch User Profile
import { useEffect, useState } from 'react';

export function useVanguardCallback() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('code');
    if (!code) return;

    fetch('${cleanBase}/api/v1/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        client_id: '${activeClientId}',
        redirect_uri: window.location.origin + '/',
        code_verifier: sessionStorage.getItem('pkce_verifier'),
      }),
    })
      .then((r) => r.json())
      .then(setSession);
  }, []);

  return session;
}`,

    nextjs: `// Next.js App Router — /app/api/auth/callback/route.ts
import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('${cleanBase}/.well-known/jwks.json'));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tokenRes = await fetch('${cleanBase}/api/v1/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code: searchParams.get('code'),
      client_id: '${activeClientId}',
      client_secret: process.env.VANGUARD_CLIENT_SECRET,
      redirect_uri: process.env.NEXT_PUBLIC_APP_URL + '/api/auth/callback',
    }),
  });
  const tokens = await tokenRes.json();
  const { payload } = await jwtVerify(tokens.id_token, JWKS, {
    audience: '${activeClientId}',
  });
  return NextResponse.json({ user: payload });
}`,

    nodejs: `// Node.js / Express — Verify OIDC RS256 Bearer Tokens via JWKS
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('${cleanBase}/.well-known/jwks.json'));

export async function requireVanguardAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Missing token' });

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: '${cleanBase}',
    });
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}`,
  };

  const handleRunLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setTestResponse(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
      }
      const targetUrl =
        testPath.startsWith('http://') || testPath.startsWith('https://')
          ? testPath
          : `${cleanBase === origin ? '' : cleanBase}${testPath.startsWith('/') ? testPath : `/${testPath}`}`;

      const res = await fetch(targetUrl, {
        method: testMethod,
        headers,
        body: testMethod === 'POST' || testMethod === 'PATCH' ? testBody : undefined,
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        const html = await res.text();
        setTestResponse(`HTTP ${res.status} (${contentType})\n${html.slice(0, 1200)}`);
      } else {
        const json = await res.json().catch(() => ({}));
        setTestResponse(`HTTP ${res.status}\n${JSON.stringify(json, null, 2)}`);
      }
    } catch (err) {
      setTestResponse(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setTesting(false);
    }
  };

  const visibleEndpoints =
    selectedCategory === 'All'
      ? CURATED_ENDPOINTS
      : CURATED_ENDPOINTS.filter((ep) => ep.category === selectedCategory);

  const methodBadgeColor = (method: DocumentedEndpoint['method']) => {
    if (method === 'GET') return 'text-blue-700 bg-blue-50';
    if (method === 'POST') return 'text-emerald-700 bg-emerald-50';
    if (method === 'PATCH') return 'text-amber-700 bg-amber-50';
    return 'text-red-700 bg-red-50';
  };

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs text-slate-500">
            OpenAPI 3.1.0 · Copy-Ready URLs, cURL &amp; Fetch Snippets
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            API Reference &amp; External Integration URLs
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <span>Open Swagger UI</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <span>OpenAPI JSON</span>
          </a>
        </div>
      </div>

      {/* Live Environment & Client ID Substitution Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Live URL &amp; Client ID Generator
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose your backend URL and App Client ID below — every endpoint URL, cURL, and JS
              snippet updates automatically for 1-click copying.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBaseServer(PUBLIC_RENDER_URL)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                baseServer === PUBLIC_RENDER_URL
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Use Render URL
            </button>
            <button
              type="button"
              onClick={() => setBaseServer(origin)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                baseServer === origin
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Use This Origin
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              API Base Server URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={baseServer}
                onChange={(e) => setBaseServer(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => copyText('base-url', cleanBase)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0"
              >
                {copiedFlag === 'base-url' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFlag === 'base-url' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Application Client ID {apps.length > 0 ? '(Pick your app or paste any ID)' : ''}
            </label>
            <div className="flex gap-2">
              {apps.length > 0 && (
                <select
                  value={apps.some((a) => a.clientId === targetClientId) ? targetClientId : ''}
                  onChange={(e) => {
                    if (e.target.value) setTargetClientId(e.target.value);
                  }}
                  className="max-w-[190px] px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Custom Client ID</option>
                  {apps.map((a) => (
                    <option key={a.appId} value={a.clientId}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                value={targetClientId}
                onChange={(e) => setTargetClientId(e.target.value)}
                placeholder="cid_..."
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => copyText('client-id', activeClientId)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0"
              >
                {copiedFlag === 'client-id' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFlag === 'client-id' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Directory + Live Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Categorized Copyable Endpoints */}
        <section className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Complete Endpoint Directory ({visibleEndpoints.length})
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ENDPOINT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {visibleEndpoints.map((ep) => {
              const fullUrl = resolveEndpointUrl(ep);
              const sampleJson = resolveSampleBody(ep.sampleBody);
              return (
                <div
                  key={ep.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 font-mono text-[11px] font-semibold rounded ${methodBadgeColor(
                          ep.method
                        )}`}
                      >
                        {ep.method}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                        {ep.path}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium">{ep.category}</span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{ep.summary}</p>

                  <div className="text-[11px] text-slate-500">
                    Auth: <span className="font-medium text-slate-700">{ep.authRule}</span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono text-[11px] text-slate-800 break-all">
                    {fullUrl}
                  </div>

                  {sampleJson && (
                    <details className="text-xs">
                      <summary className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer">
                        View Request JSON Payload
                      </summary>
                      <pre className="mt-2 bg-slate-900 text-slate-100 rounded-lg p-3 font-mono text-[11px] overflow-x-auto">
                        {sampleJson}
                      </pre>
                    </details>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => copyText(`url-${ep.id}`, fullUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
                    >
                      {copiedFlag === `url-${ep.id}` ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedFlag === `url-${ep.id}` ? 'Copied URL' : 'Copy Full URL'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => copyText(`curl-${ep.id}`, buildCurlSnippet(ep))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                    >
                      <Terminal className="w-3 h-3" />
                      <span>{copiedFlag === `curl-${ep.id}` ? 'Copied cURL' : 'Copy cURL'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => copyText(`fetch-${ep.id}`, buildFetchSnippet(ep))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>
                        {copiedFlag === `fetch-${ep.id}` ? 'Copied fetch()' : 'Copy fetch()'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTestMethod(ep.method);
                        const query = ep.queryExample
                          ? ep.queryExample.replace(/\{\{CLIENT_ID\}\}/g, activeClientId)
                          : '';
                        setTestPath(`${ep.path}${query}`);
                        if (sampleJson) {
                          setTestBody(sampleJson);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Test Now</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Sticky: Live API Tester */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 lg:sticky lg:top-20">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">Live API Tester</h2>
            <p className="text-xs text-slate-500 mt-1">
              Click &quot;Test Now&quot; on any endpoint or edit the method/path below. When signed
              in, your Firebase Bearer token attaches automatically.
            </p>
          </div>
          <form onSubmit={handleRunLiveTest} className="space-y-3">
            <div className="flex gap-2">
              <select
                value={testMethod}
                onChange={(e) => setTestMethod(e.target.value as 'GET' | 'POST' | 'PATCH' | 'DELETE')}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input
                type="text"
                value={testPath}
                onChange={(e) => setTestPath(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            {(testMethod === 'POST' || testMethod === 'PATCH') && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">JSON Body</label>
                <textarea
                  rows={6}
                  value={testBody}
                  onChange={(e) => setTestBody(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{testing ? 'Sending...' : 'Send Request'}</span>
            </button>
          </form>

          {testResponse && (
            <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 font-mono text-xs overflow-x-auto max-h-96">
              {testResponse}
            </pre>
          )}
        </section>
      </div>

      {/* Copy-Ready Integration Code Templates */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Copy-Ready Code Guides (Pre-filled with Base URL &amp; Client ID)
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'osm-sync', label: 'OSM localStorage Sync' },
                { id: 'osm-public', label: 'Public OSM GeoJSON' },
                { id: 'public-store', label: 'Public Storefront' },
                { id: 'seller-product', label: 'Seller + ImgBB' },
                { id: 'publish-html', label: 'Publish HTML API' },
                { id: 'javascript', label: 'OAuth PKCE' },
                { id: 'react', label: 'React' },
                { id: 'nextjs', label: 'Next.js' },
                { id: 'nodejs', label: 'Node.js JWKS' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedLang(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  selectedLang === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative bg-slate-900 rounded-lg p-5">
          <button
            type="button"
            onClick={() => copyText('sdk-snippet', codeExamples[selectedLang])}
            className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md cursor-pointer"
          >
            {copiedFlag === 'sdk-snippet' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedFlag === 'sdk-snippet' ? 'Copied Code' : 'Copy Code'}</span>
          </button>
          <pre className="font-mono text-xs text-slate-100 overflow-x-auto leading-relaxed pr-24">
            {codeExamples[selectedLang]}
          </pre>
        </div>
      </section>
    </main>
  );
};
