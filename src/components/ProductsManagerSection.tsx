import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  MailPlus,
  Pencil,
  Plus,
  Rocket,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import {
  buildProductManagerHtmlDemo,
  buildPublicCatalogHtmlDemo,
} from '../lib/demoHtmlGenerator.ts';
import type {
  DeveloperApplication,
  DeveloperProduct,
  ProductImage,
  ProductSpec,
} from '../types/platform.ts';

interface ProductsManagerSectionProps {
  apps: DeveloperApplication[];
  products: DeveloperProduct[];
  onRefresh: () => Promise<void>;
  defaultApiServer: string;
  publicRenderUrl: string;
  ownerEmail?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const ProductsManagerSection: React.FC<ProductsManagerSectionProps> = ({
  apps,
  products,
  onRefresh,
  defaultApiServer,
  publicRenderUrl,
  ownerEmail,
}) => {
  const activeApps = apps.filter((a) => a.status === 'active');
  const ownActiveApps = activeApps.filter((a) => !a.isSystemSandbox);
  const selectableApps = ownActiveApps.length > 0 ? ownActiveApps : activeApps;

  const [imgbbConfigured, setImgbbConfigured] = useState<boolean | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  const [appId, setAppId] = useState(selectableApps[0]?.appId || '');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState('General');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('0');
  const [currency, setCurrency] = useState('INR');
  const [inStock, setInStock] = useState(true);
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [description, setDescription] = useState('');
  const [specs, setSpecs] = useState<ProductSpec[]>([{ label: '', value: '' }]);
  const [images, setImages] = useState<ProductImage[]>([]);
  const [manualUrl, setManualUrl] = useState('');

  const [uploadingStatus, setUploadingStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ready 2-Site HTML & Gmail Access Control state
  const [showHtmlPanel, setShowHtmlPanel] = useState(false);
  const [htmlClientId, setHtmlClientId] = useState(selectableApps[0]?.clientId || '');
  const [htmlApiServer, setHtmlApiServer] = useState(defaultApiServer);
  const [storeTitle, setStoreTitle] = useState('My Product Showcase');
  const [htmlTab, setHtmlTab] = useState<'public' | 'seller'>('public');
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);

  const selectedHtmlApp =
    apps.find((a) => a.clientId === htmlClientId) || selectableApps[0] || null;
  const [editPublicUrl, setEditPublicUrl] = useState(selectedHtmlApp?.websiteUrl || '');
  const [editManagerUrl, setEditManagerUrl] = useState(selectedHtmlApp?.managerPortalUrl || '');
  const [allowedEmails, setAllowedEmails] = useState<string[]>(
    selectedHtmlApp?.allowedManagerEmails || []
  );
  const [emailInput, setEmailInput] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);
  const [accessSavedMsg, setAccessSavedMsg] = useState<string | null>(null);
  const [publicSlug, setPublicSlug] = useState('');
  const [sellerSlug, setSellerSlug] = useState('');
  const [publishingKind, setPublishingKind] = useState<'public' | 'seller' | null>(null);
  const [publishedLinks, setPublishedLinks] = useState<{
    public?: { liveUrl: string; renderUrl: string; subdomainUrl: string };
    seller?: { liveUrl: string; renderUrl: string; subdomainUrl: string };
  }>({});

  useEffect(() => {
    if (!appId && selectableApps.length > 0) {
      setAppId(selectableApps[0].appId);
    }
    if (!htmlClientId && selectableApps.length > 0) {
      setHtmlClientId(selectableApps[0].clientId);
    }
  }, [apps]);

  useEffect(() => {
    const matched = apps.find((a) => a.clientId === htmlClientId);
    if (matched) {
      setEditPublicUrl(matched.websiteUrl || '');
      setEditManagerUrl(matched.managerPortalUrl || '');
      setAllowedEmails(matched.allowedManagerEmails || []);
      setAccessSavedMsg(null);
      const baseSlug = matched.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 22) || 'my-site';
      setPublicSlug(`${baseSlug}-shop`);
      setSellerSlug(`${baseSlug}-admin`);
    }
  }, [htmlClientId, apps]);

  useEffect(() => {
    platformApi
      .getImgbbStatus()
      .then((res) => setImgbbConfigured(res.configured))
      .catch(() => setImgbbConfigured(null));
  }, []);

  const copyText = async (flag: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedFlag(flag);
    setTimeout(() => setCopiedFlag(null), 1800);
  };

  const addEmailsFromInput = () => {
    const tokens = emailInput
      .split(/[\s,;]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (tokens.length === 0) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalid = tokens.filter((t) => !emailRegex.test(t));
    if (invalid.length > 0) {
      setError(`Invalid email format: ${invalid.join(', ')}`);
      return;
    }

    setError(null);
    setAllowedEmails((prev) => Array.from(new Set([...prev, ...tokens])));
    setEmailInput('');
    setAccessSavedMsg(null);
  };

  const handleRemoveEmail = (targetEmail: string) => {
    setAllowedEmails((prev) => prev.filter((item) => item !== targetEmail));
    setAccessSavedMsg(null);
  };

  const handleSaveSiteAccess = async () => {
    if (!selectedHtmlApp) return;
    setError(null);
    setAccessSavedMsg(null);

    // Automatically include any email still typed in the input field before saving
    let nextEmails = allowedEmails;
    if (emailInput.trim()) {
      const tokens = emailInput
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const invalid = tokens.filter((t) => !emailRegex.test(t));
      if (invalid.length > 0) {
        setError(`Invalid email format: ${invalid.join(', ')}`);
        return;
      }
      nextEmails = Array.from(new Set([...allowedEmails, ...tokens]));
      setAllowedEmails(nextEmails);
      setEmailInput('');
    }

    setSavingAccess(true);
    try {
      await platformApi.updateApplication(selectedHtmlApp.appId, {
        websiteUrl: editPublicUrl.trim(),
        managerPortalUrl: editManagerUrl.trim(),
        allowedManagerEmails: nextEmails,
      });
      await onRefresh();
      setAccessSavedMsg(
        'Saved! Both URLs and authorized Gmail accounts are active. Unauthorized users will receive 403 Forbidden.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save URLs and Gmail access.');
    } finally {
      setSavingAccess(false);
    }
  };

  const resetForm = () => {
    setEditingProductId(null);
    setAppId(selectableApps[0]?.appId || '');
    setTitle('');
    setSubtitle('');
    setCategory('General');
    setSku('');
    setPrice('0');
    setCurrency('INR');
    setInStock(true);
    setStatus('published');
    setDescription('');
    setSpecs([{ label: '', value: '' }]);
    setImages([]);
    setManualUrl('');
    setError(null);
  };

  const startEditProduct = (p: DeveloperProduct) => {
    setEditingProductId(p.productId);
    setAppId(p.appId);
    setTitle(p.title);
    setSubtitle(p.subtitle);
    setCategory(p.category);
    setSku(p.sku);
    setPrice(String(p.price));
    setCurrency(p.currency || 'INR');
    setInStock(p.inStock);
    setStatus(p.status);
    setDescription(p.description);
    setSpecs(p.specs.length > 0 ? p.specs : [{ label: '', value: '' }]);
    setImages(p.images);
    setShowForm(true);
    setError(null);
  };

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);

    try {
      const uploaded: ProductImage[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadingStatus(`Uploading image ${i + 1} of ${files.length} to ImgBB...`);
        const base64 = await readFileAsDataUrl(file);
        const res = await platformApi.uploadToImgbb({
          appId,
          imageBase64: base64,
          name: file.name.replace(/\.[^.]+$/, ''),
        });
        uploaded.push({
          imageId: res.image.imageId,
          url: res.image.url,
          thumbUrl: res.image.thumbUrl || res.image.url,
          caption: '',
          provider: 'imgbb',
        });
      }
      setImages((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ImgBB upload failed.');
    } finally {
      setUploadingStatus(null);
      e.target.value = '';
    }
  };

  const handleAddExternalUrl = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setError('Image URL must start with https:// or http://');
        return;
      }
      setImages((prev) => [
        ...prev,
        {
          imageId: `ext_${Date.now()}_${prev.length}`,
          url: trimmed,
          thumbUrl: trimmed,
          caption: '',
          provider: trimmed.includes('ibb.co') ? 'imgbb' : 'external',
        },
      ]);
      setManualUrl('');
      setError(null);
    } catch {
      setError('Enter a valid http:// or https:// image URL.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const cleanedSpecs = specs
      .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
      .filter((s) => s.label && s.value);

    try {
      if (editingProductId) {
        await platformApi.updateProduct(editingProductId, {
          title: title.trim(),
          subtitle: subtitle.trim(),
          description: description.trim(),
          category: category.trim() || 'General',
          sku: sku.trim(),
          price: Number(price) || 0,
          currency,
          inStock,
          status,
          specs: cleanedSpecs,
          images,
        });
      } else {
        await platformApi.createProduct({
          appId,
          title: title.trim(),
          subtitle: subtitle.trim(),
          description: description.trim(),
          category: category.trim() || 'General',
          sku: sku.trim(),
          price: Number(price) || 0,
          currency,
          inStock,
          status,
          specs: cleanedSpecs,
          images,
        });
      }
      resetForm();
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setError(null);
    try {
      await platformApi.deleteProduct(productId);
      if (editingProductId === productId) {
        resetForm();
        setShowForm(false);
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product.');
    }
  };

  const generatedPublicHtml = htmlClientId
    ? buildPublicCatalogHtmlDemo(htmlApiServer, htmlClientId, storeTitle)
    : '';
  const generatedSellerHtml = htmlClientId
    ? buildProductManagerHtmlDemo(htmlApiServer, htmlClientId, storeTitle, editPublicUrl)
    : '';
  const activeHtmlCode = htmlTab === 'public' ? generatedPublicHtml : generatedSellerHtml;
  const publicProductsEndpoint = htmlClientId
    ? `${htmlApiServer.replace(/\/+$/, '')}/api/v1/public/products?clientId=${encodeURIComponent(htmlClientId)}`
    : '';

  const handleDownloadHtml = (kind: 'public' | 'seller') => {
    const content = kind === 'public' ? generatedPublicHtml : generatedSellerHtml;
    if (!content) return;
    const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      kind === 'public'
        ? `vanguard-public-store-${htmlClientId}.html`
        : `vanguard-seller-admin-${htmlClientId}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePublishDirectly = async (kind: 'public' | 'seller') => {
    if (!selectedHtmlApp) return;
    const content = kind === 'public' ? generatedPublicHtml : generatedSellerHtml;
    const chosenSlug = (kind === 'public' ? publicSlug : sellerSlug).trim();
    if (!content || !chosenSlug) return;

    setError(null);
    setPublishingKind(kind);
    try {
      const res = await platformApi.publishSite({
        slug: chosenSlug,
        title: `${storeTitle} (${kind === 'public' ? 'Storefront' : 'Seller Admin'})`,
        htmlContent: content,
        siteType: kind === 'public' ? 'public-store' : 'seller-admin',
        appId: selectedHtmlApp.appId,
        clientId: selectedHtmlApp.clientId,
      });
      setPublishedLinks((prev) => ({
        ...prev,
        [kind]: {
          liveUrl: res.site.urls.instantUrl,
          renderUrl: res.site.urls.renderInstantUrl,
          subdomainUrl: res.site.urls.subdomainUrl,
        },
      }));
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish live HTML.');
    } finally {
      setPublishingKind(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          Upload multi-image product galleries to ImgBB, add full product details &amp; specs, assign authorized Gmail accounts per app, and export 2 separate standalone HTML sites (Public Storefront + Seller Admin Portal).
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowHtmlPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{showHtmlPanel ? 'Hide 2 HTML Sites' : 'Get 2 Ready HTML Sites & Gmail Access'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (showForm && editingProductId) {
                resetForm();
              } else {
                setShowForm((v) => !v);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Product</span>
          </button>
        </div>
      </div>

      {imgbbConfigured === false && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
          <strong>ImgBB Setup Required for File Uploads:</strong> Set <code className="font-mono">IMGBB_API_KEY</code> in your server Environment Variables (AI Studio Secrets / Render Dashboard) to upload files directly to ImgBB. Meanwhile, you can also paste existing <code className="font-mono">https://</code> image links below.
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Ready 2-Site HTML & Multi-Gmail Access Control Panel */}
      {showHtmlPanel && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Separate Public Storefront &amp; Authorized Seller Admin Setup
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Split your catalog into two separate URLs: visitors see the Public Storefront HTML (view-only), while only the listed Gmail accounts can sign in to the Seller Admin HTML to add, edit, delete products, and upload ImgBB photos.
            </p>
          </div>

          {/* Step 1: Select App, Configure URLs & Multi-Gmail Access */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>Step 1 · Target App, Both Site URLs &amp; Authorized Seller Gmails</span>
              </div>
              {selectedHtmlApp?.isSystemSandbox && (
                <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  System Sandbox (Read-only config — create a Developer App for custom Gmails)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Application (Client ID)
                </label>
                <select
                  value={htmlClientId}
                  onChange={(e) => setHtmlClientId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                >
                  {selectableApps.map((a) => (
                    <option key={a.appId} value={a.clientId}>
                      {a.name} ({a.clientId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Public Storefront URL (Visitors)
                </label>
                <input
                  type="url"
                  value={editPublicUrl}
                  disabled={selectedHtmlApp?.isSystemSandbox}
                  onChange={(e) => {
                    setEditPublicUrl(e.target.value);
                    setAccessSavedMsg(null);
                  }}
                  placeholder="https://my-public-shop.vercel.app/"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Seller Admin Portal URL (Add/Edit Site)
                </label>
                <input
                  type="url"
                  value={editManagerUrl}
                  disabled={selectedHtmlApp?.isSystemSandbox}
                  onChange={(e) => {
                    setEditManagerUrl(e.target.value);
                    setAccessSavedMsg(null);
                  }}
                  placeholder="https://my-seller-admin.vercel.app/"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>
            </div>

            {/* Multiple Authorized Seller Gmails */}
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <label className="text-xs font-medium text-slate-700">
                  Authorized Seller Gmail Accounts (Multiple Gmails allowed for this App / URL)
                </label>
                {ownerEmail && (
                  <span className="text-[11px] text-slate-500">
                    App Owner (<span className="font-mono text-slate-700">{ownerEmail}</span>) always has access
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={emailInput}
                  disabled={selectedHtmlApp?.isSystemSandbox}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEmailsFromInput();
                    }
                  }}
                  placeholder="Enter Gmail address(es) e.g. seller1@gmail.com, seller2@gmail.com"
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
                <button
                  type="button"
                  disabled={selectedHtmlApp?.isSystemSandbox}
                  onClick={addEmailsFromInput}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <MailPlus className="w-3.5 h-3.5" />
                  <span>Add Gmail</span>
                </button>
                <button
                  type="button"
                  disabled={savingAccess || !selectedHtmlApp || selectedHtmlApp.isSystemSandbox}
                  onClick={handleSaveSiteAccess}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingAccess ? 'Saving...' : 'Save URLs & Seller Gmails'}</span>
                </button>
              </div>

              {allowedEmails.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {allowedEmails.map((em) => (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 text-slate-800 rounded-md"
                    >
                      <span>{em}</span>
                      {!selectedHtmlApp?.isSystemSandbox && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEmail(em)}
                          title={`Remove ${em}`}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  No extra seller Gmails added yet — currently only the App Owner can sign in to the Seller Admin site.
                </p>
              )}

              {accessSavedMsg && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                  {accessSavedMsg}
                </div>
              )}
            </div>
          </div>

          {/* Step 2: 2 Separate Standalone HTML Exports */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Storefront / Portal Brand Title
                </label>
                <input
                  type="text"
                  value={storeTitle}
                  onChange={(e) => setStoreTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Backend API Server URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={htmlApiServer}
                    onChange={(e) => setHtmlApiServer(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setHtmlApiServer(publicRenderUrl)}
                    className="px-2.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Render URL
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* HTML #1: Public Storefront */}
              <div
                onClick={() => setHtmlTab('public')}
                className={`border rounded-xl p-4 space-y-3 cursor-pointer transition-colors ${
                  htmlTab === 'public'
                    ? 'border-blue-500 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-blue-700">HTML #1 · Visitors / Customers</div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 mt-0.5">
                      Public Storefront Showcase (View-Only)
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      Anyone can browse products, search categories, and view multi-image ImgBB galleries. Contains zero edit or upload buttons.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!generatedPublicHtml}
                    onClick={(e) => {
                      e.stopPropagation();
                      setHtmlTab('public');
                      void copyText('public-html', generatedPublicHtml);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedFlag === 'public-html' ? 'Copied Public HTML' : 'Copy HTML'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!generatedPublicHtml}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadHtml('public');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>

                {/* 1-Click Direct Publish & Subdomain for Storefront */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pt-2 border-t border-slate-200/80 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={publicSlug}
                      onChange={(e) => setPublicSlug(e.target.value)}
                      placeholder="storefront-slug"
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      disabled={publishingKind === 'public' || !generatedPublicHtml || !publicSlug.trim()}
                      onClick={() => void handlePublishDirectly('public')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>{publishingKind === 'public' ? 'Publishing...' : 'Publish Live'}</span>
                    </button>
                  </div>
                  {publishedLinks.public && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-[11px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-emerald-900 truncate">
                          {publishedLinks.public.renderUrl}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void copyText('pub-live-url', publishedLinks.public!.renderUrl)
                            }
                            className="text-blue-700 font-semibold hover:underline cursor-pointer"
                          >
                            {copiedFlag === 'pub-live-url' ? 'Copied' : 'Copy'}
                          </button>
                          <a
                            href={publishedLinks.public.liveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-emerald-800 font-semibold hover:underline"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* HTML #2: Seller Admin Portal */}
              <div
                onClick={() => setHtmlTab('seller')}
                className={`border rounded-xl p-4 space-y-3 cursor-pointer transition-colors ${
                  htmlTab === 'seller'
                    ? 'border-blue-500 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-emerald-700">HTML #2 · Authorized Gmails Only</div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 mt-0.5">
                      Seller Admin Product Manager (Add / Edit + ImgBB)
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      Deploy on a separate admin URL. Only the owner &amp; {allowedEmails.length} listed Gmail(s) can sign in to upload photos and manage products.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!generatedSellerHtml}
                    onClick={(e) => {
                      e.stopPropagation();
                      setHtmlTab('seller');
                      void copyText('seller-html', generatedSellerHtml);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedFlag === 'seller-html' ? 'Copied Seller HTML' : 'Copy HTML'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!generatedSellerHtml}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadHtml('seller');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>

                {/* 1-Click Direct Publish & Subdomain for Seller Admin */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pt-2 border-t border-slate-200/80 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={sellerSlug}
                      onChange={(e) => setSellerSlug(e.target.value)}
                      placeholder="seller-admin-slug"
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      disabled={publishingKind === 'seller' || !generatedSellerHtml || !sellerSlug.trim()}
                      onClick={() => void handlePublishDirectly('seller')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>{publishingKind === 'seller' ? 'Publishing...' : 'Publish Live'}</span>
                    </button>
                  </div>
                  {publishedLinks.seller && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-[11px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-emerald-900 truncate">
                          {publishedLinks.seller.renderUrl}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void copyText('seller-live-url', publishedLinks.seller!.renderUrl)
                            }
                            className="text-blue-700 font-semibold hover:underline cursor-pointer"
                          >
                            {copiedFlag === 'seller-live-url' ? 'Copied' : 'Copy'}
                          </button>
                          <a
                            href={publishedLinks.seller.liveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-emerald-800 font-semibold hover:underline"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {publicProductsEndpoint && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs">
                <div className="font-mono text-slate-700 truncate">
                  <span className="text-slate-500 mr-2">PUBLIC GET API</span>
                  {publicProductsEndpoint}
                </div>
                <button
                  type="button"
                  onClick={() => copyText('api-url', publicProductsEndpoint)}
                  className="text-blue-700 font-medium hover:underline cursor-pointer shrink-0"
                >
                  {copiedFlag === 'api-url' ? 'Copied API URL' : 'Copy API Endpoint'}
                </button>
              </div>
            )}

            {activeHtmlCode && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-600">
                  Previewing:{' '}
                  <span className="text-slate-900 font-semibold">
                    {htmlTab === 'public'
                      ? 'HTML #1 — Public Storefront (View-Only)'
                      : 'HTML #2 — Seller Admin Portal (Authorized Gmails Only)'}
                  </span>
                </div>
                <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto max-h-60">
                  {activeHtmlCode}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Product Form */}
      {showForm && (
        <form
          onSubmit={handleSaveProduct}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {editingProductId ? 'Edit Product & Image Gallery' : 'Create Product with Multi-Image ImgBB Gallery'}
            </h2>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Application</label>
              <select
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                disabled={Boolean(editingProductId)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
              >
                {selectableApps.map((a) => (
                  <option key={a.appId} value={a.appId}>
                    {a.name} ({a.clientId})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Wireless Noise-Canceling Headphones"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Short Subtitle</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="40-hour battery life with multipoint Bluetooth 5.3"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Electronics"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Price</label>
              <div className="flex items-center gap-2">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SKU (optional)</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU-WH-100"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Visibility &amp; Stock</label>
              <div className="flex items-center gap-4 h-9">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="published">Published (Live in API)</option>
                  <option value="draft">Draft (Hidden)</option>
                </select>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStock}
                    onChange={(e) => setInStock(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>In Stock</span>
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Full Product Description &amp; Details
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write detailed product description, box contents, and highlights..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {/* Multi-Image ImgBB Uploader */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Product Image Gallery ({images.length} images attached — uploaded to ImgBB)
                </div>
                <p className="text-xs text-slate-500">
                  Select multiple photos at once; the first image serves as the primary cover photo.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload Multiple Photos to ImgBB</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleMultiFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {uploadingStatus && (
              <div className="text-xs text-blue-700 font-medium">{uploadingStatus}</div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="url"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="Or paste an existing image URL (e.g. https://i.ibb.co/...)"
                className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddExternalUrl}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                {images.map((img, idx) => (
                  <div
                    key={img.imageId || idx}
                    className="border border-slate-200 rounded-lg p-2.5 flex gap-3 items-start bg-slate-50"
                  >
                    <img
                      src={img.thumbUrl || img.url}
                      alt={img.caption || `Product image ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-md object-cover border border-slate-200 shrink-0 bg-white"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{idx === 0 ? 'Cover Photo' : `Photo #${idx + 1}`} · {img.provider}</span>
                        <div className="flex items-center gap-1.5">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setImages((prev) => {
                                  const next = [...prev];
                                  const [picked] = next.splice(idx, 1);
                                  next.unshift(picked);
                                  return next;
                                });
                              }}
                              title="Set as Cover Photo"
                              className="text-blue-600 hover:text-blue-800 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            title="Remove photo"
                            className="text-red-600 hover:text-red-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={img.caption}
                        onChange={(e) =>
                          setImages((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, caption: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Optional caption..."
                        className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Product Specifications Builder */}
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-900">
                Specifications &amp; Extra Details (optional)
              </div>
              <button
                type="button"
                onClick={() => setSpecs((prev) => [...prev, { label: '', value: '' }])}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                + Add Detail Row
              </button>
            </div>
            <div className="space-y-2">
              {specs.map((spec, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={spec.label}
                    onChange={(e) =>
                      setSpecs((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                      )
                    }
                    placeholder="Detail name (e.g. Color, Size, Warranty)"
                    className="sm:col-span-5 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) =>
                      setSpecs((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, value: e.target.value } : row))
                      )
                    }
                    placeholder="Value (e.g. Matte Black, 2 Years)"
                    className="sm:col-span-6 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSpecs((prev) =>
                        prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ label: '', value: '' }]
                      )
                    }
                    className="sm:col-span-1 text-xs text-red-600 hover:text-red-800 cursor-pointer justify-self-end"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || Boolean(uploadingStatus) || !appId}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving Product...' : editingProductId ? 'Update Product' : 'Save Product'}
            </button>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Product Catalog List */}
      {products.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm text-slate-600">
            No products created yet. Add your first product with multiple ImgBB photos and details.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            Create First Product
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {products.map((product) => {
            const cover = product.images[0];
            return (
              <div
                key={product.productId}
                className="bg-white border border-slate-200 rounded-xl p-5 flex gap-4 items-start"
              >
                <div className="w-24 h-24 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                  {cover ? (
                    <img
                      src={cover.thumbUrl || cover.url}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400">No Image</span>
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className={
                          product.status === 'published'
                            ? 'text-emerald-700 font-medium'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {product.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.images.length} photos</span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      {product.currency} {product.price}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                    {product.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {product.subtitle || product.description || 'No description'}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="font-mono text-[11px] text-slate-400 truncate">
                      {product.productId} · {product.clientId}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditProduct(product)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product.productId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
