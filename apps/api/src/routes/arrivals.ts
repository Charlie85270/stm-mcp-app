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
  stopId: z
    .string()
    .trim()
    .min(1, 'stopId is required')
    .max(20, 'stopId too long'),
});

/**
 * GET /api/arrivals?stopId=<stopId>
 *
 * Returns upcoming arrivals for a specific STM stop.
 * Results are cached in Redis for 10 seconds.
 */
router.get('/', createCacheMiddleware(30), async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid query parameters',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const data = await provider.getArrivals(parsed.data.stopId);
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Arrivals] Error:', message);
    res.status(502).json({ error: 'Failed to fetch arrivals', details: message });
  }
});

export default router;
