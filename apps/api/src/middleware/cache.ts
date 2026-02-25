import type { NextFunction, Request, Response } from 'express';
import { getRedis } from '../lib/redis';

/**
 * Creates an Express middleware that caches JSON responses in Redis.
 *
 * Cache key format: `api:GET:/api/positions?route=80`
 *
 * On Redis failure the middleware falls through gracefully – the request
 * is served from the upstream (STM API) without caching.
 */
export function createCacheMiddleware(ttlSeconds: number) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = `api:${req.method}:${req.originalUrl}`;
    const redis = getRedis();

    // ── Try cache read ────────────────────────────────────────────────
    try {
      const cached = await redis.get(key);
      if (cached) {
        res.setHeader('X-Cache', 'HIT');
        res.setHeader('Content-Type', 'application/json');
        res.send(cached);
        return;
      }
    } catch (err) {
      // Non-fatal – continue without cache
      console.warn('[Cache] Read error:', (err as Error).message);
    }

    // ── Intercept res.json to populate cache ─────────────────────────
    const originalJson = res.json.bind(res) as (body: unknown) => Response;

    res.json = (body: unknown): Response => {
      // Only cache successful responses
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const serialized = JSON.stringify(body);
        redis
          .setex(key, ttlSeconds, serialized)
          .catch((err: Error) =>
            console.warn('[Cache] Write error:', err.message),
          );
      }
      res.setHeader('X-Cache', 'MISS');
      return originalJson(body);
    };

    next();
  };
}
