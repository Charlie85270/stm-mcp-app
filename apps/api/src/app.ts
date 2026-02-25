import cors from 'cors';
import express, { type Application } from 'express';
import { apiLimiter } from './middleware/rate-limit';
import alertsRouter from './routes/alerts';
import arrivalsRouter from './routes/arrivals';
import healthRouter from './routes/health';
import positionsRouter from './routes/positions';
import routesRouter from './routes/routes';
import tripUpdatesRouter from './routes/trip-updates';
import shapesRouter from './routes/shapes';
import stopsRouter from './routes/stops';

export function createApp(): Application {
  const app = express();

  // ── Global middleware ──────────────────────────────────────────────
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ?? '*',
      methods: ['GET', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(apiLimiter);

  // ── Security headers ───────────────────────────────────────────────
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // ── Routes ────────────────────────────────────────────────────────
  app.use('/api/positions', positionsRouter);
  app.use('/api/arrivals', arrivalsRouter);
  app.use('/api/alerts', alertsRouter);
  app.use('/api/routes', routesRouter);
  app.use('/api/trip-updates', tripUpdatesRouter);
  app.use('/api/shapes', shapesRouter);
  app.use('/api/stops', stopsRouter);
  app.use('/api/health', healthRouter);

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Global error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('[App] Unhandled error:', err);
      res.status(500).json({ error: 'Internal server error' });
    },
  );

  return app;
}
