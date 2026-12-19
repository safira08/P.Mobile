/**
 * =========================================================================
 * [WEEK 14 - TASK 02] : SAFE API CLIENT (DETECT -> CLASSIFY -> INFORM -> RECOVER)
 * =========================================================================
 * - Menggunakan ENV.apiBaseUrl dan ENV.requestTimeoutMs secara terpusat.
 * - Mendukung request timeout + pembatalan dari caller (AbortSignal).
 * - Mengklasifikasikan 4 skenario error utama Week 14:
 *   1. network_timeout / network_offline
 *   2. api_failure (HTTP 4xx / 5xx)
 *   3. invalid_response (JSON rusak atau format tidak sesuai schema)
 *   4. unexpected_state
 * - Menyediakan pesan error aman bagi pengguna tanpa detail internal sensitif.
 * =========================================================================
 */

import { ENV } from '../config/env';
import { logger } from './logger';

export type ApiErrorKind =
  | 'network_timeout'
  | 'network_offline'
  | 'api_failure'
  | 'invalid_response'
  | 'aborted'
  | 'unexpected_state';

export class AppApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly statusCode?: number;

  constructor(params: {
    kind: ApiErrorKind;
    message: string;
    userMessage: string;
    retryable: boolean;
    statusCode?: number;
  }) {
    super(params.message);
    this.name = 'AppApiError';
    this.kind = params.kind;
    this.userMessage = params.userMessage;
    this.retryable = params.retryable;
    this.statusCode = params.statusCode;
  }
}

export interface SafeFetchOptions<T> extends Omit<RequestInit, 'signal'> {
  signal?: AbortSignal;
  timeoutMs?: number;
  validate?: (payload: unknown) => payload is T;
  scope?: string;
}

function buildUrl(pathOrUrl: string): string {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${ENV.apiBaseUrl}${normalizedPath}`;
}

function classifyHttpStatus(status: number): { userMessage: string; retryable: boolean } {
  if (status >= 500) {
    return {
      userMessage: 'Layanan server sedang bermasalah. Silakan coba beberapa saat lagi.',
      retryable: true,
    };
  }
  if (status === 404) {
    return {
      userMessage: 'Data yang diminta tidak ditemukan.',
      retryable: false,
    };
  }
  if (status === 401 || status === 403) {
    return {
      userMessage: 'Akses ditolak atau sesi tidak valid. Silakan masuk kembali.',
      retryable: false,
    };
  }
  return {
    userMessage: 'Permintaan tidak dapat diproses. Silakan coba kembali.',
    retryable: true,
  };
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof AppApiError) {
    return error.kind === 'aborted';
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  return false;
}

export function classifyApiError(error: unknown): AppApiError {
  if (error instanceof AppApiError) {
    return error;
  }

  const rawMsg = error instanceof Error ? error.message : String(error ?? '');
  const lower = rawMsg.toLowerCase();

  if (error instanceof Error && error.name === 'AbortError') {
    return new AppApiError({
      kind: 'aborted',
      message: rawMsg || 'Request aborted',
      userMessage: 'Permintaan dibatalkan.',
      retryable: true,
    });
  }

  if (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('enotfound') ||
    lower.includes('offline')
  ) {
    return new AppApiError({
      kind: 'network_offline',
      message: rawMsg || 'Network unavailable',
      userMessage: 'Koneksi bermasalah. Periksa jaringan lalu coba lagi.',
      retryable: true,
    });
  }

  return new AppApiError({
    kind: 'unexpected_state',
    message: rawMsg || 'Unexpected error',
    userMessage: 'Terjadi kendala. Silakan coba kembali.',
    retryable: true,
  });
}

export async function safeFetchJson<T = unknown>(
  pathOrUrl: string,
  options: SafeFetchOptions<T> = {}
): Promise<T> {
  const {
    signal: callerSignal,
    timeoutMs = ENV.requestTimeoutMs,
    validate,
    scope = 'ApiClient',
    ...fetchInit
  } = options;

  const url = buildUrl(pathOrUrl);
  const internalController = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    internalController.abort();
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      throw new AppApiError({
        kind: 'aborted',
        message: 'Caller signal already aborted',
        userMessage: 'Permintaan dibatalkan.',
        retryable: true,
      });
    }
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...fetchInit,
      signal: internalController.signal,
    });

    if (!response.ok) {
      const { userMessage, retryable } = classifyHttpStatus(response.status);
      const apiError = new AppApiError({
        kind: 'api_failure',
        message: `HTTP ${response.status} on ${pathOrUrl}`,
        userMessage,
        retryable,
        statusCode: response.status,
      });
      logger.warn(scope, apiError.message);
      throw apiError;
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      const invalidError = new AppApiError({
        kind: 'invalid_response',
        message: `Invalid JSON body from ${pathOrUrl}`,
        userMessage: 'Data belum dapat ditampilkan. Coba muat ulang.',
        retryable: true,
      });
      logger.warn(scope, invalidError.message);
      throw invalidError;
    }

    if (validate && !validate(parsed)) {
      const schemaError = new AppApiError({
        kind: 'invalid_response',
        message: `Unexpected response schema from ${pathOrUrl}`,
        userMessage: 'Format data tidak sesuai. Silakan muat ulang.',
        retryable: true,
      });
      logger.warn(scope, schemaError.message);
      throw schemaError;
    }

    return parsed as T;
  } catch (error) {
    if (timedOut) {
      const timeoutError = new AppApiError({
        kind: 'network_timeout',
        message: `Request timeout after ${timeoutMs}ms (${pathOrUrl})`,
        userMessage: 'Koneksi terlalu lama merespons. Periksa jaringan lalu coba lagi.',
        retryable: true,
      });
      logger.warn(scope, timeoutError.message);
      throw timeoutError;
    }

    if (callerSignal?.aborted) {
      throw new AppApiError({
        kind: 'aborted',
        message: 'Request cancelled by caller',
        userMessage: 'Permintaan dibatalkan.',
        retryable: true,
      });
    }

    const classified = classifyApiError(error);
    if (classified.kind !== 'aborted') {
      logger.warn(scope, classified.message);
    }
    throw classified;
  } finally {
    clearTimeout(timeoutId);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}
