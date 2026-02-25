import { STMProvider } from '@stm-mcp/core';
import { Router, type Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { createCacheMiddleware } from '../middleware/cache';
import { gtfsStatic } from '../lib/gtfs-static';

const router: ExpressRouter = Router();

const provider = new STMProvider({
  apiKey: env.STM_API_KEY,
  baseUrl: env.STM_API_BASE_URL,
});

const querySchema = z.object({
  tripId: z.string().trim().min(1).max(100),
});

/**
 * GET /api/trip-updates?tripId=<tripId>
 *
 * Returns the remaining stops for a specific vehicle trip, with predicted
 * arrival times from the GTFS-RT TripUpdates feed. Stops are in sequence
 * order — the first entry is the current/next stop the vehicle will visit.
 *
 * Results cached for 20 seconds (live data).
 */
router.get('/', createCacheMiddleware(20), async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'tripId query parameter is required' });
    return;
  }

  try {
    const { tripId } = parsed.data;
    const raw = await provider.getStopTimesForTrip(tripId);
    const stopTimeUpdates = raw.map((u) => {
      const stop = gtfsStatic.getStopSync(u.stopId);
      return { ...u, stopName: stop?.name ?? null, lat: stop?.lat ?? null, lon: stop?.lon ?? null };
    });
    res.json({ tripId, stopTimeUpdates });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[TripUpdates] Error:', message);
    res.status(502).json({ error: 'Failed to fetch trip updates', details: message });
  }
});

export default router;
