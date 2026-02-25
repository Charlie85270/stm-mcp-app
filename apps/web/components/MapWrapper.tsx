'use client';

import dynamic from 'next/dynamic';
import { Suspense, useState, useCallback, useEffect } from 'react';
import type { VehicleProperties } from '@stm-mcp/types';
import BusDetailPanel from './BusDetailPanel';

// ── Types ─────────────────────────────────────────────────────────────────────

interface GeoJsonFeature {
  type: 'Feature';
  properties: Record<string, string | number>;
  geometry: { type: string; coordinates: number[] | number[][] };
}
interface GeoJsonFC {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

export interface SelectedVehicle {
  props: VehicleProperties;
  lat: number;
  lng: number;
}

// ── Dynamic import ────────────────────────────────────────────────────────────

const TransitMap = dynamic(() => import('./TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="h-full bg-canvas flex items-center justify-center">
      <div className="text-center">
        <div className="w-9 h-9 rounded-full border-2 border-accent border-t-transparent animate-spin mx-auto mb-3" />
        <p className="text-xs text-dim font-ibm-mono">Loading map…</p>
      </div>
    </div>
  ),
});

// ── Fetch helpers ─────────────────────────────────────────────────────────────

const API = process.env.NEXT_PUBLIC_API_URL ?? '';

async function fetchShapes(route: string): Promise<GeoJsonFC | null> {
  try {
    const r = await fetch(`${API}/api/shapes?routeId=${encodeURIComponent(route)}`, { cache: 'no-store' });
    return r.ok ? (r.json() as Promise<GeoJsonFC>) : null;
  } catch { return null; }
}

async function fetchStops(route: string): Promise<GeoJsonFC | null> {
  try {
    const r = await fetch(`${API}/api/stops?routeId=${encodeURIComponent(route)}`, { cache: 'no-store' });
    return r.ok ? (r.json() as Promise<GeoJsonFC>) : null;
  } catch { return null; }
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MapWrapper() {
  const [selected, setSelected] = useState<SelectedVehicle | null>(null);
  const [activeRoute, setActiveRoute] = useState<string | undefined>();
  const [shapes, setShapes] = useState<GeoJsonFC | null>(null);
  const [stops, setStops] = useState<GeoJsonFC | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const [routeCount, setRouteCount] = useState(0);
  const [visibleStopIds, setVisibleStopIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (!activeRoute) { setShapes(null); setStops(null); return; }
    void fetchShapes(activeRoute).then((fc) => { if (fc) setShapes(fc); });
    void fetchStops(activeRoute).then((fc) => { if (fc) setStops(fc); });
  }, [activeRoute]);

  const handleVehicleSelect = useCallback(
    (props: VehicleProperties, lat: number, lng: number) => {
      setSelected({ props, lat, lng });
      setActiveRoute(props.routeId);
      setSearchValue(props.routeId);
    },
    [],
  );

  const handleClear = useCallback(() => {
    setSelected(null);
    setActiveRoute(undefined);
    setSearchValue('');
    setShapes(null);
    setStops(null);
    setVisibleStopIds(null);
  }, []);

  const handleLineSelect = useCallback((lineId: string) => {
    setActiveRoute(lineId);
    setSearchValue(lineId);
    setSelected(null);
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const v = searchValue.trim();
    if (v) { setActiveRoute(v); setSelected(null); } else { handleClear(); }
  }

  return (
    <div className="flex h-screen bg-canvas">

      {/* ═══ SIDEBAR ═══════════════════════════════════════════════════════ */}
      <aside className="w-[340px] shrink-0 flex flex-col bg-surface border-r border-wire overflow-hidden relative z-10">

        {/* ── App header ─────────────────────────────────────────────── */}
        <div className="px-5 pt-[18px] pb-4 border-b border-wire bg-panel shrink-0">

          {/* Branding row */}
          <div className="flex items-center justify-between mb-[14px]">
            <div className="flex items-center gap-3">
              <img src="/stm.png" alt="STM" className="h-9 rounded-lg shrink-0" />
              <div>
                <div className="font-syne font-extrabold text-base text-hi tracking-[-0.5px]">
                  STM Live
                </div>
                <div className="text-10 text-dim font-ibm-mono tracking-[0.3px]">
                  Montréal Transit
                </div>
              </div>
            </div>

            {/* Live indicator */}
            <div className="flex items-center gap-[5px]">
              <span className="live-dot" />
              <span className="text-10 text-accent font-ibm-mono font-semibold tracking-[0.5px]">LIVE</span>
            </div>
          </div>

          {/* Search / line filter */}
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Filter by line  ·  e.g. 80, 24, 105"
              className="w-full py-2.5 pl-[14px] pr-9 bg-elevated border border-wire rounded-[10px] text-hi text-13 outline-none font-ibm-sans transition-colors duration-150 focus:border-wire-md"
            />
            {searchValue && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute right-[10px] top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer text-dim text-base p-1 leading-none hover:text-hi transition-colors"
              >
                ×
              </button>
            )}
          </form>

          {/* Active line badge */}
          {activeRoute && (
            <div className="mt-2.5 flex items-center gap-1.5 text-11 text-muted font-ibm-mono">
              <span className="px-2 py-0.5 rounded-[6px] bg-accent-dim border border-[rgba(0,212,170,0.2)] text-accent font-semibold">
                Line {activeRoute}
              </span>
              {routeCount > 0 && (
                <span className="text-dim">
                  · {routeCount} bus{routeCount !== 1 ? 'es' : ''}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── Panel content ───────────────────────────────────────── */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {selected ? (
            <BusDetailPanel
              vehicle={selected.props}
              lat={selected.lat}
              lng={selected.lng}
              stops={stops as Parameters<typeof BusDetailPanel>[0]['stops']}
              onClose={handleClear}
              onOrderedStops={(ids) => setVisibleStopIds(new Set(ids))}
            />
          ) : (
            <LinesList activeRoute={activeRoute} onSelect={handleLineSelect} />
          )}
        </div>
      </aside>

      {/* ═══ MAP ═══════════════════════════════════════════════════════════ */}
      <main className="flex-1 relative overflow-hidden">
        <Suspense fallback={<div className="h-full bg-canvas" />}>
          <TransitMap
            route={activeRoute}
            shapes={shapes}
            stops={stops}
            onVehicleSelect={handleVehicleSelect}
            onVehicleCount={setRouteCount}
            selectedVehicleId={selected?.props.vehicleId}
            selectedBearing={selected?.props.bearing}
            visibleStopIds={visibleStopIds}
          />
        </Suspense>
      </main>
    </div>
  );
}

// ── Lines list ────────────────────────────────────────────────────────────────

interface RouteInfo { shortName: string; color: string }

function LinesList({ activeRoute, onSelect }: { activeRoute?: string; onSelect: (id: string) => void }) {
  const [lines, setLines] = useState<RouteInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? '';
    fetch(`${base}/api/routes`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.routes) setLines(data.routes as RouteInfo[]); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-11 text-dim font-ibm-mono">
        Loading lines…
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-5 pt-[14px] pb-[10px] text-10 text-dim uppercase tracking-[0.8px] font-ibm-mono shrink-0 border-b border-wire">
        All Lines
        <span className="ml-1.5 text-ghost">{lines.length} total</span>
      </div>

      {/* Scrollable grid */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="flex flex-wrap gap-1.5">
          {lines.map((line) => {
            const isActive = line.shortName === activeRoute;
            return (
              <button
                key={line.shortName}
                onClick={() => onSelect(line.shortName)}
                className="py-1.5 px-[11px] rounded-lg font-ibm-mono text-xs cursor-pointer transition-all duration-[120ms] outline-none"
                style={{
                  background:    isActive ? `${line.color}28` : `${line.color}12`,
                  border:        `1px solid ${isActive ? `${line.color}70` : `${line.color}30`}`,
                  color:         isActive ? line.color : `${line.color}cc`,
                  fontWeight:    isActive ? 700 : 500,
                  letterSpacing: '0.2px',
                  boxShadow:     isActive ? `0 0 8px ${line.color}22` : 'none',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLButtonElement).style.background = `${line.color}22`;
                    (e.currentTarget as HTMLButtonElement).style.borderColor = `${line.color}50`;
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLButtonElement).style.background = `${line.color}12`;
                    (e.currentTarget as HTMLButtonElement).style.borderColor = `${line.color}30`;
                  }
                }}
              >
                {line.shortName}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
