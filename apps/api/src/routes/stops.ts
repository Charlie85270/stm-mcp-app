import { Router, type Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { gtfsStatic } from '../lib/gtfs-static';
import { createCacheMiddleware } from '../middleware/cache';

const router: ExpressRouter = Router();

const querySchema = z.object({
  routeId: z.string().trim().min(1).max(20),
});

/**
 * GET /api/stops?routeId=<shortName>
 *
 * Returns GeoJSON Point features for all stops served by a route.
 * Results are cached for 1 hour (GTFS static changes rarely).
 */
router.get('/', createCacheMiddleware(3600), async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'routeId query parameter is required' });
    return;
  }

  try {
    const { routeId } = parsed.data;
    const stops = await gtfsStatic.getRouteStops(routeId);

    const fc = {
      type: 'FeatureCollection',
      features: stops.map((stop) => ({
        type: 'Feature',
        properties: { id: stop.id, name: stop.name, routeId },
        geometry: {
          type: 'Point',
          // GeoJSON coordinates are [longitude, latitude]
          coordinates: [stop.lon, stop.lat],
        },
      })),
    };

    res.json(fc);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Stops] Error:', message);
    res.status(502).json({ error: 'Failed to fetch route stops', details: message });
  }
});

export default router;
