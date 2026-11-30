import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  Code2,
  Copy,
  Download,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import { buildProductStoreHtmlDemo } from '../lib/demoHtmlGenerator.ts';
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

  // Ready HTML & Public API generator state
  const [showHtmlPanel, setShowHtmlPanel] = useState(false);
  const [htmlClientId, setHtmlClientId] = useState(selectableApps[0]?.clientId || '');
  const [htmlApiServer, setHtmlApiServer] = useState(defaultApiServer);
  const [storeTitle, setStoreTitle] = useState('My Product Showcase');
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);

  useEffect(() => {
    if (!appId && selectableApps.length > 0) {
      setAppId(selectableApps[0].appId);
    }
    if (!htmlClientId && selectableApps.length > 0) {
      setHtmlClientId(selectableApps[0].clientId);
    }
  }, [apps]);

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

  const generatedStoreHtml = htmlClientId
    ? buildProductStoreHtmlDemo(htmlApiServer, htmlClientId, storeTitle)
    : '';
  const publicProductsEndpoint = htmlClientId
    ? `${htmlApiServer.replace(/\/+$/, '')}/api/v1/public/products?clientId=${encodeURIComponent(htmlClientId)}`
    : '';

  const handleDownloadStoreHtml = () => {
    if (!generatedStoreHtml) return;
    const blob = new Blob([generatedStoreHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanguard-products-${htmlClientId}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          Upload multi-image product galleries to ImgBB, add full product details &amp; specs, fetch via public API, and export a ready-to-deploy HTML storefront.
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowHtmlPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{showHtmlPanel ? 'Hide Store HTML' : 'Get Ready Product HTML'}</span>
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

      {/* Ready Product Catalog HTML & API Export Panel */}
      {showHtmlPanel && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Standalone Product Catalog &amp; Multi-Image Gallery HTML
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Deploy this single HTML file anywhere (Vercel, Netlify, localhost). Visitors browse products &amp; ImgBB galleries, while signed-in owners can add, edit, delete products, and upload multiple images to ImgBB right from that external site.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!generatedStoreHtml}
                onClick={() => copyText('store-html', generatedStoreHtml)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedFlag === 'store-html' ? 'Copied HTML' : 'Copy HTML'}</span>
              </button>
              <button
                type="button"
                disabled={!generatedStoreHtml}
                onClick={handleDownloadStoreHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .html</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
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
                Storefront Title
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
                Public API Server URL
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

          {publicProductsEndpoint && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs">
              <div className="font-mono text-slate-700 truncate">
                <span className="text-slate-500 mr-2">GET</span>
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

          {generatedStoreHtml && (
            <pre className="bg-slate-900 text-slate-100 rounded-lg p-3 text-xs font-mono overflow-x-auto max-h-64">
              {generatedStoreHtml}
            </pre>
          )}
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
