import { z } from 'zod';

const envSchema = z.object({
  STM_API_KEY: z.string().min(1, 'STM_API_KEY is required'),
  STM_API_BASE_URL: z
    .string()
    .url()
    .default('https://api.stm.info/pub/od/gtfs-rt/ic/v2'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  API_PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

function loadEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('[Config] Invalid environment variables:');
    for (const [field, issues] of Object.entries(
      result.error.flatten().fieldErrors,
    )) {
      console.error(`  ${field}: ${issues?.join(', ')}`);
    }
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();
