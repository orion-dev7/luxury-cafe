export const isWeakJwtSecret = (secret: string): boolean => {
  const normalized = secret.trim().toLowerCase();
  if (normalized.length < 32) return true;
  if (
    normalized === 'dev-secret-do-not-use-in-prod' ||
    normalized === 'secret' ||
    normalized === 'jwt-secret' ||
    normalized === 'change-me' ||
    normalized === 'changeme' ||
    normalized === 'change-me-to-a-long-random-string'
  ) {
    return true;
  }
  return /change-me|dev-secret|do-not-use/.test(normalized);
};

/** Validate the comma-separated CORS allowlist and return human-readable errors. */
export const validateCorsOrigins = (corsOrigins: string): string[] => {
  const errors: string[] = [];
  const origins = corsOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    errors.push(
      'CORS_ORIGINS is required in production. Set a comma-separated allowlist of browser origins (e.g. https://menu.example.com,https://admin.example.com).'
    );
    return errors;
  }

  for (const origin of origins) {
    try {
      const url = new URL(origin);
      const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
      const isOriginOnly =
        url.origin.toLowerCase() === origin.replace(/\/+$/, '').toLowerCase();
      if (!isHttp || !isOriginOnly) {
        throw new Error('not an http(s) origin');
      }
    } catch {
      errors.push(
        `CORS_ORIGINS entry "${origin}" is not a valid http(s) origin (e.g. https://menu.example.com).`
      );
    }
  }

  return errors;
};

/**
 * Validate production-only configuration that must fail fast instead of
 * silently running in an unsafe mode. Returns human-readable errors (empty
 * array means the config is safe to boot).
 */
export const validateProductionConfig = (config: {
  NODE_ENV: string;
  JWT_SECRET: string;
  CORS_ORIGINS: string;
}): string[] => {
  if (config.NODE_ENV !== 'production') return [];

  const errors: string[] = [];

  if (isWeakJwtSecret(config.JWT_SECRET)) {
    errors.push(
      'JWT_SECRET is missing, too short (<32 chars) or a placeholder. Generate one with: openssl rand -base64 48'
    );
  }

  errors.push(...validateCorsOrigins(config.CORS_ORIGINS));

  return errors;
};
