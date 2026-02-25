import axios, { AxiosError } from 'axios';
import * as GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import type { Arrival, STMProviderConfig } from '@stm-mcp/types';

const { transit_realtime } = GtfsRealtimeBindings;

// Convenience alias for protobuf entity type
type FeedEntity = (typeof transit_realtime.FeedMessage.prototype.entity)[number];

const DEFAULT_BASE_URL = 'https://api.stm.info/pub/od/gtfs-rt/ic/v2';
const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Low-level HTTP + protobuf client for the STM GTFS-RT feeds.
 *
 * Handles authentication, binary decoding, and type coercion.
 * Does NOT perform any caching – that responsibility belongs to callers.
 */
export class GtfsRealtimeClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: STMProviderConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------

  /**
   * Fetches and decodes the vehicle-positions GTFS-RT feed.
   */
  async fetchVehiclePositions(): Promise<FeedEntity[]> {
    const feed = await this.fetchFeed('vehiclePositions');
    return feed.entity.filter((e) => e.vehicle != null);
  }

  /**
   * Fetches and decodes the trip-updates GTFS-RT feed.
   */
  async fetchTripUpdates(): Promise<FeedEntity[]> {
    const feed = await this.fetchFeed('tripUpdates');
    return feed.entity.filter((e) => e.tripUpdate != null);
  }

  /**
   * Returns the remaining stop-time updates for a specific trip.
   * These are the stops the vehicle has NOT yet visited, in sequence order.
   */
  async fetchStopTimesForTrip(tripId: string): Promise<{
    stopId: string;
    stopSequence: number;
    arrivalTime: number;
    delay: number;
  }[]> {
    const entities = await this.fetchTripUpdates();
    for (const entity of entities) {
      const tu = entity.tripUpdate;
      if (!tu || tu.trip?.tripId !== tripId) continue;
      return (tu.stopTimeUpdate ?? []).map((stu) => ({
        stopId: stu.stopId ?? '',
        stopSequence: typeof stu.stopSequence === 'number' ? stu.stopSequence : 0,
        arrivalTime: toLong(stu.arrival?.time) || toLong(stu.departure?.time),
        delay: stu.arrival?.delay ?? stu.departure?.delay ?? 0,
      }));
    }
    return [];
  }

  /**
   * Convenience: returns all upcoming arrival/departure times for a stop.
   */
  async fetchArrivalsForStop(stopId: string): Promise<Arrival[]> {
    const entities = await this.fetchTripUpdates();
    const arrivals: Arrival[] = [];

    for (const entity of entities) {
      const tu = entity.tripUpdate;
      if (!tu) continue;

      const routeId = tu.trip?.routeId ?? '';
      const tripId = tu.trip?.tripId ?? '';

      for (const stu of tu.stopTimeUpdate ?? []) {
        if (stu.stopId !== stopId) continue;

        arrivals.push({
          tripId,
          routeId,
          stopId,
          arrivalTime: toLong(stu.arrival?.time),
          departureTime: toLong(stu.departure?.time),
          delay: stu.arrival?.delay ?? stu.departure?.delay ?? 0,
        });
      }
    }

    // Sort soonest first
    return arrivals.sort((a, b) => a.arrivalTime - b.arrivalTime);
  }

  // ------------------------------------------------------------------
  // Private helpers
  // ------------------------------------------------------------------

  private async fetchFeed(
    endpoint: 'vehiclePositions' | 'tripUpdates',
  ): Promise<typeof transit_realtime.FeedMessage.prototype> {
    const url = `${this.baseUrl}/${endpoint}`;

    try {
      const response = await axios.get<ArrayBuffer>(url, {
        headers: {
          apiKey: this.apiKey,
          Accept: 'application/x-protobuf',
        },
        responseType: 'arraybuffer',
        timeout: this.timeoutMs,
      });

      const buffer = new Uint8Array(response.data);
      return transit_realtime.FeedMessage.decode(buffer);
    } catch (err) {
      const axiosError = err as AxiosError;
      if (axiosError.isAxiosError) {
        const status = axiosError.response?.status;
        if (status === 401 || status === 403) {
          throw new Error(
            `STM API authentication failed (${status}). ` +
              'Check that STM_API_KEY is set and valid.',
          );
        }
        if (status === 429) {
          throw new Error('STM API rate limit exceeded. Back off and retry.');
        }
        throw new Error(
          `STM API request failed: ${axiosError.message} (status=${status ?? 'N/A'})`,
        );
      }
      throw err;
    }
  }
}

// ------------------------------------------------------------------
// Utilities
// ------------------------------------------------------------------

/**
 * Converts a protobuf Long / number / null to a plain JS number (unix seconds).
 */
function toLong(value: { toNumber(): number } | number | null | undefined): number {
  if (value == null) return 0;
  if (typeof value === 'number') return value;
  return value.toNumber();
}
