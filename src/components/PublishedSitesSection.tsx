import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Rocket,
  Trash2,
} from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import {
  buildProductManagerHtmlDemo,
  buildPublicCatalogHtmlDemo,
  buildStandaloneHtmlDemo,
} from '../lib/demoHtmlGenerator.ts';
import type {
  DeveloperApplication,
  HostingConfigInfo,
  PublishedSiteSummary,
} from '../types/platform.ts';

interface PublishedSitesSectionProps {
  apps: DeveloperApplication[];
  sites: PublishedSiteSummary[];
  hosting: HostingConfigInfo | null;
  onRefresh: () => Promise<void>;
  defaultApiServer: string;
}

export const PublishedSitesSection: React.FC<PublishedSitesSectionProps> = ({
  apps,
  sites,
  hosting,
  onRefresh,
  defaultApiServer,
}) => {
  const activeApps = apps.filter((a) => a.status === 'active');
  const ownApps = activeApps.filter((a) => !a.isSystemSandbox);
  const selectableApps = ownApps.length > 0 ? ownApps : activeApps;

  const [selectedAppId, setSelectedAppId] = useState(selectableApps[0]?.appId || '');
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [siteType, setSiteType] = useState<'public-store' | 'seller-admin' | 'oauth-login' | 'custom'>('public-store');
  const [htmlContent, setHtmlContent] = useState('');

  const [slugCheck, setSlugCheck] = useState<{
    checking: boolean;
    available?: boolean;
    message?: string;
  }>({ checking: false });
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishResult, setPublishResult] = useState<{
    site: PublishedSiteSummary;
    note: string;
  } | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAppId && selectableApps.length > 0) {
      setSelectedAppId(selectableApps[0].appId);
    }
  }, [apps]);

  const linkedApp = apps.find((a) => a.appId === selectedAppId) || null;

  const cleanSlugPreview = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : defaultApiServer;
  const renderRoot = hosting?.renderBaseUrl || 'https://sasapp-multiple-backend.onrender.com';
  const customRoot = hosting?.customBaseDomain || new URL(currentOrigin).host;

  const copyText = async (flag: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedFlag(flag);
    setTimeout(() => setCopiedFlag(null), 1800);
  };

  const handleLoadTemplate = (kind: 'public-store' | 'seller-admin' | 'oauth-login' | 'custom') => {
    setError(null);
    setSiteType(kind);
    const appNameSlug = (linkedApp?.name || 'my-app')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    const cid = linkedApp?.clientId || 'app_mywebsite_sandbox';

    if (kind === 'public-store') {
      if (!slug) setSlug(`${appNameSlug || 'store'}-shop`);
      if (!title) setTitle(`${linkedApp?.name || 'My'} Public Storefront`);
      setHtmlContent(buildPublicCatalogHtmlDemo(defaultApiServer, cid, linkedApp?.name || 'My Storefront'));
    } else if (kind === 'seller-admin') {
      if (!slug) setSlug(`${appNameSlug || 'store'}-admin`);
      if (!title) setTitle(`${linkedApp?.name || 'My'} Seller Admin Portal`);
      setHtmlContent(
        buildProductManagerHtmlDemo(
          defaultApiServer,
          cid,
          linkedApp?.name || 'Seller Admin Portal',
          linkedApp?.websiteUrl || ''
        )
      );
    } else if (kind === 'oauth-login') {
      if (!slug) setSlug(`${appNameSlug || 'site'}-login`);
      if (!title) setTitle(`${linkedApp?.name || 'My'} OAuth Site`);
      setHtmlContent(buildStandaloneHtmlDemo(defaultApiServer, cid));
    } else {
      if (!slug) setSlug(`${appNameSlug || 'custom'}-site`);
      if (!title) setTitle('Custom HTML Site');
      setHtmlContent(
        `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>My Hosted Page</title>\n</head>\n<body style="font-family:system-ui;padding:48px;max-width:720px;margin:0 auto;">\n  <h1>Hello from VanguardAuth Hosting</h1>\n  <p>Edit this HTML or paste any standalone HTML code to publish live instantly.</p>\n</body>\n</html>`
      );
    }
  };

  const handleCheckSlug = async () => {
    if (!cleanSlugPreview) return;
    setSlugCheck({ checking: true });
    try {
      const res = await platformApi.checkSiteSlug(cleanSlugPreview);
      setSlugCheck({
        checking: false,
        available: res.available,
        message: res.available
          ? res.ownedByCaller
            ? 'Yours — publishing will update this live site'
            : `"${res.slug}" is available`
          : `"${res.slug}" is already taken`,
      });
    } catch (err) {
      setSlugCheck({
        checking: false,
        available: false,
        message: err instanceof Error ? err.message : 'Invalid slug',
      });
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPublishResult(null);
    setPublishing(true);

    try {
      const res = await platformApi.publishSite({
        slug: cleanSlugPreview || slug,
        title: title.trim() || `${cleanSlugPreview} Site`,
        htmlContent,
        siteType,
        appId: linkedApp?.appId || '',
        clientId: linkedApp?.clientId || '',
      });
      setPublishResult({
        site: res.site,
        note: res.supabaseSync.note,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish HTML site.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteSite = async (siteId: string) => {
    setError(null);
    try {
      await platformApi.deleteSite(siteId);
      if (publishResult?.site.siteId === siteId) {
        setPublishResult(null);
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete site.');
    }
  };

  return (
    <section className="space-y-6">
      {/* Supabase Project & Subdomain Hosting Overview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>Direct HTML Publishing</span>
              <span aria-hidden="true">·</span>
              <span>Automatic Subdomain &amp; Live URLs</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700">
                Supabase Project: {hosting?.supabaseProjectId || 'bqqhyogshdbgwnoovvwh'}
              </span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Publish HTML Directly &amp; Generate Instant Live URLs / Subdomains
            </h2>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              Paste any custom HTML OR load your Storefront / Seller Admin / OAuth Login HTML in one click. Every published slug generates an immediate live route (<span className="font-mono text-slate-800">/sites/your-slug</span>), automatic subdomain routing (<span className="font-mono text-slate-800">your-slug.{customRoot}</span>), and automatically binds the URL to your linked App&apos;s OAuth allowlist &amp; CORS origins.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs space-y-1 shrink-0">
            <div className="text-slate-500">Connected Supabase Endpoint</div>
            <div className="font-mono text-slate-900">
              {hosting?.supabaseUrl || 'https://bqqhyogshdbgwnoovvwh.supabase.co'}
            </div>
            <div className="text-[11px] text-slate-500">
              Key: <span className="font-mono">{hosting?.supabasePublishableKeyPrefix || 'sb_publishable_m5U6-X...'}</span>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
          {error}
        </div>
      )}

      {publishResult && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-emerald-900">
                Published &amp; Live: {publishResult.site.title} ({publishResult.site.slug})
              </div>
              <div className="text-xs text-emerald-700 mt-0.5">{publishResult.note}</div>
            </div>
            <a
              href={publishResult.site.urls.instantUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shrink-0 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Live Site</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Instant Live URL (Current Domain)</div>
                <div className="font-mono text-slate-900 truncate">
                  {publishResult.site.urls.instantUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('res-instant', publishResult.site.urls.instantUrl)}
                className="text-blue-700 font-medium hover:underline cursor-pointer shrink-0"
              >
                {copiedFlag === 'res-instant' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Render Production Live URL</div>
                <div className="font-mono text-slate-900 truncate">
                  {publishResult.site.urls.renderInstantUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('res-render', publishResult.site.urls.renderInstantUrl)}
                className="text-blue-700 font-medium hover:underline cursor-pointer shrink-0"
              >
                {copiedFlag === 'res-render' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">
                  Automatic Subdomain URL {hosting?.customBaseDomain ? '(Active)' : '(Requires custom wildcard domain on Render)'}
                </div>
                <div className="font-mono text-slate-900 truncate">
                  {publishResult.site.urls.subdomainUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('res-sub', publishResult.site.urls.subdomainUrl)}
                className="text-blue-700 font-medium hover:underline cursor-pointer shrink-0"
              >
                {copiedFlag === 'res-sub' ? 'Copied' : 'Copy'}
              </button>
            </div>

            {publishResult.site.urls.supabaseUrl && (
              <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Supabase Storage Public URL</div>
                  <div className="font-mono text-slate-900 truncate">
                    {publishResult.site.urls.supabaseUrl}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('res-supa', publishResult.site.urls.supabaseUrl)}
                  className="text-blue-700 font-medium hover:underline cursor-pointer shrink-0"
                >
                  {copiedFlag === 'res-supa' ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* HTML Publisher Form */}
      <form
        onSubmit={handlePublish}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              HTML Publisher &amp; Subdomain Creator
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose a template below to auto-fill ready HTML, or paste any HTML code manually.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleLoadTemplate('public-store')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Load Public Storefront
            </button>
            <button
              type="button"
              onClick={() => handleLoadTemplate('seller-admin')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Load Seller Admin
            </button>
            <button
              type="button"
              onClick={() => handleLoadTemplate('oauth-login')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Load OAuth Login HTML
            </button>
            <button
              type="button"
              onClick={() => handleLoadTemplate('custom')}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Starter Custom HTML
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subdomain / URL Slug
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSlugCheck({ checking: false });
                }}
                placeholder="e.g. rahul-electronics"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleCheckSlug}
                disabled={!cleanSlugPreview || slugCheck.checking}
                className="px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {slugCheck.checking ? '...' : 'Check'}
              </button>
            </div>
            {slugCheck.message && (
              <p
                className={`mt-1 text-[11px] font-medium ${
                  slugCheck.available ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {slugCheck.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Site Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rahul Electronics Storefront"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Link to Application (Auto-Registers OAuth &amp; CORS)
            </label>
            <select
              value={selectedAppId}
              onChange={(e) => setSelectedAppId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Standalone (No linked app)</option>
              {selectableApps.map((a) => (
                <option key={a.appId} value={a.appId}>
                  {a.name} ({a.clientId})
                </option>
              ))}
            </select>
          </div>
        </div>

        {cleanSlugPreview && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            <div className="truncate">
              <span className="text-slate-500 mr-1.5">Live Path URL:</span>
              <span className="font-mono text-slate-900">
                {renderRoot}/sites/{cleanSlugPreview}
              </span>
            </div>
            <div className="truncate">
              <span className="text-slate-500 mr-1.5">Subdomain Pattern:</span>
              <span className="font-mono text-slate-900">
                https://{cleanSlugPreview}.{customRoot}
              </span>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-medium text-slate-700">
              HTML Source Code (Complete single-file HTML)
            </label>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {htmlContent.length.toLocaleString()} chars
            </span>
          </div>
          <textarea
            rows={10}
            required
            value={htmlContent}
            onChange={(e) => setHtmlContent(e.target.value)}
            placeholder="Click one of the template buttons above or paste your full <!DOCTYPE html>...</html> code here"
            className="w-full px-3.5 py-3 text-xs font-mono border border-slate-300 rounded-lg bg-slate-900 text-slate-100 leading-relaxed"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={publishing || !slug.trim() || !htmlContent.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>{publishing ? 'Publishing Live...' : 'Publish HTML & Create Subdomain'}</span>
          </button>
          <span className="text-xs text-slate-500">
            Re-publishing the same slug updates the live site instantaneously.
          </span>
        </div>
      </form>

      {/* Live Published Sites Directory */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Published Sites &amp; Subdomains ({sites.length})
            </h3>
            <p className="text-xs text-slate-500">
              Copy and share these URLs anywhere — Render /sites/ routes are immediately live worldwide.
            </p>
          </div>
        </div>

        {sites.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No HTML sites published yet. Load a Storefront, Seller Admin, or OAuth template above and publish your first live URL.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sites.map((site) => (
              <div key={site.siteId} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="text-emerald-700 font-medium">Live</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700">{site.slug}</span>
                    <span aria-hidden="true">·</span>
                    <span>{site.siteType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{site.viewsCount} views</span>
                    {site.clientId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{site.clientId}</span>
                      </>
                    )}
                  </div>
                  <div className="font-display text-base font-semibold text-slate-900 truncate">
                    {site.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="flex items-center gap-1.5 font-mono text-slate-700">
                      <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate max-w-md">{site.urls.renderInstantUrl}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`url-${site.siteId}`, site.urls.renderInstantUrl)}
                        className="text-blue-600 hover:underline font-sans font-medium cursor-pointer"
                      >
                        {copiedFlag === `url-${site.siteId}` ? (
                          <Check className="w-3.5 h-3.5 inline text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 inline" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-slate-500">
                      <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate max-w-xs">{site.urls.subdomainUrl}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`sub-${site.siteId}`, site.urls.subdomainUrl)}
                        className="text-blue-600 hover:underline font-sans font-medium cursor-pointer"
                      >
                        {copiedFlag === `sub-${site.siteId}` ? 'Copied' : 'Copy Subdomain'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={site.urls.instantUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Live</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSlug(site.slug);
                      setTitle(site.title);
                      setSiteType(site.siteType);
                      if (site.appId) setSelectedAppId(site.appId);
                      handleLoadTemplate(site.siteType);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Reload Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSite(site.siteId)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 px-2.5 py-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
