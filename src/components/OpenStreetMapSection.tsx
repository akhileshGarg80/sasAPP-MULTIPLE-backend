import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Globe,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Trash2,
} from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import {
  buildPublicOsmViewerHtmlDemo,
  buildSmartOsmCollectorHtmlDemo,
} from '../lib/demoHtmlGenerator.ts';
import type {
  DeveloperApplication,
  MapLocationItem,
  MapSyncResult,
} from '../types/platform.ts';

interface OpenStreetMapSectionProps {
  apps: DeveloperApplication[];
  locations: MapLocationItem[];
  onRefresh: () => Promise<void>;
  defaultApiServer: string;
  publicRenderUrl: string;
}

const DEFAULT_CUSTOM_JSON = JSON.stringify(
  {
    openHours: '09:00 - 21:00',
    rating: 4.8,
    deliveryAvailable: true,
  },
  null,
  2
);

function buildSafePopupElement(loc: MapLocationItem): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.minWidth = '200px';
  wrap.style.maxWidth = '260px';

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.style.fontSize = '13px';
  title.style.color = '#0f172a';
  title.textContent = loc.title;
  wrap.appendChild(title);

  const meta = document.createElement('div');
  meta.style.fontSize = '11px';
  meta.style.color = '#2563eb';
  meta.style.marginTop = '2px';
  meta.textContent = `${loc.category || 'General'} · ${loc.source}`;
  wrap.appendChild(meta);

  if (loc.address) {
    const addr = document.createElement('div');
    addr.style.fontSize = '11px';
    addr.style.color = '#475569';
    addr.style.marginTop = '4px';
    addr.textContent = loc.address;
    wrap.appendChild(addr);
  }

  if (loc.description) {
    const desc = document.createElement('div');
    desc.style.fontSize = '11px';
    desc.style.color = '#334155';
    desc.style.marginTop = '4px';
    desc.textContent = loc.description;
    wrap.appendChild(desc);
  }

  if (loc.payload && Object.keys(loc.payload).length > 0) {
    const pre = document.createElement('pre');
    pre.style.background = '#f1f5f9';
    pre.style.padding = '6px';
    pre.style.borderRadius = '6px';
    pre.style.fontSize = '10px';
    pre.style.marginTop = '6px';
    pre.style.whiteSpace = 'pre-wrap';
    pre.style.wordBreak = 'break-word';
    pre.textContent = JSON.stringify(loc.payload, null, 2);
    wrap.appendChild(pre);
  }

  return wrap;
}

export const OpenStreetMapSection: React.FC<OpenStreetMapSectionProps> = ({
  apps,
  locations,
  onRefresh,
  defaultApiServer,
  publicRenderUrl,
}) => {
  const activeApps = apps.filter((a) => a.status === 'active');
  const ownApps = activeApps.filter((a) => !a.isSystemSandbox);
  const selectableApps = ownApps.length > 0 ? ownApps : activeApps;

  const [selectedAppId, setSelectedAppId] = useState(selectableApps[0]?.appId || '');
  const [apiServer, setApiServer] = useState(defaultApiServer || publicRenderUrl);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [searchFilter, setSearchFilter] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Store');
  const [latitude, setLatitude] = useState('28.6139');
  const [longitude, setLongitude] = useState('77.2090');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('featured, verified');
  const [payloadJson, setPayloadJson] = useState(DEFAULT_CUSTOM_JSON);
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [savingPin, setSavingPin] = useState(false);

  // Nominatim search
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<
    Array<{ display_name: string; lat: string; lon: string }>
  >([]);
  const [searchingPlace, setSearchingPlace] = useState(false);

  // localStorage-First Sync tester
  const [lsKey, setLsKey] = useState('osm_places');
  const [lsSnapshotCount, setLsSnapshotCount] = useState(0);
  const [syncingLs, setSyncingLs] = useState(false);
  const [syncResult, setSyncResult] = useState<MapSyncResult | null>(null);

  // HTML publish & copy
  const [publicMapSlug, setPublicMapSlug] = useState('');
  const [collectorSlug, setCollectorSlug] = useState('');
  const [publishedUrlByKind, setPublishedUrlByKind] = useState<{
    public?: string;
    collector?: string;
  }>({});
  const [publishingKind, setPublishingKind] = useState<'public' | 'collector' | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const draftMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!selectedAppId && selectableApps.length > 0) {
      setSelectedAppId(selectableApps[0].appId);
    }
  }, [apps]);

  const currentApp = apps.find((a) => a.appId === selectedAppId) || selectableApps[0] || null;
  const cleanServer = apiServer.replace(/\/+$/, '');
  const activeClientId = currentApp?.clientId || 'cid_demo';

  useEffect(() => {
    if (!currentApp) return;
    const baseSlug = currentApp.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 22);
    if (!publicMapSlug) setPublicMapSlug(`${baseSlug || 'geo'}-public-map`);
    if (!collectorSlug) setCollectorSlug(`${baseSlug || 'geo'}-smart-collector`);
  }, [currentApp?.appId]);

  const refreshLocalStorageInspection = () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(lsKey);
      if (!raw) {
        setLsSnapshotCount(0);
        return;
      }
      const parsed = JSON.parse(raw);
      setLsSnapshotCount(Array.isArray(parsed) ? parsed.length : 0);
    } catch {
      setLsSnapshotCount(0);
    }
  };

  useEffect(() => {
    refreshLocalStorageInspection();
  }, [lsKey]);

  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      if (selectedAppId && loc.appId !== selectedAppId) return false;
      if (sourceFilter !== 'all' && loc.source !== sourceFilter) return false;
      if (searchFilter.trim()) {
        const q = searchFilter.trim().toLowerCase();
        const hay = `${loc.title} ${loc.category} ${loc.address} ${loc.description} ${JSON.stringify(
          loc.payload || {}
        )}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [locations, selectedAppId, sourceFilter, searchFilter]);

  const appLocations = useMemo(
    () => locations.filter((l) => !selectedAppId || l.appId === selectedAppId),
    [locations, selectedAppId]
  );

  const stats = useMemo(() => {
    return {
      total: appLocations.length,
      migrated: appLocations.filter((l) => l.source === 'localStorage_migrated').length,
      direct: appLocations.filter((l) => l.source === 'direct_api' || l.source === 'console').length,
      published: appLocations.filter((l) => l.status === 'published').length,
    };
  }, [appLocations]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [28.6139, 77.209],
      zoom: 5,
    });

    const osmTileLayer = L.tileLayer('/api/v1/public/maps/tiles/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    });
    let switchedFallback = false;
    osmTileLayer.on('tileerror', () => {
      if (!switchedFallback) {
        switchedFallback = true;
        osmTileLayer.setUrl('https://tile.openstreetmap.de/{z}/{x}/{y}.png');
      }
    });
    osmTileLayer.addTo(map);

    const markersLayer = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      setLatitude(String(lat));
      setLongitude(String(lng));
      if (draftMarkerRef.current) {
        draftMarkerRef.current.setLatLng([lat, lng]);
      } else {
        draftMarkerRef.current = L.circleMarker([lat, lng], {
          radius: 7,
          color: '#0f172a',
          fillColor: '#f59e0b',
          fillOpacity: 0.9,
          weight: 2,
          dashArray: '3 3',
        }).addTo(map);
      }
    });

    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;

    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      draftMarkerRef.current = null;
    };
  }, []);

  // Sync markers to Leaflet whenever filteredLocations change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    const coords: L.LatLngExpression[] = [];
    for (const loc of filteredLocations) {
      const isMigrated = loc.source === 'localStorage_migrated';
      const marker = L.circleMarker([loc.latitude, loc.longitude], {
        radius: 8,
        color: isMigrated ? '#047857' : '#1d4ed8',
        fillColor: loc.status === 'published' ? (isMigrated ? '#10b981' : '#2563eb') : '#94a3b8',
        fillOpacity: 0.88,
        weight: 2,
      });
      marker.bindPopup(buildSafePopupElement(loc));
      marker.addTo(layer);
      markerMapRef.current.set(loc.locationId, marker);
      coords.push([loc.latitude, loc.longitude]);
    }

    if (coords.length === 1) {
      map.setView(coords[0], 13);
    } else if (coords.length > 1) {
      map.fitBounds(L.latLngBounds(coords), { padding: [36, 36], maxZoom: 13 });
    }
  }, [filteredLocations]);

  const copyText = async (flag: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedFlag(flag);
    setTimeout(() => setCopiedFlag(null), 1800);
  };

  const handleSearchNominatim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeQuery.trim()) return;
    setSearchingPlace(true);
    setError(null);
    const query = placeQuery.trim();
    try {
      const photonRes = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`
      );
      if (photonRes.ok) {
        const photonJson = await photonRes.json();
        const features = Array.isArray(photonJson?.features) ? photonJson.features : [];
        if (features.length > 0) {
          setPlaceResults(
            features.map((f: any) => {
              const p = f.properties || {};
              const labelParts = [p.name, p.city || p.town || p.county, p.state, p.country].filter(Boolean);
              const coords = f.geometry?.coordinates || [0, 0];
              return {
                display_name: labelParts.join(', ') || query,
                lat: String(coords[1]),
                lon: String(coords[0]),
              };
            })
          );
          return;
        }
      }

      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`
      );
      const data = await res.json();
      setPlaceResults(Array.isArray(data) ? data : []);
    } catch {
      setError('OpenStreetMap place search failed. You can click directly on the map instead.');
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleSelectNominatim = (item: { display_name: string; lat: string; lon: string }) => {
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lon).toFixed(6));
    setLatitude(String(lat));
    setLongitude(String(lng));
    if (!address) setAddress(item.display_name);
    if (!title) setTitle(item.display_name.split(',')[0].trim());
    setPlaceResults([]);
    mapInstanceRef.current?.setView([lat, lng], 14);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Store');
    setLatitude('28.6139');
    setLongitude('77.2090');
    setAddress('');
    setDescription('');
    setImageUrl('');
    setTagsInput('featured, verified');
    setPayloadJson(DEFAULT_CUSTOM_JSON);
    setStatus('published');
  };

  const startEditingPin = (loc: MapLocationItem) => {
    setEditingId(loc.locationId);
    setSelectedAppId(loc.appId);
    setTitle(loc.title);
    setCategory(loc.category || 'General');
    setLatitude(String(loc.latitude));
    setLongitude(String(loc.longitude));
    setAddress(loc.address || '');
    setDescription(loc.description || '');
    setImageUrl(loc.imageUrl || '');
    setTagsInput((loc.tags || []).join(', '));
    setPayloadJson(JSON.stringify(loc.payload || {}, null, 2));
    setStatus(loc.status);
    mapInstanceRef.current?.setView([loc.latitude, loc.longitude], 14);
    markerMapRef.current.get(loc.locationId)?.openPopup();
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentApp) {
      setError('Create an active application first.');
      return;
    }
    setError(null);
    setNotice(null);

    let parsedPayload: Record<string, unknown> = {};
    if (payloadJson.trim()) {
      try {
        const raw = JSON.parse(payloadJson);
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          throw new Error('Custom JSON payload must be a JSON object.');
        }
        parsedPayload = raw as Record<string, unknown>;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid JSON in Custom Data field.');
        return;
      }
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      setError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      setError('Longitude must be between -180 and 180.');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSavingPin(true);
    try {
      if (editingId) {
        await platformApi.updateMapLocation(editingId, {
          title: title.trim(),
          category: category.trim() || 'General',
          latitude: latNum,
          longitude: lngNum,
          address: address.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          tags,
          payload: parsedPayload,
          status,
        });
        setNotice(`Updated OpenStreetMap pin "${title.trim()}".`);
      } else {
        await platformApi.createMapLocation({
          appId: currentApp.appId,
          title: title.trim(),
          category: category.trim() || 'General',
          latitude: latNum,
          longitude: lngNum,
          address: address.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          source: 'console',
          tags,
          payload: parsedPayload,
          status,
        });
        setNotice(`Saved "${title.trim()}" directly to OpenStreetMap backend!`);
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save OpenStreetMap location.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleDeletePin = async (loc: MapLocationItem) => {
    setError(null);
    setNotice(null);
    try {
      await platformApi.deleteMapLocation(loc.locationId);
      if (editingId === loc.locationId) resetForm();
      setNotice(`Deleted "${loc.title}".`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete pin.');
    }
  };

  const handleSeedLocalStorage = () => {
    if (typeof window === 'undefined') return;
    const sample = [
      {
        externalId: 'ls_delhi_hub',
        title: 'Connaught Place Hub (From localStorage)',
        category: 'Warehouse',
        lat: 28.6315,
        lng: 77.2167,
        address: 'Connaught Place, New Delhi',
        customMetric: '99.4% uptime',
        managerPhone: '+91-98100-00001',
      },
      {
        externalId: 'ls_mumbai_branch',
        title: 'Bandra Logistics Point (From localStorage)',
        category: 'Branch',
        lat: 19.0596,
        lng: 72.8295,
        address: 'Bandra West, Mumbai',
        capacity: 1400,
        activeShifts: ['morning', 'evening'],
      },
    ];
    window.localStorage.setItem(lsKey, JSON.stringify(sample));
    refreshLocalStorageInspection();
    setNotice(`Seeded 2 sample locations into browser localStorage["${lsKey}"]. Now click Run Condition Check & Sync!`);
  };

  const handleClearLocalStorage = () => {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(lsKey);
    refreshLocalStorageInspection();
    setNotice(`Cleared browser localStorage["${lsKey}"]. Next sync will enter Direct Storage mode right away.`);
  };

  const handleRunConditionalSync = async () => {
    if (!currentApp) {
      setError('Create an active application first.');
      return;
    }
    setError(null);
    setNotice(null);
    setSyncingLs(true);

    let items: Array<Record<string, unknown>> = [];
    let found = false;
    try {
      const raw = window.localStorage.getItem(lsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          items = parsed;
          found = true;
        }
      }
    } catch {
      found = false;
    }

    try {
      const res = await platformApi.syncMapLocations({
        appId: currentApp.appId,
        localStorageFound: found,
        localStorageKey: lsKey,
        items,
      });
      setSyncResult(res);
      if (res.mode === 'migrated_local_storage_then_direct') {
        window.localStorage.removeItem(lsKey);
        refreshLocalStorageInspection();
        setNotice(
          `Migrated ${res.migratedCount} localStorage item(s) (+${res.updatedCount} updated) to backend and cleared localStorage. Direct saving is now active!`
        );
      } else {
        setNotice('localStorage was empty — Direct Backend Storage started immediately.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conditional sync failed.');
    } finally {
      setSyncingLs(false);
    }
  };

  const handlePublishOsmHtml = async (kind: 'public' | 'collector') => {
    if (!currentApp) {
      setError('Create an active application first.');
      return;
    }
    const slugToUse = (kind === 'public' ? publicMapSlug : collectorSlug)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (slugToUse.length < 3) {
      setError('Enter a subdomain slug (minimum 3 characters).');
      return;
    }
    setPublishingKind(kind);
    setError(null);
    try {
      const htmlContent =
        kind === 'public'
          ? buildPublicOsmViewerHtmlDemo(cleanServer, currentApp.clientId, `${currentApp.name} Live Map`)
          : buildSmartOsmCollectorHtmlDemo(
              cleanServer,
              currentApp.clientId,
              `${currentApp.name} Geo Collector`
            );
      const res = await platformApi.publishSite({
        slug: slugToUse,
        title: kind === 'public' ? `${currentApp.name} Public OpenStreetMap` : `${currentApp.name} Smart Geo Sync`,
        siteType: 'custom',
        appId: currentApp.appId,
        clientId: currentApp.clientId,
        htmlContent,
      });
      setPublishedUrlByKind((prev) => ({ ...prev, [kind]: res.site.urls.instantUrl }));
      setNotice(`Published live at ${res.site.urls.instantUrl}`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish HTML map site.');
    } finally {
      setPublishingKind(null);
    }
  };

  const publicApiUrl = `${cleanServer}/api/v1/public/maps/locations?clientId=${activeClientId}`;
  const publicGeoJsonUrl = `${cleanServer}/api/v1/public/maps/geojson?clientId=${activeClientId}`;
  const syncApiUrl = `${cleanServer}/api/v1/maps/locations/sync`;
  const directApiUrl = `${cleanServer}/api/v1/maps/locations`;

  return (
    <section className="space-y-6">
      {/* Top App & Backend Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              OpenStreetMap Geo Store &amp; localStorage-First Sync Engine
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Store location pins + arbitrary custom JSON fields from any external project. Existing browser{' '}
              <code className="font-mono">localStorage</code> data migrates first automatically, then new pins save directly to the backend and appear on the public OpenStreetMap feed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={selectedAppId}
              onChange={(e) => setSelectedAppId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {selectableApps.map((a) => (
                <option key={a.appId} value={a.appId}>
                  {a.name} ({a.clientId})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onRefresh()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* 4-column Stats Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
          <div>
            <div className="text-xs text-slate-500">Total Map Pins</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {stats.total}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Migrated from localStorage</div>
            <div className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
              {stats.migrated}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Saved Direct to Backend</div>
            <div className="mt-1 font-mono text-xl font-semibold text-blue-700 tabular-nums">
              {stats.direct}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Live Public Map Pins</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {stats.published}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">{error}</div>
      )}
      {notice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Interactive localStorage-First Condition Tester */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
              <Database className="w-3.5 h-3.5" />
              <span>Conditional Sync Engine · localStorage First → Direct Backend</span>
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
              Test localStorage Detection &amp; Migration Flow Live
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              If <code className="font-mono">window.localStorage[&quot;{lsKey}&quot;]</code> has saved items, syncing imports &amp; deduplicates them here first before clearing localStorage and switching to direct API mode. If empty, direct mode activates immediately.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-600 bg-slate-100 px-3 py-2 rounded-lg shrink-0 tabular-nums">
            localStorage[&quot;{lsKey}&quot;]: <strong>{lsSnapshotCount}</strong> item(s)
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={lsKey}
            onChange={(e) => setLsKey(e.target.value || 'osm_places')}
            placeholder="localStorage key name"
            className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg w-48"
          />
          <button
            type="button"
            onClick={handleSeedLocalStorage}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Seed Sample localStorage Data
          </button>
          <button
            type="button"
            onClick={handleClearLocalStorage}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            Clear localStorage
          </button>
          <button
            type="button"
            disabled={syncingLs}
            onClick={handleRunConditionalSync}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingLs ? 'animate-spin' : ''}`} />
            <span>{syncingLs ? 'Running Check...' : 'Run Condition Check & Sync'}</span>
          </button>
        </div>

        {syncResult && (
          <div className="bg-slate-900 text-slate-100 rounded-lg p-4 text-xs font-mono flex flex-wrap items-center justify-between gap-3">
            <div>
              mode: <span className="text-emerald-400">{syncResult.mode}</span> · localStorageFound:{' '}
              <span>{String(syncResult.localStorageFound)}</span> · migrated:{' '}
              <span>{syncResult.migratedCount}</span> · updated: <span>{syncResult.updatedCount}</span> ·
              directModeReady: <span className="text-blue-400">{String(syncResult.directModeReady)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Map + Pin Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add/Edit Pin Form */}
        <form
          onSubmit={handleSavePin}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingId ? 'Edit OpenStreetMap Pin' : 'Add Pin Directly to Backend'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title / Place Name *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Connaught Place Store"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Latitude * <span className="text-slate-400 font-normal">(or click map)</span>
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Longitude *</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Store, Rider, Event..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Visibility</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="published">Published (Visible on Public Map API)</option>
                  <option value="draft">Draft (Private Only)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address / Area</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, city, landmark..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tags (comma-separated) &amp; Image URL (optional)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="tag1, tag2"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://i.ibb.co/..."
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes shown inside OpenStreetMap popup..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Flexible Custom JSON Payload (Store any fields from any external project)
              </label>
              <textarea
                rows={4}
                value={payloadJson}
                onChange={(e) => setPayloadJson(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPin}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {savingPin
                ? 'Saving...'
                : editingId
                  ? 'Update Map Location'
                  : 'Save Directly to OpenStreetMap Backend'}
            </span>
          </button>
        </form>

        {/* Right: Live OpenStreetMap Canvas + Nominatim Place Finder */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <form onSubmit={handleSearchNominatim} className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder="Search OpenStreetMap place (e.g. India Gate, Mumbai)..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={searchingPlace}
              className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {searchingPlace ? 'Searching...' : 'Find Place'}
            </button>
          </form>

          {placeResults.length > 0 && (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-40 overflow-y-auto bg-slate-50">
              {placeResults.map((r, idx) => (
                <button
                  key={`${r.lat}-${r.lon}-${idx}`}
                  type="button"
                  onClick={() => handleSelectNominatim(r)}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 text-slate-700 cursor-pointer flex items-center justify-between gap-3"
                >
                  <span className="truncate">{r.display_name}</span>
                  <span className="font-mono text-[11px] text-blue-700 shrink-0">
                    {Number(r.lat).toFixed(4)}, {Number(r.lon).toFixed(4)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div
            ref={mapContainerRef}
            className="w-full h-[410px] rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Tip: Click anywhere on the map to auto-fill Latitude &amp; Longitude.</span>
            <span>Green pins = migrated from localStorage · Blue pins = saved directly</span>
          </div>
        </div>
      </div>

      {/* Stored Locations Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Stored Map Locations ({filteredLocations.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter title, category, payload..."
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Sources</option>
              <option value="localStorage_migrated">Migrated from localStorage</option>
              <option value="direct_api">Direct API</option>
              <option value="console">Console</option>
              <option value="external_sync">External Sync</option>
            </select>
          </div>
        </div>

        {filteredLocations.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No OpenStreetMap locations stored for this app yet. Click on the map or click Seed Sample localStorage Data above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Location</th>
                  <th className="py-2.5 px-4 font-medium">Coordinates</th>
                  <th className="py-2.5 px-4 font-medium">Source &amp; Status</th>
                  <th className="py-2.5 px-4 font-medium">Custom JSON Payload</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLocations.map((loc) => (
                  <tr
                    key={loc.locationId}
                    onClick={() => {
                      mapInstanceRef.current?.setView([loc.latitude, loc.longitude], 14);
                      markerMapRef.current.get(loc.locationId)?.openPopup();
                    }}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{loc.title}</div>
                      <div className="text-slate-500 mt-0.5">
                        {loc.category}
                        {loc.address ? ` · ${loc.address}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                    </td>
                    <td className="py-3 px-4">
                      <div
                        className={
                          loc.source === 'localStorage_migrated'
                            ? 'text-emerald-700 font-medium'
                            : 'text-blue-700 font-medium'
                        }
                      >
                        {loc.source}
                      </div>
                      <div className="text-slate-500 mt-0.5">{loc.status}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 max-w-xs truncate">
                      {JSON.stringify(loc.payload || {})}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => startEditingPin(loc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded mr-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePin(loc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Two Ready-to-Use OpenStreetMap HTML Websites & Copyable Public + Private APIs */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Ready-to-Use APIs &amp; 2 Instant OpenStreetMap HTML Websites
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Drop these APIs into any existing site or publish/download the 2 standalone HTML apps right now.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={apiServer}
              onChange={(e) => setApiServer(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg w-72"
            />
            <button
              type="button"
              onClick={() => setApiServer(publicRenderUrl)}
              className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              Use Render URL
            </button>
          </div>
        </div>

        {/* Copyable Map API URLs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { id: 'sync-url', label: 'POST · Conditional localStorage → Direct Sync API', url: syncApiUrl },
            { id: 'direct-url', label: 'POST · Save Map Pin Directly (Bearer or x-api-key)', url: directApiUrl },
            { id: 'pub-json', label: 'GET · Public Map API (No Login, All Visitors)', url: publicApiUrl },
            { id: 'pub-geojson', label: 'GET · Public GeoJSON FeatureCollection Feed', url: publicGeoJsonUrl },
          ].map((item) => (
            <div
              key={item.id}
              className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-700">{item.label}</div>
                <div className="font-mono text-[11px] text-slate-500 truncate mt-0.5">{item.url}</div>
              </div>
              <button
                type="button"
                onClick={() => copyText(item.id, item.url)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer shrink-0"
              >
                {copiedFlag === item.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedFlag === item.id ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ))}
        </div>

        {/* 2 Publishable HTML Apps */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Public OpenStreetMap Viewer */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/70">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
              <Globe className="w-3.5 h-3.5" />
              <span>Site 1 · Public OpenStreetMap Viewer (Anyone Can View)</span>
            </div>
            <p className="text-xs text-slate-600">
              Shows all published locations &amp; custom JSON payloads on an interactive OpenStreetMap using the Public API (no login needed).
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={publicMapSlug}
                onChange={(e) => setPublicMapSlug(e.target.value)}
                placeholder="public-map-slug"
                className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                disabled={publishingKind === 'public'}
                onClick={() => handlePublishOsmHtml('public')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer shrink-0"
              >
                <Rocket className="w-3 h-3" />
                <span>{publishingKind === 'public' ? 'Publishing...' : 'Publish Live'}</span>
              </button>
            </div>
            {publishedUrlByKind.public && (
              <a
                href={publishedUrlByKind.public}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-mono text-blue-700 hover:underline break-all"
              >
                <span>{publishedUrlByKind.public}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'html-pub-osm',
                    buildPublicOsmViewerHtmlDemo(
                      cleanServer,
                      activeClientId,
                      `${currentApp?.name || 'Geo'} Public Map`
                    )
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{copiedFlag === 'html-pub-osm' ? 'Copied HTML' : 'Copy HTML'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = buildPublicOsmViewerHtmlDemo(
                    cleanServer,
                    activeClientId,
                    `${currentApp?.name || 'Geo'} Public Map`
                  );
                  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = u;
                  a.download = `osm-public-viewer-${activeClientId}.html`;
                  a.click();
                  URL.revokeObjectURL(u);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .html</span>
              </button>
            </div>
          </div>

          {/* Card 2: Smart Collector HTML (localStorage-First -> Direct) */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/70">
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
              <MapPin className="w-3.5 h-3.5" />
              <span>Site 2 · Smart Collector HTML (localStorage → Direct Sync)</span>
            </div>
            <p className="text-xs text-slate-600">
              Checks external site <code className="font-mono">localStorage</code> first, imports existing pins if found, and saves new entries directly via OAuth or <code className="font-mono">x-api-key</code>.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={collectorSlug}
                onChange={(e) => setCollectorSlug(e.target.value)}
                placeholder="geo-collector-slug"
                className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                disabled={publishingKind === 'collector'}
                onClick={() => handlePublishOsmHtml('collector')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer shrink-0"
              >
                <Rocket className="w-3 h-3" />
                <span>{publishingKind === 'collector' ? 'Publishing...' : 'Publish Live'}</span>
              </button>
            </div>
            {publishedUrlByKind.collector && (
              <a
                href={publishedUrlByKind.collector}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-mono text-blue-700 hover:underline break-all"
              >
                <span>{publishedUrlByKind.collector}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'html-col-osm',
                    buildSmartOsmCollectorHtmlDemo(
                      cleanServer,
                      activeClientId,
                      `${currentApp?.name || 'Geo'} Smart Collector`
                    )
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{copiedFlag === 'html-col-osm' ? 'Copied HTML' : 'Copy HTML'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = buildSmartOsmCollectorHtmlDemo(
                    cleanServer,
                    activeClientId,
                    `${currentApp?.name || 'Geo'} Smart Collector`
                  );
                  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = u;
                  a.download = `osm-smart-collector-${activeClientId}.html`;
                  a.click();
                  URL.revokeObjectURL(u);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .html</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
