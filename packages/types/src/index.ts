import type { Feature, FeatureCollection, Point } from 'geojson';

// ============================================================
// Vehicle Position Types
// ============================================================

export interface VehicleProperties {
  vehicleId: string;
  routeId: string;
  tripId: string;
  bearing?: number;
  speed?: number;
  timestamp: number;
  occupancyStatus?: string;
  label?: string;
}

export type VehicleFeature = Feature<Point, VehicleProperties>;

export type VehicleFeatureCollection = FeatureCollection<Point, VehicleProperties>;

// ============================================================
// Arrival Types
// ============================================================

export interface Arrival {
  tripId: string;
  routeId: string;
  stopId: string;
  /** Unix timestamp (seconds) */
  arrivalTime: number;
  /** Unix timestamp (seconds) */
  departureTime: number;
  /** Delay in seconds (positive = late, negative = early) */
  delay: number;
}

export interface ArrivalResponse {
  stopId: string;
  arrivals: Arrival[];
  fetchedAt: number;
}

// ============================================================
// Provider Configuration Types
// ============================================================

export interface STMProviderConfig {
  /** STM open data API key */
  apiKey: string;
  /** Base URL for GTFS-RT feeds. Defaults to STM production URL */
  baseUrl?: string;
  /** Request timeout in milliseconds. Defaults to 10000 */
  timeoutMs?: number;
}

// ============================================================
// API Response Types
// ============================================================

export interface HealthResponse {
  status: 'ok' | 'degraded';
  version: string;
  uptime: number;
  checks: {
    redis: 'ok' | 'error';
    stmApi: 'ok' | 'error' | 'unknown';
  };
}

export interface ApiError {
  error: string;
  details?: string;
  code?: string;
}

// ============================================================
// Service Alerts Types  (État du Service API)
// ============================================================

export interface ServiceMessage {
  /** Short heading of the alert */
  Header?: string;
  /** Full alert text */
  Text?: string;
  /** Numeric priority (0 = normal, higher = more severe) */
  Priority?: number;
  /** Alert category, e.g. "normal" | "info" | "warning" | "critical" */
  Type?: string;
}

export interface ServiceAlert {
  /** Line/route identifier */
  id: string;
  /** Human-readable line name (e.g. "80 - Avenue du Parc") */
  name?: string;
  /** Short name / route number (e.g. "80") */
  short_name?: string;
  /** Mode of transport: "metro" | "bus" | "train" */
  type?: string;
  messages: ServiceMessage[];
}

export interface ServiceAlertsResponse {
  alerts: ServiceAlert[];
  fetchedAt: number;
}

// ============================================================
// MCP Tool Argument Types
// ============================================================

export interface GetLiveBusPositionsArgs {
  route?: string;
}

export interface GetNextArrivalsArgs {
  stop_id: string;
}

export interface GenerateLiveMapLinkArgs {
  route?: string;
}

export interface GetServiceAlertsArgs {
  /** Optional filter: "metro" | "bus" | "train". Omit for all modes. */
  type?: string;
}
