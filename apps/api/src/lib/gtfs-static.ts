import { GtfsStaticClient } from '@stm-mcp/core';

// Singleton shared across all API routes.
// Call gtfsStatic.init() at server startup to start background loading.
export const gtfsStatic = new GtfsStaticClient();
