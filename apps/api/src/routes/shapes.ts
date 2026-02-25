import { Router, type Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { gtfsStatic } from '../lib/gtfs-static';
import { createCacheMiddleware } from '../middleware/cache';

const router: ExpressRouter = Router();

const querySchema = z.object({
  routeId: z.string().trim().min(1).max(20),
});

/**
 * GET /api/shapes?routeId=<shortName>
 *
 * Returns GeoJSON LineString features for all shapes of a route.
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
    const [shapes, color] = await Promise.all([
      gtfsStatic.getRouteShapes(routeId),
      gtfsStatic.getRouteColor(routeId),
    ]);

    const fc = {
      type: 'FeatureCollection',
      features: shapes.map((coords, i) => ({
        type: 'Feature',
        properties: { routeId, color: color ?? '0056A6', shapeIndex: i },
        geometry: {
          type: 'LineString',
          // GeoJSON coordinates are [longitude, latitude]
          coordinates: coords.map(([lat, lon]) => [lon, lat]),
        },
      })),
    };

    res.json(fc);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Shapes] Error:', message);
    res.status(502).json({ error: 'Failed to fetch route shapes', details: message });
  }
});

export default router;
