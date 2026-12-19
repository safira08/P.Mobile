/**
 * =========================================================================
 * [WEEK 14 - TASK 01] : CONTROLLED & SANITIZED RELEASE LOGGER
 * =========================================================================
 * - Menonaktifkan log debug/info/warn saat debugMode === false (production).
 * - Menyaring (redact) informasi sensitif seperti token, password, secret,
 *   Bearer header, dan JWT agar tidak pernah bocor ke log aplikasi.
 * =========================================================================
 */

import { ENV } from '../config/env';

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|apikey|api_key|privatekey|private_key|cookie|credential)/i;

const BEARER_OR_JWT_PATTERN =
  /(Bearer\s+[A-Za-z0-9\-._~+/]+=*|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/gi;

function sanitizeString(value: string): string {
  return value.replace(BEARER_OR_JWT_PATTERN, '[REDACTED]');
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 3) {
    return '[Truncated]';
  }

  if (typeof value === 'string') {
    return sanitizeString(value);
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeString(value.message),
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (value && typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? '[REDACTED]'
        : sanitizeValue(entry, depth + 1);
    }
    return sanitized;
  }

  return value;
}

function formatArgs(args: unknown[]): unknown[] {
  return args.map((arg) => sanitizeValue(arg));
}

export const logger = {
  debug(scope: string, ...args: unknown[]): void {
    if (!ENV.debugMode) return;
    console.log(`[SIMAK][DEBUG][${scope}]`, ...formatArgs(args));
  },

  info(scope: string, ...args: unknown[]): void {
    if (!ENV.debugMode) return;
    console.info(`[SIMAK][INFO][${scope}]`, ...formatArgs(args));
  },

  warn(scope: string, ...args: unknown[]): void {
    if (!ENV.debugMode) return;
    console.warn(`[SIMAK][WARN][${scope}]`, ...formatArgs(args));
  },

  error(scope: string, error: unknown, context?: Record<string, unknown>): void {
    const safeError = sanitizeValue(error);
    if (ENV.debugMode) {
      if (context) {
        console.error(`[SIMAK][ERROR][${scope}]`, safeError, sanitizeValue(context));
      } else {
        console.error(`[SIMAK][ERROR][${scope}]`, safeError);
      }
      return;
    }

    // Pada mode production, hanya catat ringkasan aman tanpa stack trace / detail sensitif
    const message =
      error instanceof Error ? sanitizeString(error.message) : 'Unexpected application error';
    console.error(`[SIMAK][${scope}] ${message}`);
  },
};
