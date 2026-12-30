import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  TrendingUp,
  Eye,
  EyeOff,
  Globe,
  Maximize2,
  Minimize2,
  Plus,
  Minus
} from 'lucide-react';
import type { LiveAnalyticsSummary, Order, Product } from '../../types';

interface AdminAnalyticsViewProps {
  analytics: LiveAnalyticsSummary;
  orders: Order[];
  products: Product[];
  initialTab?: 'live' | 'reports';
}

const INDIA_CENTER: [number, number] = [21.7679, 78.8718];
const INDIA_DEFAULT_ZOOM = 5;

const Sparkline: React.FC<{ data?: number[]; color?: string }> = ({
  data = [],
  color = '#58a6d6'
}) => {
  const pts = data.length >= 2 ? data : [0, 0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(1, ...pts);
  const w = 86;
  const h = 24;
  const step = w / Math.max(1, pts.length - 1);

  const linePoints = pts
    .map((v, i) => {
      const x = i * step;
      const y = h - 3 - (v / max) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-20 h-6 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray={pts.every((n) => n === 0) ? '2 2' : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
      />
    </svg>
  );
};

function formatRelativeSeconds(iso?: string): string {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 12) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  return `${Math.round(diffSec / 60)}m ago`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({
  analytics,
  orders,
  products,
  initialTab = 'live'
}) => {
  const [tab, setTab] = useState<'live' | 'reports'>(initialTab);
  const [locationFilter, setLocationFilter] = useState('');
  const [showOrdersLayer, setShowOrdersLayer] = useState(true);
  const [showVisitorsLayer, setShowVisitorsLayer] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Initialize Leaflet map when Live View tab is active
  useEffect(() => {
    if (tab !== 'live' || !mapElRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapElRef.current, {
      center: INDIA_CENTER,
      zoom: INDIA_DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: true,
      minZoom: 2,
      maxZoom: 16
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    // Ensure proper layout after container paints
    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, [tab]);

  // Update markers live whenever analytics or layer toggles change
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group || tab !== 'live') return;
    group.clearLayers();

    const visitors = analytics.liveVisitors || [];
    const orderMarkers = analytics.orderMarkers || [];

    if (showOrdersLayer) {
      for (const om of orderMarkers) {
        if (!Number.isFinite(om.lat) || !Number.isFinite(om.lng)) continue;
        const pinIcon = L.divIcon({
          className: 'kz-order-pin-wrapper',
          html: `<div style="position:relative;width:24px;height:30px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
            <svg width="24" height="30" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(109,40,217,0.35));">
              <path d="M12 0C5.373 0 0 5.373 0 12c0 8.5 12 18 12 18s12-9.5 12-18c0-6.627-5.373-12-12-12z" fill="#9061f9"/>
              <circle cx="12" cy="11.5" r="4.5" fill="#ede9fe"/>
            </svg>
          </div>`,
          iconSize: [24, 30],
          iconAnchor: [12, 29],
          popupAnchor: [0, -26]
        });

        const marker = L.marker([om.lat, om.lng], { icon: pinIcon });
        marker.bindPopup(
          `<div style="min-width:170px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;line-height:1.45;">
            <div style="font-weight:700;color:#6d28d9;margin-bottom:2px;">Order #${escapeHtml(om.orderId.slice(-8))}</div>
            <div style="font-weight:600;color:#111827;">${escapeHtml(om.customerName)}</div>
            <div style="color:#4b5563;">${escapeHtml(om.city)}, ${escapeHtml(om.state)}, ${escapeHtml(om.country)}</div>
            <div style="margin-top:4px;font-weight:700;color:#111827;">₹${Number(om.total || 0).toLocaleString('en-IN')}</div>
          </div>`
        );
        marker.addTo(group);
      }
    }

    if (showVisitorsLayer) {
      for (const v of visitors) {
        if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) continue;
        const dotIcon = L.divIcon({
          className: 'kz-visitor-dot-wrapper',
          html: `<div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
            <span style="position:absolute;width:20px;height:20px;border-radius:9999px;background:rgba(56,189,248,0.35);"></span>
            <span style="position:relative;width:10px;height:10px;border-radius:9999px;background:#0ea5e9;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(14,165,233,0.6);"></span>
          </div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
          popupAnchor: [0, -10]
        });

        const statusLabel = v.isCheckingOut
          ? 'Checking out now'
          : v.hasCart
            ? 'Has items in cart'
            : 'Browsing store';
        const statusColor = v.isCheckingOut ? '#ea580c' : v.hasCart ? '#2563eb' : '#059669';

        const marker = L.marker([v.lat, v.lng], { icon: dotIcon });
        marker.bindPopup(
          `<div style="min-width:170px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;line-height:1.45;">
            <div style="font-weight:700;color:#0284c7;margin-bottom:2px;">Live Visitor</div>
            <div style="font-weight:600;color:#111827;">${escapeHtml(v.city)}${v.state && v.state !== v.city ? `, ${escapeHtml(v.state)}` : ''}</div>
            <div style="color:#4b5563;">${escapeHtml(v.country)}</div>
            <div style="margin-top:4px;color:#374151;">Viewing: <strong>${escapeHtml(v.page || 'Home')}</strong></div>
            <div style="margin-top:2px;font-weight:600;color:${statusColor};">${statusLabel}</div>
          </div>`
        );
        marker.addTo(group);
      }
    }
  }, [analytics.liveVisitors, analytics.orderMarkers, showOrdersLayer, showVisitorsLayer, tab]);

  // Handle fullscreen change
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 180);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const filteredLocations = useMemo(() => {
    const q = locationFilter.trim().toLowerCase();
    return (analytics.sessionsByLocation || []).filter((loc) =>
      q ? `${loc.label} ${loc.city} ${loc.state} ${loc.country || ''}`.toLowerCase().includes(q) : true
    );
  }, [analytics.sessionsByLocation, locationFilter]);

  const maxLocCount = Math.max(1, ...filteredLocations.map((l) => l.count));

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const map = mapInstanceRef.current;
    if (!map) return;
    const target = filteredLocations[0];
    if (target && typeof target.lat === 'number' && typeof target.lng === 'number') {
      map.flyTo([target.lat, target.lng], 8, { duration: 0.9 });
      return;
    }
    const q = locationFilter.trim().toLowerCase();
    const matchedOrder = (analytics.orderMarkers || []).find((o) =>
      `${o.city} ${o.state} ${o.country}`.toLowerCase().includes(q)
    );
    if (matchedOrder) {
      map.flyTo([matchedOrder.lat, matchedOrder.lng], 8, { duration: 0.9 });
      return;
    }
    const matchedVisitor = (analytics.liveVisitors || []).find((v) =>
      `${v.city} ${v.state} ${v.country}`.toLowerCase().includes(q)
    );
    if (matchedVisitor) {
      map.flyTo([matchedVisitor.lat, matchedVisitor.lng], 8, { duration: 0.9 });
    }
  };

  const handleFlyToLocation = (lat?: number, lng?: number) => {
    const map = mapInstanceRef.current;
    if (!map || typeof lat !== 'number' || typeof lng !== 'number') return;
    map.flyTo([lat, lng], 8, { duration: 0.85 });
  };

  const handleResetView = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const points: [number, number][] = [];
    if (showVisitorsLayer) {
      for (const v of analytics.liveVisitors || []) {
        if (Number.isFinite(v.lat) && Number.isFinite(v.lng)) points.push([v.lat, v.lng]);
      }
    }
    if (showOrdersLayer) {
      for (const o of analytics.orderMarkers || []) {
        if (Number.isFinite(o.lat) && Number.isFinite(o.lng)) points.push([o.lat, o.lng]);
      }
    }
    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [90, 90], maxZoom: 7 });
    } else if (points.length === 1) {
      map.flyTo(points[0], 6, { duration: 0.7 });
    } else {
      map.flyTo(INDIA_CENTER, INDIA_DEFAULT_ZOOM, { duration: 0.7 });
    }
  };

  const handleToggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const categorySales = useMemo(() => {
    const acc = products.reduce<Record<string, number>>((map, p) => {
      map[p.categoryLabel] = map[p.categoryLabel] || 0;
      return map;
    }, {});
    for (const o of orders) {
      if (o.status === 'Cancelled' || o.isDraft) continue;
      for (const item of o.items) {
        const lbl = item.product.categoryLabel || 'Kids Apparel';
        acc[lbl] = (acc[lbl] || 0) + item.product.price * item.quantity;
      }
    }
    return acc;
  }, [orders, products]);

  const totalCust = analytics.newCustomersCount + analytics.returningCustomersCount;
  const newPct = totalCust > 0 ? Math.round((analytics.newCustomersCount / totalCust) * 100) : 0;

  return (
    <div className="space-y-3">
      {tab === 'reports' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-[#1a1a1a]">Analytics & Reports</h1>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#e3e3e3]/70">
              <button
                type="button"
                onClick={() => setTab('live')}
                className="px-3 py-1 rounded-md text-xs font-medium cursor-pointer text-[#616161] hover:text-[#1a1a1a]"
              >
                Live View
              </button>
              <button
                type="button"
                onClick={() => setTab('reports')}
                className="px-3 py-1 rounded-md text-xs font-medium cursor-pointer bg-white text-[#1a1a1a] shadow-2xs"
              >
                Reports
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'live' ? (
        <div
          ref={containerRef}
          className="relative rounded-2xl border border-[#e3e3e3] bg-[#d8e3f2] overflow-hidden min-h-[700px] h-[calc(100vh-110px)]"
        >
          {/* Real Interactive Leaflet Map */}
          <div ref={mapElRef} className="absolute inset-0 z-0 w-full h-full" />

          {/* Top-left Live View Status Pill */}
          <div className="absolute top-3.5 left-4 z-20 flex items-center gap-2.5">
            <div className="inline-flex items-center gap-2 bg-white/95 backdrop-blur-xs border border-[#e5e7eb] rounded-full px-3.5 py-1.5 shadow-sm">
              <Globe className="w-3.5 h-3.5 text-[#1a1a1a]" />
              <span className="text-xs font-semibold text-[#1a1a1a]">Live View</span>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
              </span>
              <span className="text-[11px] font-medium text-[#616161]">
                {formatRelativeSeconds(analytics.updatedAt)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setTab('reports')}
              className="hidden sm:inline-flex items-center gap-1 bg-white/90 hover:bg-white border border-[#e5e7eb] rounded-full px-3 py-1.5 text-[11px] font-medium text-[#303030] shadow-sm cursor-pointer"
            >
              Reports
            </button>
          </div>

          {/* Top-right Search & Map Controls */}
          <div className="absolute top-3.5 right-4 z-20 flex items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="relative hidden sm:block w-56">
              <Search className="w-3.5 h-3.5 text-[#616161] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder="Search location"
                className="w-full h-8.5 pl-8 pr-3 text-xs bg-white/95 backdrop-blur-xs border border-[#e2e2e2] rounded-full shadow-sm focus:outline-none focus:border-[#1a1a1a]"
              />
            </form>

            <button
              type="button"
              onClick={() => {
                const next = !(showOrdersLayer && showVisitorsLayer);
                setShowOrdersLayer(next);
                setShowVisitorsLayer(next);
              }}
              title={showOrdersLayer && showVisitorsLayer ? 'Hide markers' : 'Show all markers'}
              className="w-8.5 h-8.5 rounded-full bg-white/95 hover:bg-white border border-[#e2e2e2] shadow-sm flex items-center justify-center text-[#1a1a1a] cursor-pointer"
            >
              {showOrdersLayer && showVisitorsLayer ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4 text-[#616161]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleResetView}
              title="Center on customer activity"
              className="w-8.5 h-8.5 rounded-full bg-white/95 hover:bg-white border border-[#e2e2e2] shadow-sm flex items-center justify-center text-[#1a1a1a] cursor-pointer"
            >
              <Globe className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title="Toggle fullscreen"
              className="w-8.5 h-8.5 rounded-full bg-white/95 hover:bg-white border border-[#e2e2e2] shadow-sm flex items-center justify-center text-[#1a1a1a] cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Left Floating Shopify Live View Cards */}
          <div className="absolute top-14 left-4 bottom-4 z-10 w-[calc(100%-2rem)] max-w-[356px] overflow-y-auto pr-1 space-y-2.5 pointer-events-none">
            {/* 2x2 Metric Grid */}
            <div className="grid grid-cols-2 gap-2.5 pointer-events-auto">
              <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] px-3.5 py-3 shadow-xs">
                <div className="text-[11px] font-medium text-[#616161]">Visitors right now</div>
                <div className="text-xl font-bold text-[#1a1a1a] font-mono tabular-nums mt-1.5">
                  {analytics.visitorsRightNow}
                </div>
              </div>

              <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] px-3.5 py-3 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-medium text-[#616161]">Total sales</div>
                <div className="flex items-end justify-between gap-1 mt-1">
                  <div className="text-lg font-bold text-[#1a1a1a] font-mono tabular-nums truncate">
                    ₹{analytics.totalSales.toLocaleString('en-IN')}
                  </div>
                  <Sparkline data={analytics.sparklineSales} color="#63b3ed" />
                </div>
              </div>

              <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] px-3.5 py-3 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-medium text-[#616161]">Sessions</div>
                <div className="flex items-end justify-between gap-1 mt-1">
                  <div className="text-lg font-bold text-[#1a1a1a] font-mono tabular-nums">
                    {analytics.sessionsToday}
                  </div>
                  <Sparkline data={analytics.sparklineSessions} color="#63b3ed" />
                </div>
              </div>

              <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] px-3.5 py-3 shadow-xs flex flex-col justify-between">
                <div className="text-[11px] font-medium text-[#616161]">Orders</div>
                <div className="flex items-end justify-between gap-1 mt-1">
                  <div className="text-lg font-bold text-[#1a1a1a] font-mono tabular-nums">
                    {analytics.ordersCount}
                  </div>
                  <Sparkline data={analytics.sparklineOrders} color="#63b3ed" />
                </div>
              </div>
            </div>

            {/* Customer Behavior Card */}
            <div className="pointer-events-auto bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] p-4 shadow-xs">
              <div className="text-xs font-semibold text-[#1a1a1a] mb-3">Customer behavior</div>
              <div className="grid grid-cols-3 divide-x divide-[#ebebeb] text-[11px]">
                <div className="pr-2">
                  <div className="text-[#616161]">Active carts</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#1a1a1a] mt-1">
                    {analytics.activeCarts}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-[#616161]">Checking out</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#1a1a1a] mt-1">
                    {analytics.checkingOut}
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-[#616161]">Purchased</div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#1a1a1a] mt-1">
                    {analytics.purchasedCount}
                  </div>
                </div>
              </div>
              <div className="mt-4 h-12 flex items-end gap-1.5 border-t border-[#f3f4f6] pt-2">
                {[
                  { label: 'Carts', val: analytics.activeCarts, color: 'bg-sky-500' },
                  { label: 'Checkout', val: analytics.checkingOut, color: 'bg-amber-400' },
                  { label: 'Paid', val: analytics.purchasedCount, color: 'bg-violet-500' }
                ].map((bar) => {
                  const maxB = Math.max(
                    1,
                    analytics.activeCarts,
                    analytics.checkingOut,
                    analytics.purchasedCount
                  );
                  const hPct = bar.val > 0 ? Math.max(18, Math.round((bar.val / maxB) * 100)) : 6;
                  return (
                    <div key={bar.label} className="flex-1 flex flex-col items-center justify-end h-full">
                      <div
                        className={`w-full rounded-t ${bar.val > 0 ? bar.color : 'bg-[#e5e7eb]'} transition-all duration-300`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sessions by Location + New vs Returning */}
            <div className="pointer-events-auto grid grid-cols-2 gap-2.5">
              <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] p-3.5 shadow-xs min-h-[126px] flex flex-col">
                <div className="text-[11.5px] font-semibold text-[#1a1a1a] mb-2">
                  Sessions by location
                </div>
                {filteredLocations.length > 0 ? (
                  <div className="space-y-2 overflow-y-auto max-h-[130px]">
                    {filteredLocations.slice(0, 5).map((loc) => (
                      <button
                        key={loc.label}
                        type="button"
                        onClick={() => handleFlyToLocation(loc.lat, loc.lng)}
                        className="w-full text-left space-y-1 cursor-pointer hover:opacity-80 transition-opacity"
                        title="Zoom map to this location"
                      >
                        <div className="flex items-center justify-between text-[10.5px] text-[#303030]">
                          <span className="truncate pr-1 font-medium">{loc.city}</span>
                          <span className="font-mono tabular-nums font-semibold shrink-0">
                            {loc.count}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#edf2f7] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-sky-500 transition-all"
                            style={{ width: `${Math.round((loc.count / maxLocCount) * 100)}%` }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-center text-[11px] text-[#616161]">
                    No data for this date range
                  </div>
                )}
              </div>

              <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] p-3.5 shadow-xs min-h-[126px] flex flex-col">
                <div className="text-[11.5px] font-semibold text-[#1a1a1a] mb-2">
                  New vs returning customers
                </div>
                {totalCust > 0 ? (
                  <div className="flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex justify-between text-[#303030]">
                        <span>New</span>
                        <span className="font-mono tabular-nums font-semibold">
                          {analytics.newCustomersCount} ({newPct}%)
                        </span>
                      </div>
                      <div className="flex justify-between text-[#303030]">
                        <span>Returning</span>
                        <span className="font-mono tabular-nums font-semibold">
                          {analytics.returningCustomersCount} ({100 - newPct}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-violet-200 overflow-hidden flex mt-2">
                      <div className="h-full bg-sky-500" style={{ width: `${newPct}%` }} />
                      <div className="h-full bg-violet-500" style={{ width: `${100 - newPct}%` }} />
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-center text-[11px] text-[#616161]">
                    No data for this date range
                  </div>
                )}
              </div>
            </div>

            {/* Total sales by product */}
            <div className="pointer-events-auto bg-white/95 backdrop-blur-xs rounded-2xl border border-[#e5e7eb] p-3.5 shadow-xs">
              <div className="text-[11.5px] font-semibold text-[#1a1a1a] mb-2">
                Total sales by product
              </div>
              {analytics.topProducts.length > 0 ? (
                <div className="space-y-2">
                  {analytics.topProducts.slice(0, 4).map((tp) => (
                    <div key={tp.productId} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={tp.image}
                          alt={tp.name}
                          className="w-7 h-7 rounded object-cover border border-[#e5e7eb] shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <span className="truncate text-[#303030] font-medium text-[11px]">
                          {tp.name}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-[#1a1a1a] text-[11px] shrink-0">
                        ₹{tp.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-5 text-center text-[11px] text-[#616161]">
                  No data for this date range
                </div>
              )}
            </div>
          </div>

          {/* Bottom-right Zoom Controls + Legend Pill matching Shopify screenshot */}
          <div className="absolute bottom-6 right-4 z-20 flex flex-col items-end gap-2">
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => mapInstanceRef.current?.zoomIn()}
                aria-label="Zoom in"
                className="w-8 h-8 rounded-full bg-white/95 hover:bg-white border border-[#e2e2e2] shadow-sm flex items-center justify-center text-[#1a1a1a] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => mapInstanceRef.current?.zoomOut()}
                aria-label="Zoom out"
                className="w-8 h-8 rounded-full bg-white/95 hover:bg-white border border-[#e2e2e2] shadow-sm flex items-center justify-center text-[#1a1a1a] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white/95 backdrop-blur-xs border border-[#e5e7eb] rounded-full px-3.5 py-1.5 text-[11px] font-medium text-[#303030] flex items-center gap-3 shadow-sm">
              <button
                type="button"
                onClick={() => setShowOrdersLayer((v) => !v)}
                className={`inline-flex items-center gap-1.5 cursor-pointer ${
                  showOrdersLayer ? 'opacity-100' : 'opacity-40 line-through'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#9061f9]" />
                <span>Orders ({analytics.ordersCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowVisitorsLayer((v) => !v)}
                className={`inline-flex items-center gap-1.5 cursor-pointer ${
                  showVisitorsLayer ? 'opacity-100' : 'opacity-40 line-through'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#0ea5e9]" />
                <span>Visitors right now ({analytics.visitorsRightNow})</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-4">
              <div className="text-xs text-[#616161] font-medium">Gross Sales</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#1a1a1a] mt-1">
                ₹{analytics.totalSales.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-4">
              <div className="text-xs text-[#616161] font-medium">Completed Orders</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#1a1a1a] mt-1">
                {analytics.ordersCount}
              </div>
            </div>
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-4">
              <div className="text-xs text-[#616161] font-medium">Average Order Value</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#1a1a1a] mt-1">
                ₹
                {analytics.ordersCount > 0
                  ? Math.round(analytics.totalSales / analytics.ordersCount).toLocaleString('en-IN')
                  : 0}
              </div>
            </div>
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-4">
              <div className="text-xs text-[#616161] font-medium">Conversion Rate</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#15803d] mt-1">
                {analytics.conversionRate}%
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#e3e3e3] rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-[#1a1a1a]" />
              <h3 className="text-sm font-semibold text-[#1a1a1a]">Revenue by Category</h3>
            </div>
            <div className="space-y-3">
              {Object.entries(categorySales).map(([cat, rev]) => (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#303030]">{cat}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1a1a1a]">
                      ₹{rev.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#f1f1f1] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1a1a1a]"
                      style={{
                        width: `${
                          analytics.totalSales > 0
                            ? Math.min(100, Math.round((rev / analytics.totalSales) * 100))
                            : 0
                        }%`
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
