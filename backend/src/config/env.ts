import { z } from 'zod';
import dotenv from 'dotenv';

// Deliberately imported here (not in env.ts) so `app.ts` stays pure/importable
// in tests without a .env present.
dotenv.config();

/**
 * Central, validated environment configuration.
 *
 * All values have development-friendly defaults so the app boots in dev/tests
 * without ceremony, but the config is fully validated so a misconfigured
 * production deploy fails fast instead of failing at runtime.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5001),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/digital_menu'),
  JWT_SECRET: z.string().min(1).default('dev-secret-do-not-use-in-prod'),
  CORS_ORIGINS: z.string().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  SSE_MAX_CLIENTS: z.coerce.number().int().positive().default(50),
  MENU_CACHE_TTL_MS: z.coerce.number().int().nonnegative().default(30000),
  ERROR_WEBHOOK_URL: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

export const env: z.infer<typeof envSchema> = parsed.success
  ? parsed.data
  : (() => {
      if (process.env.NODE_ENV === 'production') {
        // Fail fast in production — a misconfigured server must not boot.
        console.error('[config/env] Invalid environment configuration:');
        console.error(parsed.error.flatten().fieldErrors);
        throw new Error('Invalid environment configuration');
      }
      // In development, fall back to pure defaults so local work is frictionless.
      return envSchema.parse({});
    })();