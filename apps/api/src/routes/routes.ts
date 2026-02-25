import { Router, type Router as ExpressRouter } from 'express';
import { gtfsStatic } from '../lib/gtfs-static';
import { createCacheMiddleware } from '../middleware/cache';

const router: ExpressRouter = Router();

/**
 * GET /api/routes
 *
 * Returns all route short names with their colors, sorted numerically.
 * Results are cached for 1 hour (GTFS static changes rarely).
 */
router.get('/', createCacheMiddleware(3600), async (_req, res) => {
  try {
    const routes = await gtfsStatic.getAllRoutes();
    routes.sort((a, b) => {
      const na = parseInt(a.shortName, 10);
      const nb = parseInt(b.shortName, 10);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return a.shortName.localeCompare(b.shortName);
    });
    res.json({ routes });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Routes] Error:', message);
    res.status(502).json({ error: 'Failed to fetch routes', details: message });
  }
});

export default router;
