import { z } from 'zod';
import dotenv from 'dotenv';

// Deliberately imported here (not in env.ts) so `app.ts` stays pure/importable
// in tests without a .env present.
dotenv.config();

const booleanString = (defaultValue: 'true' | 'false') =>
  z
    .string()
    .default(defaultValue)
    .transform((value) => value.toLowerCase() === 'true' || value === '1');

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
  /** Admin session lifetime (and JWT expiry) in hours. */
  ADMIN_SESSION_HOURS: z.coerce.number().int().positive().max(168).default(12),
  /** SameSite policy for the admin session cookie. Use `none` only for cross-site HTTPS deployments. */
  ADMIN_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  CORS_ORIGINS: z.string().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  ERROR_WEBHOOK_URL: z.string().default(''),

  // Legacy (removed in Phase 1 with the SSE/menu-cache rewrite)
  SSE_MAX_CLIENTS: z.coerce.number().int().positive().default(50),
  MENU_CACHE_TTL_MS: z.coerce.number().int().nonnegative().default(30000),

  // Public URLs
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:4000'),
  ADMIN_BASE_URL: z.string().url().default('http://localhost:4000'),
  // Public base URL of this API (used for provider callbacks such as SMS DLR)
  API_BASE_URL: z.string().default(''),

  // Verify.ET — receipt verification
  VERIFY_ET_BASE_URL: z.string().url().default('https://verify.et'),
  VERIFY_ET_API_KEY: z.string().default(''),
  VERIFY_ET_WEBHOOK_SECRET: z.string().default(''),
  VERIFY_ET_IMAGE_PROCESSING: booleanString('false'),

  // Telegram bot
  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_WEBHOOK_SECRET: z.string().default(''),
  TELEGRAM_OWNER_CHAT_ID: z.string().default(''),

  // SMS
  SMS_PROVIDER: z.enum(['afromessage', 'ethiotelecom', 'none']).default('afromessage'),
  AFROMESSAGE_API_KEY: z.string().default(''),
  AFROMESSAGE_SENDER_ID: z.string().default(''),
  /** Optional shared secret appended to the DLR callback URL and checked on delivery. */
  AFROMESSAGE_DLR_SECRET: z.string().default(''),

  // Web Push (VAPID)
  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  VAPID_SUBJECT: z.string().default('mailto:owner@example.com'),

  // Orders
  ORDER_EXPIRY_MINUTES: z.coerce.number().int().positive().default(30),
  ORDER_TIMEZONE: z.string().default('Africa/Addis_Ababa'),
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
