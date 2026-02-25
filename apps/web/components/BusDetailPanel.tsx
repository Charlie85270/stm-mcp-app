'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { VehicleProperties } from '@stm-mcp/types';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { X } from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────

interface StopFeature {
  properties: { id: string; name: string; routeId: string };
  geometry: { type: string; coordinates: [number, number] };
}
interface GeoJsonFC { features: StopFeature[] }

interface RouteStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  dist: number;
}

interface TripStopUpdate {
  stopId: string;
  stopSequence: number;
  arrivalTime: number;
  delay: number;
  stopName?: string | null;
  lat?: number | null;
  lon?: number | null;
}

interface BusDetailPanelProps {
  vehicle: VehicleProperties;
  lat: number;
  lng: number;
  stops: GeoJsonFC | null;
  onClose: () => void;
  onOrderedStops?: (ids: string[]) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

function bearingLabel(deg: number) {
  const dir = COMPASS[Math.round(deg / 45) % 8] ?? 'N';
  const arrows: Record<string, string> = {
    N: '↑', NE: '↗', E: '→', SE: '↘', S: '↓', SW: '↙', W: '←', NW: '↖',
  };
  return { dir, arrow: arrows[dir] ?? '↑' };
}

function fmtSpeed(mps?: number) {
  return mps != null ? `${(mps * 3.6).toFixed(0)} km/h` : '—';
}

function fmtTime(unix: number) {
  return new Date(unix * 1000).toLocaleTimeString('en-CA', {
    hour12: false, hour: '2-digit', minute: '2-digit',
  });
}

function fmtMinsAway(unix: number) {
  const diff = Math.round((unix * 1000 - Date.now()) / 60000);
  if (diff <= 0) return 'Now';
  return `${diff} min`;
}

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

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const OCC: Record<string, { label: string; color: string; fill: number }> = {
  '0': { label: 'Empty',         color: '#22c55e', fill: 0.10 },
  '1': { label: 'Many seats',    color: '#22c55e', fill: 0.30 },
  '2': { label: 'Few seats',     color: '#f59e0b', fill: 0.55 },
  '3': { label: 'Standing room', color: '#f97316', fill: 0.75 },
  '4': { label: 'Very crowded',  color: '#f97316', fill: 0.88 },
  '5': { label: 'Full',          color: '#ef4444', fill: 1.00 },
  '6': { label: 'Not boarding',  color: '#6b7280', fill: 1.00 },
};
const NO_OCC = { label: 'No data', color: '#3d5468', fill: 0 };

// ── Component ─────────────────────────────────────────────────────────────────

export default function BusDetailPanel({
  vehicle, lat, lng, stops, onClose, onOrderedStops,
}: BusDetailPanelProps) {
  const [tripUpdates, setTripUpdates] = useState<TripStopUpdate[]>([]);
  const currentStopRef = useRef<HTMLDivElement | null>(null);

  const occ = OCC[vehicle.occupancyStatus ?? ''] ?? NO_OCC;
  const heading = vehicle.bearing != null ? bearingLabel(vehicle.bearing) : null;

  // Build stops from static GTFS data (representative-trip order)
  const rawStops = useMemo<RouteStop[]>(() =>
    (stops?.features ?? []).map((f) => ({
      id: f.properties.id,
      name: f.properties.name,
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
      dist: haversine(lat, lng, f.geometry.coordinates[1], f.geometry.coordinates[0]),
    })),
    [stops, lat, lng],
  );

  useEffect(() => {
    if (!vehicle.tripId) return;
    const base = process.env.NEXT_PUBLIC_API_URL ?? '';
    fetch(`${base}/api/trip-updates?tripId=${encodeURIComponent(vehicle.tripId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.stopTimeUpdates) setTripUpdates(data.stopTimeUpdates); })
      .catch(() => {});
  }, [vehicle.tripId]);

  const tripUpdateMap = useMemo(
    () => new Map(tripUpdates.map((u) => [u.stopId, u])),
    [tripUpdates],
  );

  // Proximity-based time lookup: for each static stop, find the nearest GTFS-RT stop
  // (by lat/lon from the enriched API response). Used when stop IDs don't match
  // (opposite-direction trips use different physical stop IDs).
  const tripTimeByStop = useMemo(() => {
    const map = new Map<string, TripStopUpdate>();
    for (const stop of rawStops) {
      const exact = tripUpdateMap.get(stop.id);
      if (exact) { map.set(stop.id, exact); continue; }
      let best: TripStopUpdate | null = null;
      let bestDist = 120; // max 120 m for same stop (opposite side of street)
      for (const u of tripUpdates) {
        if (u.lat == null || u.lon == null) continue;
        const d = haversine(stop.lat, stop.lng, u.lat, u.lon);
        if (d < bestDist) { bestDist = d; best = u; }
      }
      if (best) map.set(stop.id, best);
    }
    return map;
  }, [rawStops, tripUpdates, tripUpdateMap]);

  // Direction detection — two strategies applied in order:
  //
  // 1. ID-based: find the first two GTFS-RT stops that also exist in rawStops and
  //    check whether their indices are ascending (keep) or descending (reverse).
  //    Some routes use direction-specific terminal stop IDs not present in the
  //    representative trip, so we skip those.
  //
  // 2. Bearing-based fallback: when no ID matches are found (e.g. the bus is on the
  //    opposite-direction trip whose intermediate stops all have different IDs), compare
  //    the static list's overall bearing to the vehicle bearing.
  const orderedStops = useMemo<RouteStop[]>(() => {
    const matchedIndices = tripUpdates
      .map((u) => rawStops.findIndex((s) => s.id === u.stopId))
      .filter((idx) => idx >= 0);

    if (matchedIndices.length >= 2) {
      return matchedIndices[0]! > matchedIndices[1]! ? [...rawStops].reverse() : rawStops;
    }

    // Bearing-based fallback
    if (vehicle.bearing != null && rawStops.length >= 2) {
      const first = rawStops[0]!;
      const last  = rawStops[rawStops.length - 1]!;
      const staticBearing = geoBearing(first.lat, first.lng, last.lat, last.lng);
      if (angleDiff(staticBearing, vehicle.bearing) > 90) {
        return [...rawStops].reverse();
      }
    }

    return rawStops;
  }, [rawStops, tripUpdates, vehicle.bearing]);

  // Notify parent of the correctly-ordered stop IDs (used to filter map markers)
  useEffect(() => {
    onOrderedStops?.(orderedStops.map((s) => s.id));
  }, [orderedStops, onOrderedStops]);

  // Current position detection:
  // Find GTFS-RT stops that appear in orderedStops and pick the one geographically
  // closest to the bus. This prevents mistakenly selecting a distant stop (e.g. the
  // destination terminal) when the "nearby" GTFS-RT stops use direction-specific IDs
  // not present in the static representative trip.
  const now = Math.floor(Date.now() / 1000);
  const tripNearestIdx = (() => {
    const candidates = tripUpdates
      .filter((u) => u.arrivalTime > 0 && orderedStops.some((s) => s.id === u.stopId))
      .map((u) => {
        const idx  = orderedStops.findIndex((s) => s.id === u.stopId);
        const stop = orderedStops[idx]!;
        return { idx, dist: haversine(lat, lng, stop.lat, stop.lng) };
      })
      .filter((c) => c.dist < 500)            // must be within 500 m of bus
      .sort((a, b) => a.dist - b.dist);       // nearest first

    return candidates[0]?.idx ?? -1;
  })();

  const nearestIndex = tripNearestIdx >= 0
    ? tripNearestIdx
    : orderedStops.reduce((best, stop, i) =>
        orderedStops[best] && stop.dist < orderedStops[best]!.dist ? i : best, 0);

  const routeProgress = orderedStops.length > 1
    ? nearestIndex / (orderedStops.length - 1)
    : 0;

  useEffect(() => {
    currentStopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [nearestIndex]);

  return (
    <div className="panel-enter flex-1 overflow-hidden flex flex-col bg-surface">

      {/* ── Route header ───────────────────────────────────────────── */}
      <div className="px-5 pt-[18px] pb-4 border-b border-wire bg-panel">
        <div className="flex items-start justify-between mb-[14px]">
          <div className="flex items-center gap-3">
            {/* Route ID badge */}
            <div
              className="w-[46px] h-[46px] rounded-[13px] flex items-center justify-center font-syne font-extrabold text-lg shrink-0"
              style={{
                background: `${occ.color}18`,
                border:     `1.5px solid ${occ.color}40`,
                color:       occ.color,
              }}
            >
              {vehicle.routeId}
            </div>
            <div>
              <div className="font-syne font-bold text-lg text-hi tracking-[-0.4px]">
                Line {vehicle.routeId}
              </div>
              <div className="flex items-center gap-1.5 mt-[3px]">
                <span className="live-dot" />
                <span className="text-10 text-accent font-ibm-mono font-semibold tracking-[0.5px]">LIVE</span>
                <span className="text-dim text-10 font-ibm-mono">· #{vehicle.vehicleId}</span>
              </div>
            </div>
          </div>
          <Button variant="icon" size="icon" onClick={onClose} className="shrink-0">
            <X size={14} />
          </Button>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: 'Direction', value: heading ? `${heading.arrow} ${heading.dir}` : '—', accent: heading != null },
            { label: 'Speed',     value: fmtSpeed(vehicle.speed),                             accent: false },
            { label: 'Updated',   value: vehicle.timestamp ? fmtTime(vehicle.timestamp) : '—', accent: false },
          ].map((s) => (
            <div
              key={s.label}
              className={cn(
                'rounded-[10px] px-2.5 pt-2.5 pb-2',
                s.accent
                  ? 'bg-accent-dim border border-[rgba(0,212,170,0.2)]'
                  : 'bg-elevated border border-wire',
              )}
            >
              <div className="text-9 text-dim uppercase tracking-[0.8px] font-ibm-mono mb-[5px]">
                {s.label}
              </div>
              <div className={cn('text-sm font-semibold font-ibm-mono', s.accent ? 'text-accent' : 'text-hi')}>
                {s.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Occupancy ──────────────────────────────────────────────── */}
      <div className="px-5 py-[14px] border-b border-wire">
        <div className="flex items-center justify-between mb-2">
          <span className="text-10 text-dim uppercase tracking-[0.8px] font-ibm-mono">Occupancy</span>
          <span
            className="px-2.5 py-0.5 rounded-[20px] text-11 font-semibold font-ibm-sans"
            style={{
              background: `${occ.color}18`,
              border:     `1px solid ${occ.color}40`,
              color:       occ.color,
            }}
          >
            {occ.label}
          </span>
        </div>
        <div className="h-1.5 bg-elevated rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              background: `linear-gradient(90deg, ${occ.color}cc, ${occ.color})`,
              width:      `${Math.max(occ.fill * 100, occ.fill > 0 ? 6 : 0)}%`,
            }}
          />
        </div>
      </div>

      {/* ── Route Progress ─────────────────────────────────────────── */}
      {orderedStops.length > 0 && (
        <div className="px-5 py-[14px] border-b border-wire">
          <div className="flex items-center justify-between mb-2">
            <span className="text-10 text-dim uppercase tracking-[0.8px] font-ibm-mono">Route Progress</span>
            <span className="text-11 text-muted font-ibm-mono">
              {nearestIndex + 1}
              <span className="text-dim"> / {orderedStops.length}</span>
            </span>
          </div>
          <div className="h-1.5 bg-elevated rounded-full overflow-hidden mb-[7px]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent to-[#0099ff] transition-[width] duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${Math.max(routeProgress * 100, routeProgress > 0 ? 4 : 0)}%` }}
            />
          </div>
          <div className="flex justify-between text-10 text-ghost font-ibm-mono">
            <span className="max-w-[45%] overflow-hidden text-ellipsis whitespace-nowrap">
              {orderedStops[0]?.name ?? '—'}
            </span>
            <span className="max-w-[45%] overflow-hidden text-ellipsis whitespace-nowrap text-right">
              {orderedStops[orderedStops.length - 1]?.name ?? '—'}
            </span>
          </div>
        </div>
      )}

      {/* ── Next stops (from GTFS-RT trip updates) ─────────────────── */}
      {tripUpdates.length > 0 && (
        <div className="px-5 py-[14px] border-b border-wire">
          <div className="text-10 text-dim uppercase tracking-[0.8px] font-ibm-mono mb-2.5">
            Next stops · <span className="text-ghost">this bus</span>
          </div>
          <div className="flex gap-1.5">
            {tripUpdates.slice(0, 4).map((u, i) => {
              const stopName = u.stopName
                || orderedStops.find((s) => s.id === u.stopId)?.name
                || `#${u.stopId}`;
              return (
                <div
                  key={u.stopId}
                  className={cn(
                    'flex-1 py-[9px] px-1.5 rounded-[10px] text-center min-w-0',
                    i === 0
                      ? 'bg-accent-dim border border-[rgba(0,212,170,0.25)]'
                      : 'bg-elevated border border-wire',
                  )}
                >
                  <div className={cn('text-13 font-semibold font-ibm-mono', i === 0 ? 'text-accent' : 'text-muted')}>
                    {u.arrivalTime > 0 ? fmtMinsAway(u.arrivalTime) : '—'}
                  </div>
                  <div className="text-9 text-dim font-ibm-sans mt-[3px] overflow-hidden text-ellipsis whitespace-nowrap">
                    {stopName}
                  </div>
                  {u.delay !== 0 && (
                    <div
                      className="text-9 font-ibm-mono mt-0.5"
                      style={{ color: u.delay > 0 ? '#f97316' : '#22c55e' }}
                    >
                      {u.delay > 0 ? `+${Math.round(u.delay / 60)}m` : `-${Math.round(-u.delay / 60)}m`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Route stops timeline ──────────────────────────────────── */}
      <div className="flex-1 overflow-hidden flex flex-col min-h-0">
        <div className="px-5 pt-[14px] pb-2 text-10 text-dim uppercase tracking-[0.8px] font-ibm-mono shrink-0">
          Stops
          <span className="ml-1.5 text-ghost">{orderedStops.length} total</span>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-5">
          {orderedStops.map((stop, i) => {
            const isFirst   = i === 0;
            const isLast    = i === orderedStops.length - 1;
            const isCurrent = i === nearestIndex;
            const isPast    = i < nearestIndex;

            return (
              <div
                key={stop.id}
                ref={isCurrent ? currentStopRef : null}
                className="flex gap-2.5"
              >
                {/* Timeline column */}
                <div className="flex flex-col items-center w-[14px] shrink-0">
                  {/* Top connector */}
                  <div className={cn(
                    'flex-none h-2 w-0.5',
                    isFirst              ? 'bg-transparent'
                    : isPast || isCurrent ? 'bg-accent'
                    : 'bg-elevated',
                  )} />
                  {/* Stop dot */}
                  <div className={cn(
                    'rounded-full shrink-0 border-2 transition-all duration-200',
                    isCurrent
                      ? 'w-3 h-3 bg-accent border-accent shadow-[0_0_8px_var(--accent-glow)]'
                      : isPast
                        ? 'w-2 h-2 bg-dim border-dim'
                        : 'w-2 h-2 bg-elevated border-wire-md',
                  )} />
                  {/* Bottom connector */}
                  <div className={cn(
                    'flex-1 min-h-4 w-0.5',
                    isLast   ? 'bg-transparent'
                    : isPast ? 'bg-accent'
                    : 'bg-elevated',
                  )} />
                </div>

                {/* Stop content */}
                <div className="flex-1 pt-[3px] pb-1 min-w-0">
                  <div className="flex items-center gap-1.5 justify-between">
                    <div className={cn(
                      'text-xs font-ibm-sans overflow-hidden text-ellipsis whitespace-nowrap flex-1 min-w-0',
                      isCurrent ? 'text-hi font-semibold'
                      : isPast  ? 'text-dim'
                      : 'text-muted',
                    )}>
                      {stop.name}
                    </div>
                    {(() => {
                      const u = tripTimeByStop.get(stop.id);
                      if (!u || u.arrivalTime <= 0) return null;
                      return (
                        <span className={cn(
                          'text-10 font-ibm-mono shrink-0',
                          isCurrent ? 'text-accent' : 'text-dim',
                        )}>
                          {fmtMinsAway(u.arrivalTime)}
                        </span>
                      );
                    })()}
                  </div>
                  {isCurrent && (
                    <div className="text-10 text-accent font-ibm-mono mt-0.5">← next stop</div>
                  )}
                  {(isFirst || isLast) && !isCurrent && (
                    <div className="text-9 text-ghost font-ibm-mono mt-[1px] uppercase tracking-[0.5px]">
                      {isFirst ? 'Start' : 'End'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
