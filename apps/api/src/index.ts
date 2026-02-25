import 'dotenv/config';
import { env } from './config/env';
import { createApp } from './app';
import { gtfsStatic } from './lib/gtfs-static';

const app = createApp();

const server = app.listen(env.API_PORT, () => {
  console.log(`[API] Server running on http://localhost:${env.API_PORT}`);
  console.log(`[API] Environment: ${env.NODE_ENV}`);
  console.log(`[API] Endpoints:`);
  console.log(`       GET /api/positions`);
  console.log(`       GET /api/arrivals?stopId=<id>`);
  console.log(`       GET /api/alerts`);
  console.log(`       GET /api/routes`);
  console.log(`       GET /api/trip-updates?tripId=<id>`);
  console.log(`       GET /api/shapes?routeId=<id>`);
  console.log(`       GET /api/stops?routeId=<id>`);
  console.log(`       GET /api/health`);

  // Start background GTFS static data load (shapes + stops)
  gtfsStatic.init();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[API] SIGTERM received – shutting down gracefully');
  server.close(() => {
    console.log('[API] HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
