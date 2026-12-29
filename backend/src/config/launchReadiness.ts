import {
  isWeakJwtSecret,
  validateCorsOrigins,
  validateProductionConfig,
} from './startupChecks';

/**
 * Launch-readiness checklist shared by `npm run env:check` and the tests.
 * Values are never printed — only whether each integration is configured and
 * a short, secret-free hint.
 */
export interface LaunchConfig {
  NODE_ENV: string;
  MONGODB_URI: string;
  JWT_SECRET: string;
  CORS_ORIGINS: string;
  PUBLIC_BASE_URL: string;
  ADMIN_BASE_URL: string;
  API_BASE_URL: string;
  ORDER_TIMEZONE: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
  VERIFY_ET_BASE_URL: string;
  VERIFY_ET_API_KEY: string;
  VERIFY_ET_WEBHOOK_SECRET: string;
  VERIFY_ET_IMAGE_PROCESSING: boolean;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  SMS_PROVIDER: string;
  AFROMESSAGE_API_KEY: string;
  AFROMESSAGE_SENDER_ID: string;
  AFROMESSAGE_DLR_SECRET: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
}

export interface ReadinessCheck {
  name: string;
  ready: boolean;
  detail: string;
}

export interface LaunchReadiness {
  checks: ReadinessCheck[];
  blockingErrors: string[];
}

const isLocalHost = (hostname: string): boolean => {
  const host = hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]'
  );
};

export const isSecurePublicUrl = (
  value: string,
  requireHttps: boolean
): boolean => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (requireHttps) {
      if (url.protocol !== 'https:') return false;
      if (isLocalHost(url.hostname)) return false;
    }
    return true;
  } catch {
    return false;
  }
};

export const isValidTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
};

export const evaluateLaunchReadiness = (
  config: LaunchConfig
): LaunchReadiness => {
  const production = config.NODE_ENV === 'production';
  const corsErrors = validateCorsOrigins(config.CORS_ORIGINS);
  const corsConfigured = config.CORS_ORIGINS.trim().length > 0;
  const publicUrlsSecure =
    isSecurePublicUrl(config.PUBLIC_BASE_URL, production) &&
    isSecurePublicUrl(config.ADMIN_BASE_URL, production);
  const mongoReady =
    Boolean(config.MONGODB_URI) &&
    !(production && /(?:localhost|127\.0\.0\.1)/.test(config.MONGODB_URI));

  const checks: ReadinessCheck[] = [
    {
      name: 'MongoDB',
      ready: mongoReady,
      detail: !config.MONGODB_URI
        ? 'set MONGODB_URI'
        : production && !mongoReady
          ? 'localhost URI is not suitable for production — use Atlas'
          : production
            ? 'remote URI set'
            : 'URI set',
    },
    {
      name: 'JWT secret',
      ready: !isWeakJwtSecret(config.JWT_SECRET),
      detail: isWeakJwtSecret(config.JWT_SECRET)
        ? 'set a random 32+ character secret'
        : 'strong custom secret set',
    },
    {
      name: 'Public/Admin URLs',
      ready: publicUrlsSecure,
      detail: !publicUrlsSecure
        ? production
          ? 'set https:// PUBLIC_BASE_URL and ADMIN_BASE_URL (not localhost)'
          : 'set valid PUBLIC_BASE_URL and ADMIN_BASE_URL'
        : `${config.PUBLIC_BASE_URL} / ${config.ADMIN_BASE_URL}`,
    },
    {
      name: 'CORS allowlist',
      ready:
        corsConfigured && (!production || corsErrors.length === 0),
      detail:
        !corsConfigured
          ? 'blank — dev allows all origins; required in production'
          : production && corsErrors.length > 0
            ? 'contains invalid origin entries'
            : 'allowlist configured',
    },
    {
      name: 'Order timezone',
      ready: isValidTimeZone(config.ORDER_TIMEZONE),
      detail: isValidTimeZone(config.ORDER_TIMEZONE)
        ? config.ORDER_TIMEZONE
        : 'invalid IANA time zone — use Africa/Addis_Ababa',
    },
    {
      name: 'Cloudinary',
      ready: Boolean(
        config.CLOUDINARY_CLOUD_NAME &&
          config.CLOUDINARY_API_KEY &&
          config.CLOUDINARY_API_SECRET
      ),
      detail: 'menu item images',
    },
    {
      name: 'Verify.ET API key',
      ready: Boolean(config.VERIFY_ET_API_KEY),
      detail: `${config.VERIFY_ET_BASE_URL} — free Starter plan`,
    },
    {
      name: 'Verify.ET webhook secret',
      ready: Boolean(config.VERIFY_ET_WEBHOOK_SECRET),
      detail: 'whsec_... from the Verify.ET dashboard',
    },
    {
      name: 'Verify.ET image processing',
      ready: config.VERIFY_ET_IMAGE_PROCESSING,
      detail: config.VERIFY_ET_IMAGE_PROCESSING
        ? 'enabled (uses image credits)'
        : 'off — reference entry only',
    },
    {
      name: 'API callback base',
      ready:
        Boolean(config.API_BASE_URL) &&
        isSecurePublicUrl(config.API_BASE_URL, production),
      detail: !config.API_BASE_URL
        ? 'set API_BASE_URL for SMS delivery reports'
        : production &&
            !isSecurePublicUrl(config.API_BASE_URL, production)
          ? 'must be a public https:// origin in production'
          : `${config.API_BASE_URL} — SMS DLR callback`,
    },
    {
      name: 'Telegram bot',
      ready: Boolean(
        config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_WEBHOOK_SECRET
      ),
      detail: 'token + webhook secret; pair owner/branches in Settings',
    },
    {
      name: 'SMS (AfroMessage)',
      ready: Boolean(
        config.AFROMESSAGE_API_KEY && config.AFROMESSAGE_SENDER_ID
      ),
      detail: `provider=${config.SMS_PROVIDER} — key + sender ID`,
    },
    {
      name: 'SMS DLR secret',
      ready: Boolean(config.AFROMESSAGE_DLR_SECRET),
      detail: config.AFROMESSAGE_DLR_SECRET
        ? 'callback URL signed with shared secret'
        : 'optional — DLR callback accepts unauthenticated posts',
    },
    {
      name: 'Web Push (VAPID)',
      ready: Boolean(config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY),
      detail: 'public + private key',
    },
  ];

  return {
    checks,
    blockingErrors: validateProductionConfig(config),
  };
};
