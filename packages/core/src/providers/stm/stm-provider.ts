import type {
  ArrivalResponse,
  STMProviderConfig,
  VehicleFeature,
  VehicleFeatureCollection,
} from '@stm-mcp/types';
import type { TransitProvider } from '../transit-provider.interface';
import { GtfsRealtimeClient } from './gtfs-client';

/**
 * Société de transport de Montréal (STM) transit provider.
 *
 * Implements the generic {@link TransitProvider} interface by fetching
 * live data from the official STM GTFS-Realtime feeds.
 */
export class STMProvider implements TransitProvider {
  private readonly client: GtfsRealtimeClient;

  constructor(config: STMProviderConfig) {
    this.client = new GtfsRealtimeClient(config);
  }

  getProviderName(): string {
    return 'STM – Société de transport de Montréal';
  }

  /**
   * Returns live vehicle positions as a GeoJSON FeatureCollection.
   *
   * @param route  Optional route ID filter (e.g. "80", "24").
   */
  async getVehiclePositions(route?: string): Promise<VehicleFeatureCollection> {
    const entities = await this.client.fetchVehiclePositions();

    const features: VehicleFeature[] = [];

    for (const entity of entities) {
      const vehicle = entity.vehicle;
      if (!vehicle?.position) continue;

      const routeId = vehicle.trip?.routeId ?? '';
      if (route && routeId !== route) continue;

      const lat = vehicle.position.latitude;
      const lng = vehicle.position.longitude;

      // Skip entities with invalid coordinates
      if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) continue;

      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          // GeoJSON uses [longitude, latitude] order
          coordinates: [lng, lat],
        },
        properties: {
          vehicleId: vehicle.vehicle?.id ?? entity.id ?? 'unknown',
          routeId,
          tripId: vehicle.trip?.tripId ?? '',
          bearing:
            vehicle.position.bearing != null
              ? Number(vehicle.position.bearing)
              : undefined,
          speed:
            vehicle.position.speed != null
              ? Number(vehicle.position.speed)
              : undefined,
          timestamp: toLong(vehicle.timestamp),
          label: vehicle.vehicle?.label ?? undefined,
          occupancyStatus:
            vehicle.occupancyStatus != null
              ? String(vehicle.occupancyStatus)
              : undefined,
        },
      });
    }

    return {
      type: 'FeatureCollection',
      features,
    };
  }

  /**
   * Returns the remaining stops for a specific trip, with predicted arrival times.
   * Stops are in sequence order (next stop first).
   */
  async getStopTimesForTrip(tripId: string) {
    return this.client.fetchStopTimesForTrip(tripId);
  }

  /**
   * Returns upcoming arrivals for a specific stop.
   *
   * @param stopId  The STM stop identifier (e.g. "51543").
   */
  async getArrivals(stopId: string): Promise<ArrivalResponse> {
    const arrivals = await this.client.fetchArrivalsForStop(stopId);

    return {
      stopId,
      arrivals,
      fetchedAt: Math.floor(Date.now() / 1000),
    };
  }
}

// ------------------------------------------------------------------
// Utilities
// ------------------------------------------------------------------

function toLong(value: { toNumber(): number } | number | null | undefined): number {
  if (value == null) return Math.floor(Date.now() / 1000);
  if (typeof value === 'number') return value;
  return value.toNumber();
}
