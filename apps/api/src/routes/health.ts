import { Router, type Router as ExpressRouter } from 'express';
import { checkRedisHealth } from '../lib/redis';

const router: ExpressRouter = Router();
const startTime = Date.now();

/**
 * GET /api/health
 *
 * Liveness / readiness probe used by Docker, Railway, and monitoring tools.
 * Returns HTTP 200 even when Redis is degraded so the process stays alive.
 */
router.get('/', async (_req, res) => {
  const redisStatus = await checkRedisHealth();

  const body = {
    status: redisStatus === 'ok' ? 'ok' : 'degraded',
    version: process.env.npm_package_version ?? '1.0.0',
    uptime: Math.floor((Date.now() - startTime) / 1000),
    checks: {
      redis: redisStatus,
    },
  };

  res.status(200).json(body);
});

export default router;
