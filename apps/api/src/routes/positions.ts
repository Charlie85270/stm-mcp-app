import { STMProvider } from '@stm-mcp/core';
import { Router, type Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { createCacheMiddleware } from '../middleware/cache';

const router: ExpressRouter = Router();

const provider = new STMProvider({
  apiKey: env.STM_API_KEY,
  baseUrl: env.STM_API_BASE_URL,
});

const querySchema = z.object({
  route: z.string().trim().optional(),
});

/**
 * GET /api/positions
 *
 * Returns live vehicle positions as a GeoJSON FeatureCollection.
 * Results are cached in Redis for 5 seconds.
 *
 * Query params:
 *   route  (optional) – filter by route ID, e.g. ?route=80
 */
router.get('/', createCacheMiddleware(20), async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.message });
    return;
  }

  try {
    const data = await provider.getVehiclePositions(parsed.data.route);
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Positions] Error:', message);
    res.status(502).json({ error: 'Failed to fetch vehicle positions', details: message });
  }
});

export default router;
