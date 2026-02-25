'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { VehicleFeatureCollection, VehicleProperties } from '@stm-mcp/types';
import { cn } from '@/lib/utils';

// ── Fix Leaflet default icon paths broken by webpack ───────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl:        'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl:  'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl:      'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// ── Occupancy ─────────────────────────────────────────────────────────────

interface OccupancyInfo { label: string; color: string; border: string }

const OCCUPANCY: Record<string, OccupancyInfo> = {
  '0': { label: 'Empty',              color: '#22c55e', border: '#16a34a' },
  '1': { label: 'Many seats',         color: '#22c55e', border: '#16a34a' },
  '2': { label: 'Few seats',          color: '#eab308', border: '#ca8a04' },
  '3': { label: 'Standing room only', color: '#f97316', border: '#ea580c' },
  '4': { label: 'Very crowded',       color: '#f97316', border: '#ea580c' },
  '5': { label: 'Full',               color: '#dc2626', border: '#b91c1c' },
  '6': { label: 'Not accepting',      color: '#6b7280', border: '#4b5563' },
};

const DEFAULT_OCC: OccupancyInfo = { label: 'No data', color: '#0056A6', border: '#003D7A' };

function getOcc(status: string | undefined): OccupancyInfo {
  return status ? (OCCUPANCY[status] ?? DEFAULT_OCC) : DEFAULT_OCC;
}

// ── GeoJSON types ─────────────────────────────────────────────────────────

interface GeoJsonFeature {
  type: 'Feature';
  properties: Record<string, string | number>;
  geometry: { type: string; coordinates: number[] | number[][] | number[][][] };
}
interface GeoJsonFC {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

// ── Compass ───────────────────────────────────────────────────────────────

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
function bearingToCompass(deg: number) {
  return COMPASS[Math.round(deg / 45) % 8] ?? 'N';
}

// ── Bus icon ──────────────────────────────────────────────────────────────

function createBusIcon(routeId: string, occupancyStatus?: string, bearing?: number): L.DivIcon {
  const occ = getOcc(occupancyStatus);
  const rot = bearing ?? 0;
  const bodyCenter = 24;
  const path = 'M14,1 L26,18 A12,12 0 0,1 2,18 Z';

  const svg = `
    <svg width="28" height="30" viewBox="0 0 28 30"
         style="transform:rotate(${rot}deg);transform-origin:14px ${bodyCenter}px;
                overflow:visible;filter:drop-shadow(0 2px 6px rgba(0,0,0,.6))">
      <path d="${path}" fill="${occ.color}" stroke="${occ.border}" stroke-width="2"/>
      <text x="14" y="${bodyCenter}"
            text-anchor="middle" dominant-baseline="central"
            fill="white" font-size="11" font-weight="800"
            font-family="system-ui,-apple-system,sans-serif"
            transform="rotate(${-rot},14,${bodyCenter})">
        ${routeId || '?'}
      </text>
    </svg>`;

  return L.divIcon({
    html: svg,
    className: 'bus-icon',
    iconSize: [28, 30],
    iconAnchor: [14, bodyCenter],
    popupAnchor: [0, -18],
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────

function formatTime(unixSeconds: number): string {
  if (!unixSeconds) return '—';
  return new Date(unixSeconds * 1000).toLocaleTimeString('en-CA', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
}

function hexColor(raw: string | number): string {
  return `#${String(raw).padStart(6, '0')}`;
}

// ── Direction helpers ──────────────────────────────────────────────────────

function geoBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// ── Fetch ─────────────────────────────────────────────────────────────────

async function fetchPositions(route?: string): Promise<VehicleFeatureCollection | null> {
  const base = process.env.NEXT_PUBLIC_API_URL ?? '';
  const params = route ? `?route=${encodeURIComponent(route)}` : '';
  const res = await fetch(`${base}/api/positions${params}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json() as Promise<VehicleFeatureCollection>;
}

// ── Component ─────────────────────────────────────────────────────────────

interface TransitMapProps {
  route?: string;
  shapes: GeoJsonFC | null;
  stops: GeoJsonFC | null;
  onVehicleSelect?: (props: VehicleProperties, lat: number, lng: number) => void;
  onVehicleCount?: (count: number) => void;
  selectedVehicleId?: string;
  selectedBearing?: number;
  visibleStopIds?: Set<string> | null;
}

export default function TransitMap({
  route, shapes, stops, onVehicleSelect, onVehicleCount,
  selectedVehicleId, selectedBearing, visibleStopIds,
}: TransitMapProps) {
  const [data, setData] = useState<VehicleFeatureCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [vehicleCount, setVehicleCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const fc = await fetchPositions(route);
      if (fc) {
        setData(fc);
        setVehicleCount(fc.features.length);
        onVehicleCount?.(fc.features.length);
        setLastUpdated(new Date());
        setError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load positions');
    }
  }, [route, onVehicleCount]);

  useEffect(() => {
    void refresh();
    intervalRef.current = setInterval(refresh, 20_000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [refresh]);

  // ── Filter vehicles + shapes ─────────────────────────────────────────────
  const visibleFeatures = selectedVehicleId
    ? (data?.features ?? []).filter(
        (f) => (f.properties as VehicleProperties).vehicleId === selectedVehicleId,
      )
    : (data?.features ?? []);

  const visibleShapes = (shapes?.features ?? []).filter((feature) => {
    if (selectedBearing == null) return true;
    const coords = feature.geometry.coordinates as number[][];
    if (coords.length < 2) return true;
    const [lon1, lat1] = coords[0]!;
    const [lon2, lat2] = coords[coords.length - 1]!;
    const sb = geoBearing(lat1!, lon1!, lat2!, lon2!);
    return angleDiff(sb, selectedBearing) < 90;
  });

  return (
    <div className="relative h-full w-full">

      {/* ── Status bar ──────────────────────────────────────────────────── */}
      <div className="absolute top-3 right-3 z-[1000] bg-panel border border-wire-md rounded-[10px] px-3 py-[7px] flex items-center gap-2 text-11 font-ibm-mono text-muted shadow-[0_4px_16px_rgba(0,0,0,0.4)] backdrop-blur-[8px]">
        <span
          className={cn(
            'w-[7px] h-[7px] rounded-full shrink-0',
            error ? 'bg-red-500' : 'bg-accent shadow-[0_0_6px_var(--accent-glow)]',
          )}
          style={!error ? { animation: 'live-pulse 2s ease-in-out infinite' } : undefined}
        />
        {error ? (
          <span className="text-red-500">{error}</span>
        ) : (
          <>
            <span className="text-hi font-semibold">{vehicleCount}</span>
            <span>{route ? `buses · line ${route}` : 'buses live'}</span>
            {lastUpdated && (
              <span className="text-dim">
                · {lastUpdated.toLocaleTimeString('en-CA', { hour12: false })}
              </span>
            )}
          </>
        )}
      </div>

      {/* ── Leaflet map ─────────────────────────────────────────────────── */}
      <MapContainer
        center={[45.5017, -73.5673]}
        zoom={13}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          maxZoom={19}
          subdomains="abcd"
        />

        {/* ── Route polylines ──────────────────────────────────────────── */}
        {visibleShapes.map((feature, i) => {
          let coords = feature.geometry.coordinates as number[][];
          const color = hexColor(feature.properties['color'] ?? '00d4aa');

          // Ensure shape coordinates flow in the bus's direction so the dashed
          // animation arrow points the right way. In practice the filter above
          // already guarantees angleDiff < 90°, but this normalises edge cases.
          if (selectedBearing != null && coords.length >= 2) {
            const [lon1, lat1] = coords[0]!;
            const [lon2, lat2] = coords[coords.length - 1]!;
            const sb = geoBearing(lat1!, lon1!, lat2!, lon2!);
            if (angleDiff(sb, selectedBearing) > 90) {
              coords = [...coords].reverse();
            }
          }

          const positions = coords.map(([lon, lat]) => [lat, lon] as [number, number]);
          return (
            <>
              <Polyline
                key={`shape-${i}`}
                positions={positions}
                pathOptions={{ color, weight: 4, opacity: 0.85 }}
              />
              <Polyline
                key={`shape-flow-${i}`}
                positions={positions}
                pathOptions={{
                  color: '#ffffff',
                  weight: 2,
                  opacity: 0.5,
                  dashArray: '8 8',
                  className: 'route-direction-flow',
                }}
              />
            </>
          );
        })}

        {/* ── Stop markers ─────────────────────────────────────────────── */}
        {stops?.features.map((feature) => {
          const [lon, lat] = feature.geometry.coordinates as [number, number];
          const name = String(feature.properties['name'] ?? '');
          const id   = String(feature.properties['id']   ?? '');
          if (visibleStopIds && !visibleStopIds.has(id)) return null;
          return (
            <CircleMarker
              key={`stop-${id}`}
              center={[lat, lon]}
              radius={4}
              color="rgba(255,255,255,0.4)"
              weight={1}
              fillColor="#00d4aa"
              fillOpacity={0.7}
            >
              <Popup>
                <div className="text-13 min-w-[140px]">
                  <div className="font-semibold text-accent mb-1">{name}</div>
                  <div className="text-11 text-dim font-ibm-mono">Stop #{id}</div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* ── Bus markers ──────────────────────────────────────────────── */}
        {visibleFeatures.map((feature) => {
          const [lng, lat] = feature.geometry.coordinates as [number, number];
          const props = feature.properties as VehicleProperties;
          const occ = getOcc(props.occupancyStatus);

          return (
            <Marker
              key={props.vehicleId}
              position={[lat, lng]}
              icon={createBusIcon(props.routeId, props.occupancyStatus, props.bearing)}
              eventHandlers={{ click: () => onVehicleSelect?.(props, lat, lng) }}
            >
              <Popup>
                <div className="text-xs min-w-[160px]">
                  <div className="font-bold text-sm text-accent mb-2.5 font-syne">
                    Line {props.routeId}
                  </div>
                  <table className="w-full border-separate border-spacing-y-[3px]">
                    <tbody>
                      <tr>
                        <td className="text-dim pr-3 text-11">Vehicle</td>
                        <td className="font-ibm-mono text-11">{props.vehicleId}</td>
                      </tr>
                      <tr>
                        <td className="text-dim pr-3 text-11">Occupancy</td>
                        <td>
                          <span
                            className="px-[7px] py-[1px] rounded text-10 font-semibold"
                            style={{
                              background: `${occ.color}20`,
                              border:     `1px solid ${occ.color}60`,
                              color:       occ.color,
                            }}
                          >
                            {occ.label}
                          </span>
                        </td>
                      </tr>
                      {props.bearing != null && (
                        <tr>
                          <td className="text-dim pr-3 text-11">Direction</td>
                          <td className="font-ibm-mono text-11">
                            {bearingToCompass(props.bearing)}
                            <span className="text-dim ml-1">({props.bearing.toFixed(0)}°)</span>
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="text-dim pr-3 text-11">Updated</td>
                        <td className="font-ibm-mono text-11">{formatTime(props.timestamp)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
