import React, { useEffect, useState } from 'react';
import {
  Code2,
  Copy,
  Download,
  Key,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import { buildStandaloneHtmlDemo } from '../lib/demoHtmlGenerator.ts';
import type {
  AuditLogRecord,
  DeveloperApiKey,
  DeveloperApplication,
  DeveloperProduct,
  HostingConfigInfo,
  MapLocationItem,
  PublishedSiteSummary,
  UsageAnalytics,
  UserProfile,
} from '../types/platform.ts';
import { OpenStreetMapSection } from './OpenStreetMapSection.tsx';
import { ProductsManagerSection } from './ProductsManagerSection.tsx';
import { PublishedSitesSection } from './PublishedSitesSection.tsx';
import type { ConsoleSection, NavTab } from './TopNav.tsx';

interface DeveloperConsolePageProps {
  user: UserProfile | null;
  activeSection?: ConsoleSection;
  onSectionChange?: (section: ConsoleSection) => void;
  onNavigate: (tab: NavTab, section?: ConsoleSection) => void;
  onLaunchPlaygroundWithClient: (clientId: string) => void;
}

export const DeveloperConsolePage: React.FC<DeveloperConsolePageProps> = ({
  user,
  activeSection,
  onSectionChange,
  onNavigate,
  onLaunchPlaygroundWithClient,
}) => {
  const [section, setSection] = useState<ConsoleSection>(activeSection || 'applications');
  const [apps, setApps] = useState<DeveloperApplication[]>([]);
  const [products, setProducts] = useState<DeveloperProduct[]>([]);
  const [mapLocations, setMapLocations] = useState<MapLocationItem[]>([]);
  const [sites, setSites] = useState<PublishedSiteSummary[]>([]);
  const [hostingConfig, setHostingConfig] = useState<HostingConfigInfo | null>(null);
  const [apiKeys, setApiKeys] = useState<DeveloperApiKey[]>([]);
  const [analytics, setAnalytics] = useState<UsageAnalytics | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<{ label: string; value: string } | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);

  // Create App form
  const [showCreateApp, setShowCreateApp] = useState(false);
  const [showOptionalUrls, setShowOptionalUrls] = useState(false);
  const [appName, setAppName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [redirectUri, setRedirectUri] = useState('');
  const [redirectUriTouched, setRedirectUriTouched] = useState(false);
  const [appDesc, setAppDesc] = useState('');

  // Edit App URLs, Seller Admin Portal & CORS form
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editManagerPortalUrl, setEditManagerPortalUrl] = useState('');
  const [editAllowedManagerEmails, setEditAllowedManagerEmails] = useState('');
  const [editRedirectUris, setEditRedirectUris] = useState('');
  const [editCorsOrigins, setEditCorsOrigins] = useState('');
  const [quickUrlByApp, setQuickUrlByApp] = useState<Record<string, string>>({});

  // Demo HTML modal/panel
  const PUBLIC_RENDER_URL = 'https://sasapp-multiple-backend.onrender.com';
  const defaultDemoServer =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-')
      ? PUBLIC_RENDER_URL
      : window.location.origin;
  const [demoClientId, setDemoClientId] = useState<string | null>(null);
  const [demoAuthServer, setDemoAuthServer] = useState(defaultDemoServer);

  // Create API Key form
  const [showCreateKey, setShowCreateKey] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [keyName, setKeyName] = useState('');

  // Audit filter
  const [logSearch, setLogSearch] = useState('');
  const [logOutcomeFilter, setLogOutcomeFilter] = useState<'all' | 'success' | 'failure' | 'blocked'>('all');

  useEffect(() => {
    if (activeSection && activeSection !== section) {
      setSection(activeSection);
    }
  }, [activeSection]);

  const selectSection = (next: ConsoleSection) => {
    setSection(next);
    onSectionChange?.(next);
  };

  const loadConsoleData = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [appsRes, productsRes, mapsRes, sitesRes, keysRes, usageRes, logsRes] = await Promise.all([
        platformApi.listApplications(),
        platformApi.listProducts(),
        platformApi.listMapLocations().catch(() => ({
          locations: [] as MapLocationItem[],
          total: 0,
          stats: { migratedFromLocalStorage: 0, directApi: 0, published: 0 },
        })),
        platformApi.listSites().catch(() => ({ sites: [] as PublishedSiteSummary[], hosting: null as HostingConfigInfo | null })),
        platformApi.listApiKeys(),
        platformApi.getUsageAnalytics(),
        platformApi.getAuditLogs(50),
      ]);
      setApps(appsRes.applications);
      setProducts(productsRes.products);
      setMapLocations(mapsRes.locations);
      setSites(sitesRes.sites);
      setHostingConfig(sitesRes.hosting);
      setApiKeys(keysRes.apiKeys);
      setAnalytics(usageRes);
      setAuditLogs(logsRes.logs);
      if (!selectedAppId && appsRes.applications.length > 0) {
        const ownApp = appsRes.applications.find((a) => !a.isSystemSandbox) || appsRes.applications[0];
        setSelectedAppId(ownApp.appId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Developer Console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && (user.role === 'developer' || user.role === 'admin')) {
      void loadConsoleData();
    }
  }, [user]);

  const copyValue = async (label: string, val: string) => {
    await navigator.clipboard.writeText(val);
    setCopiedFlag(label);
    setTimeout(() => setCopiedFlag(null), 1800);
  };

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const cleanedRedirectUris = redirectUri
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean);
      const res = await platformApi.createApplication({
        name: appName,
        description: appDesc,
        websiteUrl: websiteUrl.trim() || undefined,
        redirectUris: cleanedRedirectUris.length > 0 ? cleanedRedirectUris : undefined,
      });
      setRevealedSecret({
        label: `Client Secret for ${res.application.name} (shown once)`,
        value: res.clientSecret,
      });
      setDemoClientId(res.application.clientId);
      setAppName('');
      setWebsiteUrl('');
      setRedirectUri('');
      setRedirectUriTouched(false);
      setAppDesc('');
      setShowCreateApp(false);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create application.');
    }
  };

  const handleRotateSecret = async (appId: string, name: string) => {
    setError(null);
    try {
      const res = await platformApi.rotateApplicationSecret(appId);
      setRevealedSecret({
        label: `Rotated Client Secret for ${name} (shown once)`,
        value: res.clientSecret,
      });
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rotate secret.');
    }
  };

  const handleRevokeApp = async (appId: string) => {
    setError(null);
    try {
      await platformApi.revokeApplication(appId);
      if (editingAppId === appId) setEditingAppId(null);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke application.');
    }
  };

  const handleActivateApp = async (appId: string) => {
    setError(null);
    try {
      await platformApi.activateApplication(appId);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate application.');
    }
  };

  const startEditingApp = (app: DeveloperApplication) => {
    setEditingAppId(app.appId);
    setEditWebsiteUrl(app.websiteUrl);
    setEditManagerPortalUrl(app.managerPortalUrl || '');
    setEditAllowedManagerEmails((app.allowedManagerEmails || []).join(', '));
    setEditRedirectUris(app.redirectUris.join(', '));
    setEditCorsOrigins(app.corsOrigins.join(', '));
  };

  const handleSaveAppUrls = async (e: React.FormEvent, appId: string) => {
    e.preventDefault();
    setError(null);
    try {
      await platformApi.updateApplication(appId, {
        websiteUrl: editWebsiteUrl.trim(),
        managerPortalUrl: editManagerPortalUrl.trim(),
        allowedManagerEmails: editAllowedManagerEmails
          .split(/[\s,;]+/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        redirectUris: editRedirectUris
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        corsOrigins: editCorsOrigins
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setEditingAppId(null);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update application URLs.');
    }
  };

  const handleQuickAddUrl = async (e: React.FormEvent, app: DeveloperApplication) => {
    e.preventDefault();
    const raw = (quickUrlByApp[app.appId] || '').trim();
    if (!raw) return;
    setError(null);
    try {
      const parsed = new URL(raw);
      const nextRedirects = Array.from(new Set([...app.redirectUris, raw]));
      await platformApi.updateApplication(app.appId, {
        websiteUrl: app.websiteUrl || parsed.origin,
        redirectUris: nextRedirects,
      });
      setQuickUrlByApp((prev) => ({ ...prev, [app.appId]: '' }));
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid http:// or https:// URL.');
    }
  };

  const handleToggleAllowAny = async (app: DeveloperApplication) => {
    setError(null);
    try {
      await platformApi.updateApplication(app.appId, {
        allowAnyRedirectUri: !app.allowAnyRedirectUri,
      });
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle redirect mode.');
    }
  };

  const handleDownloadDemoHtml = (clientId: string) => {
    const html = buildStandaloneHtmlDemo(demoAuthServer, clientId);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanguard-auth-demo-${clientId}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await platformApi.createApiKey({
        appId: selectedAppId,
        name: keyName,
        scopes: ['read:users', 'verify:tokens'],
      });
      setRevealedSecret({
        label: `API Key "${res.apiKey.name}" (copy now — never displayed again)`,
        value: res.plaintextKey,
      });
      setKeyName('');
      setShowCreateKey(false);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API key.');
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    setError(null);
    try {
      await platformApi.revokeApiKey(keyId);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke API key.');
    }
  };

  const handleActivateKey = async (keyId: string) => {
    setError(null);
    try {
      await platformApi.activateApiKey(keyId);
      await loadConsoleData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate API key.');
    }
  };

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-900">Developer Console</h1>
          <p className="text-sm text-slate-600">
            Sign in to register external websites, generate OAuth 2.0 client credentials, issue API
            keys, and monitor API traffic.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            Sign In to Continue
          </button>
        </div>
      </main>
    );
  }

  if (user.role !== 'developer' && user.role !== 'admin') {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-900">Developer Role Required</h1>
          <p className="text-sm text-slate-600">
            Your account is currently a standard user. Switch to a Developer account in Account Settings
            to register applications and API keys.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('account')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            Go to Account Settings
          </button>
        </div>
      </main>
    );
  }

  const filteredLogs = auditLogs.filter((log) => {
    const matchesOutcome = logOutcomeFilter === 'all' || log.outcome === logOutcomeFilter;
    const matchesText =
      !logSearch ||
      log.eventType.toLowerCase().includes(logSearch.toLowerCase()) ||
      (log.appId || '').toLowerCase().includes(logSearch.toLowerCase());
    return matchesOutcome && matchesText;
  });

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs text-slate-500">
            Developer Console · {user.email}
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Applications, Credentials &amp; Telemetry
          </h1>
        </div>

        {/* Segmented Control */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => selectSection('applications')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              section === 'applications'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Applications ({apps.length})
          </button>
          <button
            type="button"
            onClick={() => selectSection('products')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              section === 'products'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Products &amp; 2 HTML Sites ({products.length})
          </button>
          <button
            type="button"
            onClick={() => selectSection('maps')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              section === 'maps'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            OpenStreetMap ({mapLocations.length})
          </button>
          <button
            type="button"
            onClick={() => selectSection('sites')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              section === 'sites'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Publish HTML &amp; Subdomains ({sites.length})
          </button>
          <button
            type="button"
            onClick={() => selectSection('api-keys')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              section === 'api-keys'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            API Keys ({apiKeys.length})
          </button>
          <button
            type="button"
            onClick={() => selectSection('analytics')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              section === 'analytics'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Usage &amp; Audit Logs
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">{error}</div>
      )}

      {/* One-Time Credential Reveal Banner */}
      {revealedSecret && (
        <div className="bg-slate-900 text-slate-100 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-medium text-amber-300">{revealedSecret.label}</div>
            <div className="font-mono text-sm break-all">{revealedSecret.value}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyValue('secret', revealedSecret.value)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedFlag === 'secret' ? 'Copied' : 'Copy Secret'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* SECTION: APPLICATIONS */}
      {section === 'applications' && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600">
              Each registered application receives a unique App ID, Client ID, hashed Client Secret,
              and strict redirect URI allowlist.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateApp((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Application</span>
            </button>
          </div>

          {showCreateApp && (
            <form
              onSubmit={handleCreateApp}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Register External Application
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Enter any Application Name to generate your Client ID and a ready-to-deploy HTML file (Client ID and automatic callback URL already written inside).
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Application Name
                  </label>
                  <input
                    type="text"
                    required
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="My External Site"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description (optional)
                  </label>
                  <input
                    type="text"
                    value={appDesc}
                    onChange={(e) => setAppDesc(e.target.value)}
                    placeholder="Login integration for my site"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowOptionalUrls((v) => !v)}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  {showOptionalUrls
                    ? 'Hide Optional URL Settings'
                    : '+ Optional: Add Website or Redirect URLs now (or add later after deploying HTML)'}
                </button>
              </div>

              {showOptionalUrls && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      External Website URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => {
                        const nextUrl = e.target.value;
                        setWebsiteUrl(nextUrl);
                        if (!redirectUriTouched) {
                          setRedirectUri(nextUrl);
                        }
                      }}
                      placeholder="https://your-site.vercel.app"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Allowed Redirect URIs (Optional)
                    </label>
                    <input
                      type="text"
                      value={redirectUri}
                      onChange={(e) => {
                        setRedirectUriTouched(true);
                        setRedirectUri(e.target.value);
                      }}
                      placeholder="Leave blank for Dynamic PKCE Mode"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Generate Credentials &amp; Ready HTML
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateApp(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
              Loading applications...
            </div>
          ) : apps.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">No applications registered yet.</p>
              <button
                type="button"
                onClick={() => setShowCreateApp(true)}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg cursor-pointer"
              >
                Create First Application
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {apps.map((app) => (
                <div
                  key={app.appId}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span
                          className={
                            app.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {app.status === 'active' ? 'Active' : 'Revoked'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{app.isSystemSandbox ? 'Reference Sandbox' : 'Developer App'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{app.appId}</span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 mt-1">
                        {app.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {app.websiteUrl || 'No frontend URL connected yet — deploy HTML and paste URL below'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {app.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onLaunchPlaygroundWithClient(app.clientId)}
                            className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Test OAuth Flow
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDemoClientId((prev) => (prev === app.clientId ? null : app.clientId))
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <Code2 className="w-3 h-3" />
                            <span>Get Ready HTML</span>
                          </button>
                        </>
                      )}
                      {!app.isSystemSandbox && app.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              editingAppId === app.appId
                                ? setEditingAppId(null)
                                : startEditingApp(app)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit Frontend URLs</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateSecret(app.appId, app.name)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Rotate Secret</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeApp(app.appId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            <ShieldOff className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        </>
                      )}
                      {!app.isSystemSandbox && app.status === 'revoked' && (
                        <button
                          type="button"
                          onClick={() => handleActivateApp(app.appId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Activate App</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-100 pt-4 text-xs">
                    <div>
                      <div className="text-slate-500 mb-1">Client ID</div>
                      <div className="flex items-center gap-2 font-mono text-slate-900">
                        <span className="truncate">{app.clientId}</span>
                        <button
                          type="button"
                          onClick={() => copyValue(app.clientId, app.clientId)}
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Copy Client ID"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {copiedFlag === app.clientId && (
                          <span className="text-emerald-600">Copied</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">Allowed CORS Origins</div>
                      <div className="font-mono text-slate-700 truncate" title={app.corsOrigins.join(', ')}>
                        {app.corsOrigins.join(', ') || 'Derived from Website URL'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">Redirect Mode / Allowlist</div>
                      <div className="font-mono text-slate-700 truncate" title={app.redirectUris.join(', ')}>
                        {app.allowAnyRedirectUri
                          ? 'Any HTTP/HTTPS URL (Dynamic PKCE Mode)'
                          : app.redirectUris.length > 0
                            ? app.redirectUris.join(', ')
                            : 'No URLs registered'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">Seller Admin &amp; Authorized Gmails</div>
                      <div
                        className="font-mono text-slate-700 truncate"
                        title={(app.allowedManagerEmails || []).join(', ') || 'Owner only'}
                      >
                        {(app.allowedManagerEmails || []).length > 0
                          ? `${app.allowedManagerEmails!.length} Gmail(s): ${app.allowedManagerEmails!.join(', ')}`
                          : 'Owner only (add Gmails in Products tab)'}
                      </div>
                    </div>
                  </div>

                  {!app.isSystemSandbox && app.status === 'active' && (
                    <form
                      onSubmit={(e) => handleQuickAddUrl(e, app)}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3"
                    >
                      <input
                        type="url"
                        required
                        value={quickUrlByApp[app.appId] || ''}
                        onChange={(e) =>
                          setQuickUrlByApp((prev) => ({ ...prev, [app.appId]: e.target.value }))
                        }
                        placeholder="Optional: lock to a specific URL (e.g. https://sds-kappa-nine.vercel.app/)"
                        className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Connect Deployed URL
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAllowAny(app)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        {app.allowAnyRedirectUri ? 'Strict Allowlist' : 'Allow Any URL (PKCE)'}
                      </button>
                    </form>
                  )}

                  {editingAppId === app.appId && (
                    <form
                      onSubmit={(e) => handleSaveAppUrls(e, app.appId)}
                      className="border-t border-slate-200 pt-4 space-y-3"
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        Connect Storefront URL, Seller Admin Portal URL &amp; Authorized Gmails
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">
                            Public Storefront Website URL
                          </label>
                          <input
                            type="url"
                            value={editWebsiteUrl}
                            onChange={(e) => setEditWebsiteUrl(e.target.value)}
                            placeholder="https://my-public-shop.vercel.app"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">
                            Seller Admin Portal URL (Add/Edit Site)
                          </label>
                          <input
                            type="url"
                            value={editManagerPortalUrl}
                            onChange={(e) => setEditManagerPortalUrl(e.target.value)}
                            placeholder="https://my-seller-admin.vercel.app"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs text-slate-600 mb-1">
                            Authorized Seller Gmail Accounts (comma-separated, only these Gmails + you can manage products)
                          </label>
                          <input
                            type="text"
                            value={editAllowedManagerEmails}
                            onChange={(e) => setEditAllowedManagerEmails(e.target.value)}
                            placeholder="seller1@gmail.com, seller2@gmail.com"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">
                            Extra CORS Origins (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={editCorsOrigins}
                            onChange={(e) => setEditCorsOrigins(e.target.value)}
                            placeholder="https://my-html-site.netlify.app"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">
                            Allowed Redirect / Callback URIs (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={editRedirectUris}
                            onChange={(e) => setEditRedirectUris(e.target.value)}
                            placeholder="https://my-seller-admin.vercel.app/"
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                        >
                          Save Frontend Connection
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAppId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {app.status === 'active' && demoClientId === app.clientId && (
                    <div className="border-t border-slate-200 pt-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            Standalone External HTML Client (Ready to Deploy Anywhere)
                          </div>
                          <p className="text-xs text-slate-500">
                            Deploy this HTML anywhere (Vercel, Netlify, localhost) without editing — includes <code className="font-mono">client_id</code>, <code className="font-mono">redirect_uri</code>, and PKCE <code className="font-mono">code_verifier</code> exchange.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              copyValue(
                                `html-${app.clientId}`,
                                buildStandaloneHtmlDemo(demoAuthServer, app.clientId)
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>
                              {copiedFlag === `html-${app.clientId}` ? 'Copied HTML' : 'Copy HTML'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDemoHtml(app.clientId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download .html</span>
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Auth Server Base URL (Used inside external HTML)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="url"
                            value={demoAuthServer}
                            onChange={(e) => setDemoAuthServer(e.target.value)}
                            className="w-full max-w-md px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => setDemoAuthServer(PUBLIC_RENDER_URL)}
                            className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                          >
                            Use Render URL
                          </button>
                        </div>
                        {demoAuthServer.includes('ais-dev-') && (
                          <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                            Note: <code className="font-mono">ais-dev-*.run.app</code> is a private AI Studio preview URL and blocks external <code className="font-mono">fetch()</code> calls with &quot;Failed to fetch&quot;. Use your public Render URL (<code className="font-mono">{PUBLIC_RENDER_URL}</code>) for Vercel/external sites.
                          </p>
                        )}
                      </div>
                      <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto max-h-64">
                        {buildStandaloneHtmlDemo(demoAuthServer, app.clientId)}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION: PRODUCTS & GALLERY */}
      {section === 'products' && (
        <ProductsManagerSection
          apps={apps}
          products={products}
          onRefresh={loadConsoleData}
          defaultApiServer={defaultDemoServer}
          publicRenderUrl={PUBLIC_RENDER_URL}
          ownerEmail={user.email}
        />
      )}

      {/* SECTION: OPENSTREETMAP & GEO API */}
      {section === 'maps' && (
        <OpenStreetMapSection
          apps={apps}
          locations={mapLocations}
          onRefresh={loadConsoleData}
          defaultApiServer={defaultDemoServer}
          publicRenderUrl={PUBLIC_RENDER_URL}
        />
      )}

      {/* SECTION: PUBLISHED SITES & SUBDOMAINS */}
      {section === 'sites' && (
        <PublishedSitesSection
          apps={apps}
          sites={sites}
          hosting={hostingConfig}
          onRefresh={loadConsoleData}
          defaultApiServer={defaultDemoServer}
        />
      )}

      {/* SECTION: API KEYS */}
      {section === 'api-keys' && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600">
              Issue scoped <code className="font-mono text-xs">x-api-key</code> credentials for
              backend-to-backend integration and telemetry attribution.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateKey((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Generate API Key</span>
            </button>
          </div>

          {showCreateKey && (
            <form
              onSubmit={handleCreateKey}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-slate-900">Create Scoped API Key</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Application</label>
                  <select
                    value={selectedAppId}
                    onChange={(e) => setSelectedAppId(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {apps
                      .filter((a) => !a.isSystemSandbox && a.status === 'active')
                      .map((a) => (
                        <option key={a.appId} value={a.appId}>
                          {a.name} ({a.clientId})
                        </option>
                      ))}
                  </select>
                  {apps.filter((a) => !a.isSystemSandbox && a.status === 'active').length === 0 && (
                    <p className="mt-1 text-xs text-amber-700">
                      Create an active Developer Application first before generating an API key.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Key Label</label>
                  <input
                    type="text"
                    required
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    placeholder="Production Backend Server"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={!selectedAppId || apps.filter((a) => !a.isSystemSandbox && a.status === 'active').length === 0}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  Create Key
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateKey(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {apiKeys.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No API keys generated yet. Create an application, then generate a scoped API key.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-medium">Name</th>
                    <th className="py-3 px-4 font-medium">Prefix</th>
                    <th className="py-3 px-4 font-medium">Scopes</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Created</th>
                    <th className="py-3 px-4 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apiKeys.map((k) => (
                    <tr key={k.keyId} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{k.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{k.prefix}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">
                        {k.scopes.join(', ')}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            k.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {k.status === 'active' ? 'Active' : 'Revoked'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {new Date(k.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {k.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => handleRevokeKey(k.keyId)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleActivateKey(k.keyId)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Activate</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* SECTION: ANALYTICS & AUDIT LOGS */}
      {section === 'analytics' && (
        <section className="space-y-8">
          {/* Metrics Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl p-6">
            <div>
              <div className="text-xs text-slate-500">Tracked Requests</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics?.totalRequests ?? 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Success Rate</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {analytics?.successRate ?? 100}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Avg Latency</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics?.avgLatencyMs ?? 0} ms
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">4xx / 5xx Responses</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics?.errorCount ?? 0}
              </div>
            </div>
          </div>

          {/* Endpoint Breakdown */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Endpoint Traffic Breakdown
              </h2>
              <button
                type="button"
                onClick={loadConsoleData}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Refresh Metrics
              </button>
            </div>
            {!analytics || analytics.byEndpoint.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No API traffic recorded yet.</div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-6 font-medium">Endpoint</th>
                    <th className="py-2.5 px-6 text-right font-medium">Requests</th>
                    <th className="py-2.5 px-6 text-right font-medium">Errors</th>
                    <th className="py-2.5 px-6 text-right font-medium">Avg Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.byEndpoint.map((row) => (
                    <tr key={row.endpoint} className="hover:bg-slate-50">
                      <td className="py-2.5 px-6 font-mono text-xs text-slate-900">{row.endpoint}</td>
                      <td className="py-2.5 px-6 text-right font-mono text-xs tabular-nums">
                        {row.count}
                      </td>
                      <td className="py-2.5 px-6 text-right font-mono text-xs tabular-nums">
                        {row.errors}
                      </td>
                      <td className="py-2.5 px-6 text-right font-mono text-xs tabular-nums">
                        {row.avgLatencyMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Security Audit Logs */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Security Audit Logs
              </h2>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter by event or app..."
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={logOutcomeFilter}
                  onChange={(e) => setLogOutcomeFilter(e.target.value as any)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Outcomes</option>
                  <option value="success">Success</option>
                  <option value="failure">Failure</option>
                  <option value="blocked">Blocked</option>
                </select>
              </div>
            </div>
            {filteredLogs.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No matching audit events found.</div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-6 font-medium">Event Type</th>
                    <th className="py-2.5 px-6 font-medium">Outcome</th>
                    <th className="py-2.5 px-6 font-medium">App ID</th>
                    <th className="py-2.5 px-6 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => (
                    <tr key={log.logId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-6 font-mono text-xs text-slate-900">{log.eventType}</td>
                      <td className="py-2.5 px-6 text-xs">
                        <span
                          className={
                            log.outcome === 'success'
                              ? 'text-emerald-700 font-medium'
                              : log.outcome === 'blocked'
                                ? 'text-amber-700 font-medium'
                                : 'text-red-700 font-medium'
                          }
                        >
                          {log.outcome === 'success'
                            ? 'Success'
                            : log.outcome === 'blocked'
                              ? 'Blocked'
                              : 'Failure'}
                        </span>
                      </td>
                      <td className="py-2.5 px-6 font-mono text-xs text-slate-500">
                        {log.appId || 'central'}
                      </td>
                      <td className="py-2.5 px-6 text-right font-mono text-xs text-slate-500 tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
    </main>
  );
};
