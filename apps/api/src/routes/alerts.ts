import { ServiceStatusClient } from '@stm-mcp/core';
import { Router, type Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { createCacheMiddleware } from '../middleware/cache';

const router: ExpressRouter = Router();

const client = new ServiceStatusClient({
  apiKey: env.STM_API_KEY,
});

const querySchema = z.object({
  type: z
    .enum(['metro', 'bus', 'train'])
    .optional(),
});

/**
 * GET /api/alerts
 *
 * Returns current STM service alerts from the État du Service API.
 * Results are cached in Redis for 30 seconds (alerts change infrequently).
 *
 * Query params:
 *   type  (optional) – filter by mode: metro | bus | train
 */
router.get('/', createCacheMiddleware(120), async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid query parameters',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const data = await client.fetchServiceAlerts(parsed.data.type);
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[Alerts] Error:', message);
    res.status(502).json({ error: 'Failed to fetch service alerts', details: message });
  }
});

export default router;
