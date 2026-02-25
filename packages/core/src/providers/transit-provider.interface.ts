import type { ArrivalResponse, VehicleFeatureCollection } from '@stm-mcp/types';

/**
 * Universal transit provider interface.
 *
 * Implementing this interface allows any GTFS-compatible transit agency
 * (STM, TTC, MTA, etc.) to be plugged into the system without changing
 * any upstream consumers.
 */
export interface TransitProvider {
  /**
   * Returns the human-readable name of this transit provider.
   * e.g. "STM – Société de transport de Montréal"
   */
  getProviderName(): string;

  /**
   * Fetch live vehicle positions as a GeoJSON FeatureCollection.
   *
   * @param route  Optional route ID to filter results.
   *               If omitted, all active vehicles are returned.
   */
  getVehiclePositions(route?: string): Promise<VehicleFeatureCollection>;

  /**
   * Fetch upcoming arrivals for a given stop.
   *
   * @param stopId  The agency-specific stop identifier.
   */
  getArrivals(stopId: string): Promise<ArrivalResponse>;
}
