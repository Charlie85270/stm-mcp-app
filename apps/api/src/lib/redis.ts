import Redis from 'ioredis';
import { env } from '../config/env';

let client: Redis | null = null;

export function getRedis(): Redis {
  if (!client) {
    client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      enableOfflineQueue: false,
    });

    client.on('connect', () => console.log('[Redis] Connected'));
    client.on('error', (err: Error) =>
      console.error('[Redis] Error:', err.message),
    );
    client.on('reconnecting', () => console.warn('[Redis] Reconnecting...'));
  }
  return client;
}

export async function checkRedisHealth(): Promise<'ok' | 'error'> {
  try {
    await getRedis().ping();
    return 'ok';
  } catch {
    return 'error';
  }
}
